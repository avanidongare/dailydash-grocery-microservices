import json

from fastapi import FastAPI, HTTPException, Query

from shared.sqlite import connect, database_path

app = FastAPI(title="DailyDash Catalogue Service", version="1.0.0")
DB_PATH = database_path("catalogue")

SEED_PRODUCTS = [
    ("milk", "Farm fresh milk", "Full cream · 500 ml", 32, "Dairy", "🥛", "blue", "FRESH"),
    ("eggs", "Farm eggs", "Pack of 6 · protein rich", 54, "Dairy", "🥚", "yellow", "BESTSELLER"),
    ("bread", "Whole wheat bread", "Soft & wholesome · 400 g", 45, "Bakery", "🍞", "peach", "FRESH"),
    ("banana", "Robusta banana", "Naturally sweet · 6 pcs", 42, "Fruits", "🍌", "yellow", "DEAL"),
    ("avocado", "Fresh avocados", "Ready to eat · 2 pcs", 119, "Fruits", "🥑", "green", "PREMIUM"),
    ("tomato", "Local tomatoes", "Farm picked · 500 g", 28, "Vegetables", "🍅", "pink", "FARM FRESH"),
    ("spinach", "Baby spinach", "Washed & ready · 100 g", 35, "Vegetables", "🥬", "green", "FRESH"),
    ("chips", "Classic salted chips", "Crunchy snack · 52 g", 20, "Snacks", "🍟", "peach", "DEAL"),
    ("yogurt", "Greek yogurt", "High protein · Greek style", 65, "Dairy", "🥣", "blue", "NEW"),
    ("orange", "Nagpur oranges", "Juicy & sweet · 4 pcs", 69, "Fruits", "🍊", "peach", "SEASONAL"),
    ("cucumber", "English cucumber", "Crisp & cool · 2 pcs", 36, "Vegetables", "🥒", "green", "FARM FRESH"),
    ("cookies", "Choco chip cookies", "Baked with love · 200 g", 89, "Snacks", "🍪", "yellow", "TREAT YOURSELF"),
]


@app.on_event("startup")
def initialize_database() -> None:
    with connect(DB_PATH) as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS products (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, detail TEXT NOT NULL,
                price REAL NOT NULL, category TEXT NOT NULL, emoji TEXT NOT NULL,
                color TEXT NOT NULL, tag TEXT NOT NULL, available INTEGER NOT NULL DEFAULT 1
            )"""
        )
        connection.executemany(
            """INSERT OR IGNORE INTO products
               (id, name, detail, price, category, emoji, color, tag)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            SEED_PRODUCTS,
        )


@app.get("/health")
def health() -> dict[str, str]:
    return {"service": "catalogue", "status": "ok"}


@app.get("/api/v1/products")
def list_products(category: str | None = Query(default=None)) -> dict[str, list[dict]]:
    with connect(DB_PATH) as connection:
        if category and category != "All":
            rows = connection.execute(
                "SELECT * FROM products WHERE available = 1 AND category = ? ORDER BY name",
                (category,),
            ).fetchall()
        else:
            rows = connection.execute(
                "SELECT * FROM products WHERE available = 1 ORDER BY name"
            ).fetchall()
    return {"items": [dict(row) for row in rows]}


@app.get("/api/v1/products/{product_id}")
def get_product(product_id: str) -> dict:
    with connect(DB_PATH) as connection:
        row = connection.execute(
            "SELECT * FROM products WHERE id = ? AND available = 1", (product_id,)
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return dict(row)
