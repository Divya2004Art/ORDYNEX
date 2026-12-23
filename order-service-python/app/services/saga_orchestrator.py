from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clients import (
    inventory_client,
    InventoryClientError,
    InventoryUnavailableError,
    InsufficientStockError
)
from app.clients.inventory_client import ProductNotFoundError
from app.models.order import Order, OrderStatus
from app.schemas.order import CreateOrderRequest
from app.services.order_service import OrderService


class SagaOrchestrator:

    @staticmethod
    def execute(
        db: Session,
        request: CreateOrderRequest
    ) -> Order:

        order = OrderService.create_order(db, request)
        order_id = order.id

        # Serialize concurrent Saga executions
        # for the same order.
        order = db.scalar(
            select(Order)
            .where(Order.id == order_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )

        if order.status != OrderStatus.PENDING:
            db.commit()
            db.refresh(order)
            return order

        try:
            reservation = inventory_client.reserve(
                order.id,
                order.sku,
                order.quantity
            )

            if reservation["status"] != "PENDING":
                raise ValueError(
                    "Unexpected reservation status"
                )

            order.reservation_id = UUID(
                reservation["reservationId"]
            )

            order.status = OrderStatus.RESERVED

        except (InsufficientStockError, ProductNotFoundError) as error:

            order.status = OrderStatus.FAILED
            order.failure_reason = str(error)

            db.commit()
            db.refresh(order)
            return order

        except (
            InventoryUnavailableError,
            InventoryClientError,
            ValueError,
            KeyError,
            TypeError
        ) as error:

            order.status = (
                OrderStatus.RECONCILIATION_REQUIRED
            )
            order.failure_reason = str(error)

            db.commit()
            db.refresh(order)
            return order

        try:
            confirmed = inventory_client.confirm(
                order.id,
                order.sku
            )

            if confirmed["status"] != "CONFIRMED":
                raise ValueError(
                    "Unexpected confirmation status"
                )

            if UUID(confirmed["reservationId"]) != (
                order.reservation_id
            ):
                raise ValueError(
                    "Reservation ID mismatch"
                )

            order.status = OrderStatus.CONFIRMED
            order.failure_reason = None

        except (
            InventoryUnavailableError,
            InventoryClientError,
            ValueError,
            KeyError,
            TypeError
        ) as error:

            order.status = (
                OrderStatus.RECONCILIATION_REQUIRED
            )
            order.failure_reason = str(error)

        db.commit()
        db.refresh(order)
        return order
        