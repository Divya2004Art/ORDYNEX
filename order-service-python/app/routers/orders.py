from app.services.reconciliation_service import ReconciliationService
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import engine
from app.schemas import CreateOrderRequest, OrderResponse
from app.services import (
    OrderService,
    IdempotencyConflictError
)
from app.services.saga_orchestrator import SagaOrchestrator

router = APIRouter(
    prefix="/api/orders",
    tags=["Orders"]
)


def get_db():
    with Session(engine) as db:
        yield db


@router.post(
    "",
    response_model=OrderResponse
)
def create_order(
    request: CreateOrderRequest,
    db: Session = Depends(get_db)
):
    try:
        return SagaOrchestrator.execute(db, request)

    except IdempotencyConflictError as error:
        raise HTTPException(
            status_code=409,
            detail=str(error)
        ) from error


@router.get(
    "",
    response_model=list[OrderResponse]
)
def list_orders(
    limit: int = Query(default=100, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db)
):
    return OrderService.list_orders(
        db,
        limit=limit,
        offset=offset
    )


@router.get(
    "/{order_id}",
    response_model=OrderResponse
)
def get_order(
    order_id: UUID,
    db: Session = Depends(get_db)
):
    order = OrderService.get_order(db, order_id)

    if order is None:
        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    return order


@router.post("/{order_id}/reconcile", response_model=OrderResponse)
def reconcile_order(
    order_id: UUID,
    db: Session = Depends(get_db)
):
    order = ReconciliationService.reconcile(db, order_id)

    if order is None:
        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    return order