import json
import unittest

from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen
from uuid import uuid4


BASE_URL = "http://127.0.0.1:5174"


def api(method, path, payload=None):

    data = (
        json.dumps(payload).encode("utf-8")
        if payload is not None
        else None
    )

    request = Request(
        BASE_URL + path,
        data=data,
        method=method,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )

    try:
        with urlopen(request, timeout=60) as response:
            return (
                response.status,
                json.loads(response.read().decode("utf-8")),
            )

    except HTTPError as error:
        body = error.read().decode("utf-8")

        try:
            body = json.loads(body)
        except ValueError:
            pass

        return error.code, body


class OrdynexIntegrationTests(unittest.TestCase):

    def create_product(self, stock):

        sku = f"TEST-{uuid4().hex}"

        status, product = api(
            "POST",
            "/inventory-api/api/inventory",
            {
                "sku": sku,
                "productName": "Integration Test Product",
                "availableQuantity": stock,
            },
        )

        self.assertEqual(status, 201)
        self.assertEqual(product["sku"], sku)

        return sku

    def get_inventory(self, sku):

        status, result = api(
            "GET",
            f"/inventory-api/api/inventory/{quote(sku)}",
        )

        self.assertEqual(status, 200)

        return result

    def create_order(self, sku, quantity, key=None):

        status, result = api(
            "POST",
            "/order-api/api/orders",
            {
                "sku": sku,
                "quantity": quantity,
                "idempotency_key": key or str(uuid4()),
            },
        )

        self.assertEqual(status, 200)

        return result

    def test_01_service_health(self):

        status, inventory = api(
            "GET",
            "/inventory-api/actuator/health",
        )

        self.assertEqual(status, 200)
        self.assertEqual(inventory["status"], "UP")

        status, orders = api(
            "GET",
            "/order-api/health/db",
        )

        self.assertEqual(status, 200)
        self.assertEqual(orders["status"], "UP")

    def test_02_successful_order(self):

        sku = self.create_product(10)

        order = self.create_order(sku, 3)

        self.assertEqual(order["status"], "CONFIRMED")
        self.assertIsNotNone(order["reservation_id"])

        inventory = self.get_inventory(sku)

        self.assertEqual(inventory["availableQuantity"], 7)
        self.assertEqual(inventory["reservedQuantity"], 0)

    def test_03_insufficient_stock(self):

        sku = self.create_product(5)

        order = self.create_order(sku, 10)

        self.assertEqual(order["status"], "FAILED")
        self.assertIsNone(order["reservation_id"])

        self.assertIn(
            "Insufficient available stock",
            order["failure_reason"],
        )

        inventory = self.get_inventory(sku)

        self.assertEqual(inventory["availableQuantity"], 5)
        self.assertEqual(inventory["reservedQuantity"], 0)

    def test_04_nonexistent_product(self):

        sku = f"MISSING-{uuid4().hex}"
        key = str(uuid4())

        first = self.create_order(sku, 1, key)
        duplicate = self.create_order(sku, 1, key)

        self.assertEqual(first["status"], "FAILED")
        self.assertEqual(duplicate["status"], "FAILED")
        self.assertEqual(first["id"], duplicate["id"])

        self.assertIsNone(first["reservation_id"])
        self.assertIsNone(duplicate["reservation_id"])

        self.assertEqual(
            first["failure_reason"],
            "Product not found",
        )

    def test_05_concurrent_duplicate_orders(self):

        sku = self.create_product(20)
        key = str(uuid4())

        def submit_duplicate(_):

            return self.create_order(sku, 2, key)

        with ThreadPoolExecutor(max_workers=10) as executor:
            results = list(
                executor.map(submit_duplicate, range(10))
            )

        self.assertEqual(len(results), 10)

        order_ids = {
            order["id"]
            for order in results
        }

        reservations = {
            order["reservation_id"]
            for order in results
        }

        self.assertEqual(len(order_ids), 1)
        self.assertEqual(len(reservations), 1)
        self.assertNotIn(None, reservations)

        self.assertTrue(
            all(
                order["status"] == "CONFIRMED"
                for order in results
            )
        )

        inventory = self.get_inventory(sku)

        self.assertEqual(inventory["availableQuantity"], 18)
        self.assertEqual(inventory["reservedQuantity"], 0)

    def test_06_concurrent_overselling_prevention(self):

        sku = self.create_product(5)

        def submit_order(_):

            return self.create_order(sku, 1)

        with ThreadPoolExecutor(max_workers=10) as executor:
            results = list(
                executor.map(submit_order, range(10))
            )

        confirmed = [
            order
            for order in results
            if order["status"] == "CONFIRMED"
        ]

        failed = [
            order
            for order in results
            if order["status"] == "FAILED"
        ]

        self.assertEqual(len(confirmed), 5)
        self.assertEqual(len(failed), 5)

        self.assertTrue(
            all(
                order["failure_reason"]
                and "Insufficient available stock"
                in order["failure_reason"]
                for order in failed
            )
        )

        inventory = self.get_inventory(sku)

        self.assertEqual(inventory["availableQuantity"], 0)
        self.assertEqual(inventory["reservedQuantity"], 0)

    def test_07_idempotency_conflict(self):

        sku = self.create_product(10)
        key = str(uuid4())

        first = self.create_order(sku, 2, key)

        self.assertEqual(first["status"], "CONFIRMED")

        status, result = api(
            "POST",
            "/order-api/api/orders",
            {
                "sku": sku,
                "quantity": 4,
                "idempotency_key": key,
            },
        )

        self.assertEqual(status, 409)

        inventory = self.get_inventory(sku)

        self.assertEqual(inventory["availableQuantity"], 8)
        self.assertEqual(inventory["reservedQuantity"], 0)


if __name__ == "__main__":

    unittest.main(verbosity=2)