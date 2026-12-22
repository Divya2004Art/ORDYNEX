from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.order import Order, OrderStatus
from app.schemas.order import CreateOrderRequest


class IdempotencyConflictError(Exception):
    pass


class OrderService:

    @staticmethod
    def validate_existing_order(
        existing: Order,
        request: CreateOrderRequest
    ) -> Order:

        if (
            existing.sku != request.sku
            or existing.quantity != request.quantity
        ):
            raise IdempotencyConflictError(
                "Idempotency key already used "
                "with different order details"
            )

        return existing

    @staticmethod
    def create_order(
        db: Session,
        request: CreateOrderRequest
    ) -> Order:

        existing = db.scalar(
            select(Order).where(
                Order.idempotency_key
                == request.idempotency_key
            )
        )

        if existing is not None:
            return OrderService.validate_existing_order(
                existing, request
            )

        order = Order(
            id=uuid4(),
            sku=request.sku,
            quantity=request.quantity,
            idempotency_key=request.idempotency_key,
            status=OrderStatus.PENDING
        )

        db.add(order)

        try:
            db.commit()

        except IntegrityError:
            db.rollback()

            existing = db.scalar(
                select(Order).where(
                    Order.idempotency_key
                    == request.idempotency_key
                )
            )

            if existing is not None:
                return OrderService.validate_existing_order(
                    existing, request
                )

            raise

        db.refresh(order)

        return order

    @staticmethod
    def get_order(
        db: Session,
        order_id: UUID
    ) -> Order | None:

        return db.get(Order, order_id)

    @staticmethod
    def list_orders(
        db: Session,
        limit: int = 100,
        offset: int = 0
    ) -> list[Order]:

        statement = (
            select(Order)
            .order_by(Order.created_at.desc(), Order.id)
            .offset(offset)
            .limit(limit)
        )

        return list(db.scalars(statement).all())