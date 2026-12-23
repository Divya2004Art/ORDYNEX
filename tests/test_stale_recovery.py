import unittest

from urllib.parse import urlencode
from uuid import uuid4

from test_integration import api
from test_recovery import compose, wait_until


class StaleRecoveryTests(unittest.TestCase):

    def create_product(self):

        sku = f"STALE-{uuid4().hex}"

        status, product = api(
            "POST",
            "/inventory-api/api/inventory",
            {
                "sku": sku,
                "productName": "Stale Recovery Test Product",
                "availableQuantity": 10,
            },
        )

        self.assertEqual(status, 201)
        self.assertEqual(product["availableQuantity"], 10)

        return sku

    def insert_stale_order(self, order_id, sku):

        key = str(uuid4())

        # Controlled fixture representing an order persisted
        # before an unexpected Order Service interruption.
        # All interpolated values are generated test identifiers.

        sql = f"""
        INSERT INTO orders (
            id,
            idempotency_key,
            sku,
            quantity,
            status,
            created_at,
            updated_at
        )
        VALUES (
            '{order_id}',
            '{key}',
            '{sku}',
            3,
            'PENDING',
            NOW() - INTERVAL '2 minutes',
            NOW() - INTERVAL '2 minutes'
        );
        """

        compose(
            "exec",
            "-T",
            "postgres",
            "psql",
            "-U",
            "ordynex_admin",
            "-d",
            "ordynex_orders",
            "-v",
            "ON_ERROR_STOP=1",
            "-c",
            sql,
        )

        return key

    def wait_for_confirmation(self, order_id):

        def check():

            status, order = api(
                "GET",
                f"/order-api/api/orders/{order_id}",
            )

            if status == 200:

                if order["status"] == "CONFIRMED":
                    return order

                if order["status"] in (
                    "FAILED",
                    "CANCELLED",
                ):
                    raise AssertionError(
                        f"Unexpected terminal state: {order}"
                    )

            return None

        return wait_until(
            check,
            timeout=120,
            interval=3,
        )

    def verify_inventory(self, sku):

        status, inventory = api(
            "GET",
            f"/inventory-api/api/inventory/{sku}",
        )

        self.assertEqual(status, 200)

        self.assertEqual(
            inventory["availableQuantity"],
            7,
        )

        self.assertEqual(
            inventory["reservedQuantity"],
            0,
        )

    def test_01_recover_stale_pending_order(self):

        sku = self.create_product()
        order_id = str(uuid4())

        self.insert_stale_order(order_id, sku)

        print(
            "\nCreated stale pending order:",
            order_id,
        )

        recovered = self.wait_for_confirmation(
            order_id
        )

        self.assertEqual(
            recovered["status"],
            "CONFIRMED",
        )

        self.assertIsNotNone(
            recovered["reservation_id"]
        )

        self.verify_inventory(sku)

        print("Stale pending order recovered successfully")

    def test_02_recover_already_confirmed_inventory(self):

        sku = self.create_product()
        order_id = str(uuid4())

        status, reservation = api(
            "POST",
            "/inventory-api/api/reservations",
            {
                "orderId": order_id,
                "sku": sku,
                "quantity": 3,
            },
        )

        self.assertEqual(status, 200)

        reservation_id = reservation["reservationId"]

        query = urlencode(
            {
                "orderId": order_id,
                "sku": sku,
            }
        )

        status, confirmed = api(
            "POST",
            f"/inventory-api/api/reservations/confirm?{query}",
        )

        self.assertEqual(status, 200)

        self.assertEqual(
            confirmed["status"],
            "CONFIRMED",
        )

        self.verify_inventory(sku)

        # Simulate an interruption after Inventory Service
        # confirmation but before Order Service persistence.

        self.insert_stale_order(order_id, sku)

        recovered = self.wait_for_confirmation(
            order_id
        )

        self.assertEqual(
            recovered["reservation_id"],
            reservation_id,
        )

        self.assertEqual(
            recovered["status"],
            "CONFIRMED",
        )

        self.verify_inventory(sku)

        print(
            "\nExisting confirmation recovered "
            "without duplicate stock deduction"
        )


if __name__ == "__main__":

    unittest.main(verbosity=2)