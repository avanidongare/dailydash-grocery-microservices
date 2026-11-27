import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, Field

from shared.sqlite import connect, database_path

app = FastAPI(title="DailyDash Payments Service", version="1.0.0")
DB_PATH = database_path("payments")


class CreatePayment(BaseModel):
    order_id: str
    amount: float = Field(gt=0)
    method: Literal["cash_on_delivery"] = "cash_on_delivery"


@app.on_event("startup")
def initialize_database() -> None:
    with connect(DB_PATH) as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS payments (
                id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE,
                amount REAL NOT NULL, method TEXT NOT NULL, status TEXT NOT NULL,
                created_at TEXT NOT NULL
            )"""
        )


@app.get("/health")
def health() -> dict[str, str]:
    return {"service": "payments", "status": "ok"}


@app.post("/api/v1/payments", status_code=201)
def create_payment(payload: CreatePayment) -> dict:
    payment_id = f"PAY-{uuid.uuid4().hex[:10].upper()}"
    record = {
        "id": payment_id,
        "order_id": payload.order_id,
        "amount": payload.amount,
        "method": payload.method,
        "status": "pending_collection",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    with connect(DB_PATH) as connection:
        connection.execute(
            """INSERT INTO payments (id, order_id, amount, method, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                record["id"], record["order_id"], record["amount"],
                record["method"], record["status"], record["created_at"],
            ),
        )
    return record


@app.get("/api/v1/payments/order/{order_id}")
def get_payment(order_id: str) -> dict | None:
    with connect(DB_PATH) as connection:
        row = connection.execute(
            "SELECT * FROM payments WHERE order_id = ?", (order_id,)
        ).fetchone()
    return dict(row) if row else None
