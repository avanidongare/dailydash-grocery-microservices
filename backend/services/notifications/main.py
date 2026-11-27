import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, Field

from shared.sqlite import connect, database_path

app = FastAPI(title="DailyDash Notifications Service", version="1.0.0")
DB_PATH = database_path("notifications")


class CreateNotification(BaseModel):
    customer_name: str = Field(min_length=1, max_length=100)
    phone: str = Field(min_length=10, max_length=20)
    order_id: str
    status: Literal["order_confirmed", "payment_pending", "order_cancelled"]
    message: str = Field(min_length=1, max_length=500)


@app.on_event("startup")
def initialize_database() -> None:
    with connect(DB_PATH) as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY, customer_name TEXT NOT NULL, phone TEXT NOT NULL,
                order_id TEXT NOT NULL, status TEXT NOT NULL, message TEXT NOT NULL,
                created_at TEXT NOT NULL
            )"""
        )


@app.get("/health")
def health() -> dict[str, str]:
    return {"service": "notifications", "status": "ok"}


@app.post("/api/v1/notifications", status_code=201)
def create_notification(payload: CreateNotification) -> dict:
    record = {
        "id": f"NTF-{uuid.uuid4().hex[:10].upper()}",
        **payload.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    with connect(DB_PATH) as connection:
        connection.execute(
            """INSERT INTO notifications
               (id, customer_name, phone, order_id, status, message, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                record["id"], record["customer_name"], record["phone"],
                record["order_id"], record["status"], record["message"], record["created_at"],
            ),
        )
    return record


@app.get("/api/v1/notifications")
def list_notifications(phone: str | None = None) -> dict[str, list[dict]]:
    with connect(DB_PATH) as connection:
        if phone:
            rows = connection.execute(
                "SELECT * FROM notifications WHERE phone = ? ORDER BY created_at DESC LIMIT 100",
                (phone,),
            ).fetchall()
        else:
            rows = connection.execute(
                "SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100"
            ).fetchall()
    return {"items": [dict(row) for row in rows]}
