# DailyDash

A small, Zepto-inspired neighbourhood grocery storefront backed by independently runnable FastAPI services.

Product and storefront photos are bundled locally in `public/products/`; photo sources and license information are listed in [`public/products/SOURCES.txt`](./public/products/SOURCES.txt).

The storefront includes a dedicated checkout page with delivery details, order review and cash-on-delivery, followed by an order tracker that advances through placed, confirmed, packed, out-for-delivery and delivered. Tracking is an accelerated frontend demo (about 40 seconds); it does not dispatch a courier or represent live delivery events.

Dash is a local rule-based chat assistant for product discovery, cart actions, delivery fees, cash-on-delivery questions, and easy recipe suggestions based on mentioned ingredients or cart items. It requires no API key or external AI service.

## Run with Docker Compose

From this directory:

```powershell
docker compose up --build
```

Open [http://localhost:5173](http://localhost:5173). The API gateway is available at [http://localhost:8000](http://localhost:8000), with interactive API documentation at [http://localhost:8000/docs](http://localhost:8000/docs). Stop the stack with `Ctrl+C`; run `docker compose down` to remove containers while retaining service database volumes.

## Run locally

Use Python 3.10+ and Node.js 20.19+ or 22.12+. Install the backend requirements once:

```powershell
python -m pip install -r backend/requirements.txt
```

Start each command in its own PowerShell window from this directory:

```powershell
Set-Location backend
$env:DATABASE_PATH = ".\data\catalogue.db"
python -m uvicorn services.catalogue.main:app --port 8001
```

```powershell
Set-Location backend
$env:DATABASE_PATH = ".\data\orders.db"
python -m uvicorn services.orders.main:app --port 8002
```

```powershell
Set-Location backend
$env:DATABASE_PATH = ".\data\payments.db"
python -m uvicorn services.payments.main:app --port 8003
```

```powershell
Set-Location backend
$env:DATABASE_PATH = ".\data\notifications.db"
python -m uvicorn services.notifications.main:app --port 8004
```

```powershell
Set-Location backend
$env:CATALOGUE_URL = "http://127.0.0.1:8001"
$env:ORDERS_URL = "http://127.0.0.1:8002"
$env:PAYMENTS_URL = "http://127.0.0.1:8003"
$env:NOTIFICATIONS_URL = "http://127.0.0.1:8004"
python -m uvicorn api_gateway.main:app --port 8000
```

Then in another window:

```powershell
npm install
npm run dev
```

The Vite server proxies `/api` requests to the gateway. If the services are stopped, the UI clearly switches to a sample catalogue; demo checkouts are not stored or charged.

## Service boundaries

| Component | Responsibility | Default port |
|---|---|---:|
| React + Vite frontend | Search, browse, cart, checkout and order confirmation | 5173 |
| API gateway | `/api/v1` entry point, product lookup, price calculation and checkout orchestration | 8000 |
| Catalogue | Product data and availability | 8001 |
| Orders | Durable order records and order status | 8002 |
| Payments | Durable cash-on-delivery payment intents | 8003 |
| Notifications | Durable notification records | 8004 |

Each service owns a separate SQLite database (`DATABASE_PATH`); services do not share tables. The gateway applies short HTTP timeouts and a per-service circuit breaker (three failures open it; a single probe is allowed after ten seconds), validates cart products against the catalogue and calculates prices server-side. On checkout, it creates an order, records a payment intent, confirms the order and dispatches a notification in the background. API routes are versioned under `/api/v1`; each service exposes `/health`.

The payment integration is intentionally a **cash-on-delivery demo**: it creates a `pending_collection` intent and does not process a real payment. Notifications are best-effort background work in the gateway process, not a durable message broker. For production, replace that dispatch with a durable outbox/queue, integrate a payment provider, and add customer authentication/authorization, rate limits, secrets management, TLS, inventory reservation and observability before accepting real traffic.

## Main paths

```text
src/App.jsx                         React storefront and cart/checkout interactions
src/components/CheckoutPage.jsx     Delivery details, payment choice and order summary
src/components/OrderTrackingPage.jsx Simulated order progress and delivery summary
src/styles.css                      Responsive storefront styling
backend/api_gateway/main.py         Versioned gateway and checkout orchestration
backend/services/catalogue/main.py  Product catalogue service
backend/services/orders/main.py     Orders service
backend/services/payments/main.py   Payment-intent service
backend/services/notifications/main.py Notification service
docker-compose.yml                  Local multi-container stack
```
