import asyncio
import logging
import os
import time
from typing import Literal

import httpx
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("dailydash.gateway")

CATALOGUE_URL = os.getenv("CATALOGUE_URL", "http://127.0.0.1:8001")
ORDERS_URL = os.getenv("ORDERS_URL", "http://127.0.0.1:8002")
PAYMENTS_URL = os.getenv("PAYMENTS_URL", "http://127.0.0.1:8003")
NOTIFICATIONS_URL = os.getenv("NOTIFICATIONS_URL", "http://127.0.0.1:8004")
TIMEOUT = httpx.Timeout(3.0, connect=1.0)
CIRCUIT_FAILURE_THRESHOLD = 3
CIRCUIT_RESET_SECONDS = 10.0

app = FastAPI(title="DailyDash API Gateway", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(","),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "Authorization"],
)


class CircuitBreaker:
    def __init__(self) -> None:
        self.failures = 0
        self.opened_at: float | None = None
        self.probe_in_flight = False
        self.lock = asyncio.Lock()

    async def allow_request(self) -> bool:
        async with self.lock:
            if self.opened_at is None:
                return True
            if time.monotonic() - self.opened_at < CIRCUIT_RESET_SECONDS:
                return False
            if self.probe_in_flight:
                return False
            self.probe_in_flight = True
            return True

    async def record_success(self) -> None:
        async with self.lock:
            self.failures = 0
            self.opened_at = None
            self.probe_in_flight = False

    async def record_failure(self) -> None:
        async with self.lock:
            self.failures += 1
            self.probe_in_flight = False
            if self.failures >= CIRCUIT_FAILURE_THRESHOLD:
                self.opened_at = time.monotonic()


BREAKERS: dict[str, CircuitBreaker] = {}


class CartItem(BaseModel):
    product_id: str = Field(min_length=1, max_length=80)
    quantity: int = Field(ge=1, le=50)


class CheckoutRequest(BaseModel):
    customer_name: str = Field(min_length=1, max_length=100)
    phone: str = Field(min_length=10, max_length=20)
    address: str = Field(min_length=5, max_length=500)
    payment_method: Literal["cash_on_delivery"] = "cash_on_delivery"
    items: list[CartItem] = Field(min_length=1, max_length=50)


async def service_request(
    method: str, base_url: str, path: str, *, payload: dict | None = None, params: dict | None = None
) -> dict:
    breaker = BREAKERS.setdefault(base_url, CircuitBreaker())
    if not await breaker.allow_request():
        raise HTTPException(
            status_code=503,
            detail="A required service is temporarily unavailable. Please try again.",
        )
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.request(
                method, f"{base_url}{path}", json=payload, params=params
            )
    except httpx.RequestError as error:
        await breaker.record_failure()
        logger.warning("Service request failed: %s %s (%s)", method, path, error)
        raise HTTPException(
            status_code=503,
            detail="A required service is temporarily unavailable. Please try again.",
        ) from error
    if response.is_error:
        if response.status_code >= 500:
            await breaker.record_failure()
        else:
            await breaker.record_success()
        try:
            detail = response.json().get("detail", "A required service rejected the request.")
        except ValueError:
            detail = "A required service rejected the request."
        raise HTTPException(status_code=response.status_code, detail=detail)
    await breaker.record_success()
    return response.json()


async def send_order_notification(payload: dict) -> None:
    for attempt in range(1, 4):
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                response = await client.post(f"{NOTIFICATIONS_URL}/api/v1/notifications", json=payload)
            response.raise_for_status()
            return
        except httpx.HTTPError as error:
            if attempt == 3:
                logger.error("Notification delivery failed after 3 attempts: %s", error)
            else:
                await asyncio.sleep(0.25 * attempt)


@app.get("/health")
async def health() -> dict:
    services = {
        "catalogue": CATALOGUE_URL,
        "orders": ORDERS_URL,
        "payments": PAYMENTS_URL,
        "notifications": NOTIFICATIONS_URL,
    }

    async def check(name: str, url: str) -> tuple[str, str]:
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                response = await client.get(f"{url}/health")
            return name, "ok" if response.is_success else "unavailable"
        except httpx.RequestError:
            return name, "unavailable"

    statuses = dict(await asyncio.gather(*(check(name, url) for name, url in services.items())))
    return {"service": "api-gateway", "status": "ok" if all(value == "ok" for value in statuses.values()) else "degraded", "dependencies": statuses}


@app.get("/api/v1/catalog/products")
async def list_products(category: str | None = Query(default=None)) -> dict:
    params = {"category": category} if category else None
    return await service_request("GET", CATALOGUE_URL, "/api/v1/products", params=params)


@app.get("/api/v1/catalog/products/{product_id}")
async def get_product(product_id: str) -> dict:
    return await service_request("GET", CATALOGUE_URL, f"/api/v1/products/{product_id}")


@app.post("/api/v1/orders", status_code=201)
async def checkout(payload: CheckoutRequest, background_tasks: BackgroundTasks) -> dict:
    catalogue = await service_request("GET", CATALOGUE_URL, "/api/v1/products")
    products = {product["id"]: product for product in catalogue.get("items", [])}
    order_items = []
    subtotal = 0.0
    for requested in payload.items:
        product = products.get(requested.product_id)
        if product is None or not product.get("available", True):
            raise HTTPException(status_code=422, detail=f"Product {requested.product_id} is unavailable.")
        price = float(product["price"])
        order_items.append(
            {
                "product_id": product["id"],
                "name": product["name"],
                "quantity": requested.quantity,
                "unit_price": price,
            }
        )
        subtotal += price * requested.quantity
    delivery_fee = 0.0 if subtotal >= 299 else 25.0
    total = round(subtotal + delivery_fee, 2)

    order = await service_request(
        "POST",
        ORDERS_URL,
        "/api/v1/orders",
        payload={
            "customer_name": payload.customer_name,
            "phone": payload.phone,
            "address": payload.address,
            "items": order_items,
            "subtotal": round(subtotal, 2),
            "delivery_fee": delivery_fee,
            "total": total,
        },
    )
    try:
        payment = await service_request(
            "POST",
            PAYMENTS_URL,
            "/api/v1/payments",
            payload={
                "order_id": order["id"],
                "amount": total,
                "method": payload.payment_method,
            },
        )
    except HTTPException:
        try:
            await service_request(
                "PATCH",
                ORDERS_URL,
                f"/api/v1/orders/{order['id']}/status",
                payload={"status": "payment_failed"},
            )
        except HTTPException:
            logger.exception("Could not mark order %s as payment_failed", order["id"])
        raise

    confirmed_order = await service_request(
        "PATCH",
        ORDERS_URL,
        f"/api/v1/orders/{order['id']}/status",
        payload={"status": "confirmed"},
    )
    background_tasks.add_task(
        send_order_notification,
        {
            "customer_name": payload.customer_name,
            "phone": payload.phone,
            "order_id": order["id"],
            "status": "order_confirmed",
            "message": f"Your DailyDash order {order['id']} is confirmed. Your total is ₹{total:.0f}.",
        },
    )
    return {**confirmed_order, "payment": payment}


@app.get("/api/v1/orders/{order_id}")
async def get_order(order_id: str) -> dict:
    return await service_request("GET", ORDERS_URL, f"/api/v1/orders/{order_id}")


@app.get("/api/v1/notifications")
async def list_notifications(phone: str | None = Query(default=None)) -> dict:
    params = {"phone": phone} if phone else None
    return await service_request("GET", NOTIFICATIONS_URL, "/api/v1/notifications", params=params)
