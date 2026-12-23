import subprocess
import time
import unittest

from pathlib import Path
from urllib.error import URLError
from uuid import uuid4

from test_integration import api


ROOT = Path(__file__).resolve().parents[1]


def compose(*args):

    subprocess.run(
        [
            "docker",
            "compose",
            "-f",
            "compose.demo.yaml",
            "--env-file",
            "deploy/demo/.env",
            *args,
        ],
        cwd=ROOT,
        check=True,
        timeout=120,
    )


def wait_until(check, timeout=120, interval=5):

    deadline = time.monotonic() + timeout

    while time.monotonic() < deadline:

        try:
            result = check()

            if result:
                return result

        except (URLError, TimeoutError):
            pass

        time.sleep(interval)

    raise TimeoutError("Expected condition did not occur")


class SagaRecoveryTests(unittest.TestCase):

    def test_automatic_recovery(self):

        sku = f"RECOVERY-{uuid4().hex}"

        order_body = {
            "sku": sku,
            "quantity": 3,
            "idempotency_key": str(uuid4()),
        }

        status, product = api(
            "POST",
            "/inventory-api/api/inventory",
            {
                "sku": sku,
                "productName": "Fault Recovery Test Product",
                "availableQuantity": 10,
            },
        )

        self.assertEqual(status, 201)

        print("\n[1] Test product created with 10 units")

        self.assertEqual(
            product["availableQuantity"],
            10,
        )

        try:

            print("[2] Stopping demo Inventory Service")

            compose(
                "stop",
                "inventory-service",
            )

            print("[3] Submitting order during outage")

            status, order = api(
                "POST",
                "/order-api/api/orders",
                order_body,
            )

            self.assertEqual(status, 200)

            self.assertEqual(
                order["status"],
                "RECONCILIATION_REQUIRED",
            )

            order_id = order["id"]

            print(
                "[4] Order safely marked for reconciliation:",
                order_id,
            )

        finally:

            print("[5] Restoring demo Inventory Service")

            compose(
                "start",
                "inventory-service",
            )

        def inventory_healthy():

            status, result = api(
                "GET",
                "/inventory-api/actuator/health",
            )

            return (
                status == 200
                and result["status"] == "UP"
            )

        wait_until(
            inventory_healthy,
            timeout=120,
        )

        print("[6] Inventory Service healthy")

        def recovered_order():

            status, result = api(
                "GET",
                f"/order-api/api/orders/{order_id}",
            )

            if status == 200:

                if result["status"] == "CONFIRMED":
                    return result

                if result["status"] in (
                    "FAILED",
                    "CANCELLED",
                ):
                    raise AssertionError(
                        f"Unexpected terminal status: {result}"
                    )

            return None

        recovered = wait_until(
            recovered_order,
            timeout=180,
        )

        self.assertIsNotNone(
            recovered["reservation_id"]
        )

        self.assertIsNone(
            recovered["failure_reason"]
        )

        print("[7] Automatic recovery completed")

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

        print("[8] Stock consistency verified: 7 available, 0 reserved")

        status, duplicate = api(
            "POST",
            "/order-api/api/orders",
            order_body,
        )

        self.assertEqual(status, 200)
        self.assertEqual(duplicate["id"], order_id)

        self.assertEqual(
            duplicate["reservation_id"],
            recovered["reservation_id"],
        )

        self.assertEqual(
            duplicate["status"],
            "CONFIRMED",
        )

        status, final_inventory = api(
            "GET",
            f"/inventory-api/api/inventory/{sku}",
        )

        self.assertEqual(status, 200)

        self.assertEqual(
            final_inventory["availableQuantity"],
            7,
        )

        self.assertEqual(
            final_inventory["reservedQuantity"],
            0,
        )

        print("[9] Duplicate request did not deduct stock again")


if __name__ == "__main__":

    unittest.main(verbosity=2)