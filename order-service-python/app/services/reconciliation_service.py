
from datetime import datetime, timedelta, timezone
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


STALE_ORDER_SECONDS = 60

STALE_ORDER_STATUSES = (
    OrderStatus.PENDING,
    OrderStatus.RESERVED,
)


def stale_cutoff():
    return datetime.now(timezone.utc) - timedelta(
        seconds=STALE_ORDER_SECONDS
    )


def is_reconciliation_candidate(order):
    if order.status == OrderStatus.RECONCILIATION_REQUIRED:
        return True

    return (
        order.status in STALE_ORDER_STATUSES
        and order.updated_at <= stale_cutoff()
    )


class ReconciliationService:

    @staticmethod
    def reconcile(
        db: Session,
        order_id: UUID
    ) -> Order | None:

        # Prevent concurrent reconciliation
        # of the same order.
        order = db.scalar(
            select(Order)
            .where(Order.id == order_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )

        if order is None:
            db.rollback()
            return None

        # Do not process completed orders again.
        if not is_reconciliation_candidate(order):
            db.commit()
            db.refresh(order)
            return order

        try:
            # Reuse the original order identity.
            reservation = inventory_client.reserve(
                order.id,
                order.sku,
                order.quantity
            )

            reservation_id = UUID(
                reservation["reservationId"]
            )

            if (
                order.reservation_id is not None
                and order.reservation_id != reservation_id
            ):
                raise ValueError(
                    "Reservation ID mismatch"
                )

            order.reservation_id = reservation_id

            status = reservation["status"]

            if status == "CONFIRMED":

                order.status = OrderStatus.CONFIRMED
                order.failure_reason = None

            elif status == "PENDING":

                confirmed = inventory_client.confirm(
                    order.id,
                    order.sku
                )

                if confirmed["status"] != "CONFIRMED":
                    raise ValueError(
                        "Unexpected confirmation status"
                    )

                if UUID(confirmed["reservationId"]) != reservation_id:
                    raise ValueError(
                        "Reservation ID mismatch"
                    )

                order.status = OrderStatus.CONFIRMED
                order.failure_reason = None

            elif status == "RELEASED":

                order.status = OrderStatus.CANCELLED
                order.failure_reason = (
                    "Inventory reservation was released"
                )

            else:
                raise ValueError(
                    f"Unexpected reservation status: {status}"
                )
        except (InsufficientStockError, ProductNotFoundError) as error:

            if order.reservation_id is None:
                order.status = OrderStatus.FAILED
            else:
                order.status = (
                    OrderStatus.RECONCILIATION_REQUIRED
                )

            order.failure_reason = str(error)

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
