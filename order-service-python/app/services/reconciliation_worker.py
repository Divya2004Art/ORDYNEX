import asyncio
import logging
import time

from sqlalchemy import and_, or_, select

from app.database import SessionLocal
from app.models.order import Order, OrderStatus
from app.services.reconciliation_service import (
    ReconciliationService,
    STALE_ORDER_STATUSES,
    stale_cutoff,
)


logger = logging.getLogger("ordynex.reconciliation")


class ReconciliationWorker:

    SCAN_INTERVAL = 10
    MAX_RETRIES = 5
    BASE_DELAY = 10
    MAX_DELAY = 120

    def __init__(self):
        self.retry_state = {}

    def process_pending_orders(self):

        with SessionLocal() as db:

            order_ids = db.scalars(
                select(Order.id)
                .where(
                    or_(
                        Order.status ==
                        OrderStatus.RECONCILIATION_REQUIRED,
                        and_(
                            Order.status.in_(STALE_ORDER_STATUSES),
                            Order.updated_at <= stale_cutoff()
                        )
                    )
                )
                .order_by(Order.created_at)
            ).all()

        active_ids = set(order_ids)

        for order_id in list(self.retry_state):
            if order_id not in active_ids:
                self.retry_state.pop(order_id, None)

        for order_id in order_ids:

            state = self.retry_state.get(
                order_id,
                {
                    "attempts": 0,
                    "next_retry": 0
                }
            )

            if state["attempts"] >= self.MAX_RETRIES:
                continue

            if time.monotonic() < state["next_retry"]:
                continue

            attempts = state["attempts"] + 1

            logger.info(
                "Reconciling order %s, attempt %s/%s",
                order_id,
                attempts,
                self.MAX_RETRIES
            )

            try:

                with SessionLocal() as db:

                    order = ReconciliationService.reconcile(
                        db,
                        order_id
                    )

                    if (
                        order is None
                        or order.status !=
                        OrderStatus.RECONCILIATION_REQUIRED
                    ):

                        self.retry_state.pop(order_id, None)

                        logger.info(
                            "Reconciliation completed: %s, status=%s",
                            order_id,
                            order.status.value
                            if order else "NOT_FOUND"
                        )

                        continue

            except Exception:

                logger.exception(
                    "Reconciliation error for order %s",
                    order_id
                )

            delay = min(
                self.BASE_DELAY * (2 ** (attempts - 1)),
                self.MAX_DELAY
            )

            self.retry_state[order_id] = {
                "attempts": attempts,
                "next_retry": time.monotonic() + delay
            }

            if attempts >= self.MAX_RETRIES:

                logger.warning(
                    "Retry limit reached for order %s. "
                    "Manual reconciliation required.",
                    order_id
                )

            else:

                logger.warning(
                    "Order %s will retry in %s seconds",
                    order_id,
                    delay
                )

    async def run(self, stop_event: asyncio.Event):

        logger.info("Reconciliation worker started")

        try:

            while not stop_event.is_set():

                try:

                    await asyncio.to_thread(
                        self.process_pending_orders
                    )

                except Exception:

                    logger.exception(
                        "Reconciliation scan failed"
                    )

                try:

                    await asyncio.wait_for(
                        stop_event.wait(),
                        timeout=self.SCAN_INTERVAL
                    )

                except asyncio.TimeoutError:
                    pass

        finally:

            logger.info("Reconciliation worker stopped")


reconciliation_worker = ReconciliationWorker()