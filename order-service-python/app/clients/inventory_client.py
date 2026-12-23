from uuid import UUID

import httpx

from app.config import settings


class InventoryClientError(Exception):
    def __init__(self, message, status_code=None):
        super().__init__(message)
        self.status_code = status_code


class InventoryUnavailableError(InventoryClientError):
    pass


class InsufficientStockError(InventoryClientError):
    pass


class ProductNotFoundError(InventoryClientError):
    pass


class InventoryClient:

    def __init__(self):
        self.base_url = str(
            settings.inventory_service_url
        ).rstrip("/")
        self.timeout = 10.0

    def _request(self, method, path, **kwargs):
        try:
            with httpx.Client(
                base_url=self.base_url,
                timeout=self.timeout
            ) as client:

                response = client.request(
                    method,
                    path,
                    **kwargs
                )

                response.raise_for_status()

                return response.json()

        except httpx.TimeoutException as exc:
            raise InventoryUnavailableError(
                "Inventory service request timed out"
            ) from exc

        except httpx.RequestError as exc:
            raise InventoryUnavailableError(
                "Inventory service is unreachable"
            ) from exc

        except httpx.HTTPStatusError as exc:
            status_code = exc.response.status_code
            error_code = None

            try:
                payload = exc.response.json()
                error_code = payload.get("code")
                message = payload.get(
                    "message",
                    exc.response.text
                )
            except (ValueError, AttributeError):
                message = exc.response.text

            if status_code >= 500:
                raise InventoryUnavailableError(
                    "Inventory service internal error",
                    status_code
                ) from exc

            if (
                method == "POST"
                and path == "/api/reservations"
                and status_code == 409
                and error_code == "INSUFFICIENT_STOCK"
            ):
                raise InsufficientStockError(
                    message,
                    status_code
                ) from exc

            if (
                method == "POST"
                and path == "/api/reservations"
                and status_code == 404
                and error_code == "PRODUCT_NOT_FOUND"
            ):
                raise ProductNotFoundError(
                    message,
                    status_code
                ) from exc

            raise InventoryClientError(
                message,
                status_code
            ) from exc

        except ValueError as exc:
            raise InventoryUnavailableError(
                "Invalid inventory service response"
            ) from exc

    def get_inventory(self):
        return self._request(
            "GET",
            "/api/inventory"
        )

    def get_inventory_by_sku(self, sku: str):
        return self._request(
            "GET",
            f"/api/inventory/{sku}"
        )

    def reserve(
        self,
        order_id: UUID,
        sku: str,
        quantity: int
    ):
        return self._request(
            "POST",
            "/api/reservations",
            json={
                "orderId": str(order_id),
                "sku": sku,
                "quantity": quantity
            }
        )

    def confirm(self, order_id: UUID, sku: str):
        return self._request(
            "POST",
            "/api/reservations/confirm",
            params={
                "orderId": str(order_id),
                "sku": sku
            }
        )

    def release(self, order_id: UUID, sku: str):
        return self._request(
            "POST",
            "/api/reservations/release",
            params={
                "orderId": str(order_id),
                "sku": sku
            }
        )


inventory_client = InventoryClient()
