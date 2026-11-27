import json
import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from shared.sqlite import connect, database_path

app = FastAPI(title="DailyDash Orders Service", version="1.0.0")
DB_PATH = database_path("orders")


class OrderItem(BaseModel):
    product_id: str
    name: str
    quantity: int = Field(ge=1, le=50)
    unit_price: float = Field(ge=0)


class CreateOrder(BaseModel):
    customer_name: str = Field(min_length=1, max_length=100)
    phone: str = Field(min_length=10, max_length=20)
    address: str = Field(min_length=5, max_length=500)
    items: list[OrderItem] = Field(min_length=1, max_length=50)
    subtotal: float = Field(ge=0)
    delivery_fee: float = Field(ge=0)
    total: float = Field(ge=0)
    status: Literal["pending_payment", "confirmed", "payment_failed"] = "pending_payment"


class UpdateOrderStatus(BaseModel):
    status: Literal["pending_payment", "confirmed", "payment_failed", "cancelled"]


def serialize(row) -> dict:
    order = dict(row)
    order["items"] = json.loads(order.pop("items_json"))
    return order


@app.on_event("startup")
def initialize_database() -> None:
    with connect(DB_PATH) as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY, customer_name TEXT NOT NULL, phone TEXT NOT NULL,
                address TEXT NOT NULL, items_json TEXT NOT NULL, subtotal REAL NOT NULL,
                delivery_fee REAL NOT NULL, total REAL NOT NULL, status TEXT NOT NULL,
                created_at TEXT NOT NULL
            )"""
        )


@app.get("/health")
def health() -> dict[str, str]:
    return {"service": "orders", "status": "ok"}


@app.post("/api/v1/orders", status_code=201)
def create_order(payload: CreateOrder) -> dict:
    order_id = f"DD-{uuid.uuid4().hex[:8].upper()}"
    created_at = datetime.now(timezone.utc).isoformat()
    with connect(DB_PATH) as connection:
        connection.execute(
            """INSERT INTO orders
               (id, customer_name, phone, address, items_json, subtotal, delivery_fee, total, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                order_id, payload.customer_name, payload.phone, payload.address,
                json.dumps([item.model_dump() for item in payload.items]),
                payload.subtotal, payload.delivery_fee, payload.total, payload.status, created_at,
            ),
        )
        row = connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return serialize(row)


@app.get("/api/v1/orders/{order_id}")
def get_order(order_id: str) -> dict:
    with connect(DB_PATH) as connection:
        row = connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return serialize(row)


@app.patch("/api/v1/orders/{order_id}/status")
def update_order_status(order_id: str, payload: UpdateOrderStatus) -> dict:
    with connect(DB_PATH) as connection:
        result = connection.execute(
            "UPDATE orders SET status = ? WHERE id = ?", (payload.status, order_id)
        )
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="Order not found")
        row = connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return serialize(row)
