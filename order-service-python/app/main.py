import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.config import settings
from app.database import check_database
from app.routers.orders import router as orders_router
from app.services.reconciliation_worker import (
    reconciliation_worker
)


logging.getLogger("ordynex.reconciliation").setLevel(
    logging.INFO
)


@asynccontextmanager
async def lifespan(app: FastAPI):

    stop_event = asyncio.Event()

    worker_task = asyncio.create_task(
        reconciliation_worker.run(stop_event)
    )

    try:
        yield

    finally:
        stop_event.set()
        await worker_task


app = FastAPI(
    title=settings.app_name,
    description=(
        "Distributed Order Management Service "
        "for the ORDYNEX platform"
    ),
    version="1.0.0",
    lifespan=lifespan
)


@app.get("/")
def root():
    return {
        "application": "ORDYNEX",
        "service": "order-service",
        "version": "1.0.0",
        "status": "running"
    }


@app.get("/health")
def health():
    return {
        "service": "order-service",
        "status": "UP"
    }


@app.get("/health/db")
def database_health():
    try:
        check_database()

        return {
            "service": "order-service",
            "database": settings.db_name,
            "status": "UP"
        }

    except SQLAlchemyError:
        return JSONResponse(
            status_code=503,
            content={
                "service": "order-service",
                "database": settings.db_name,
                "status": "DOWN"
            }
        )


app.include_router(orders_router)