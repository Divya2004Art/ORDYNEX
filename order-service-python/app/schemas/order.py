from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models.order import OrderStatus


class CreateOrderRequest(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    sku: str = Field(
        min_length=1,
        max_length=100
    )

    quantity: int = Field(
        gt=0,
        le=2147483647,
        strict=True
    )

    idempotency_key: str = Field(
        min_length=1,
        max_length=128
    )


class OrderResponse(BaseModel):
    model_config = ConfigDict(
        from_attributes=True
    )

    id: UUID
    idempotency_key: str
    sku: str
    quantity: int
    status: OrderStatus
    reservation_id: UUID | None = None
    failure_reason: str | None = None
    created_at: datetime
    updated_at: datetime