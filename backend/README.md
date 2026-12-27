# FreshMart API

FreshMart uses SQLModel and one `products` table for the catalog, popular picks, and today's
deals. The `popular_picks` and `today_deal` columns store `yes` or `no`. On
startup, the app moves rows from the earlier `popular_picks` and `today_deals`
tables into `products`, then removes those old tables. Product records are
managed in the database through the API; image files alone do not create
products because their price, category, and unit need to be provided.

## Run locally

From the project root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
uvicorn backend.main:app --reload
```

Open `http://127.0.0.1:8000/`. APIs:

- `GET /api/products` lists all products; add `?category=fruits` to filter.
- `GET /api/popular-picks` lists products with `popular_picks = yes`.
- `GET /api/today-deals` lists products with `today_deal = yes`.
- `POST /api/products` adds a catalog product.
- `POST /api/today-deals` adds a product marked as a deal.

Interactive API docs are at `/docs`. The SQLite database is
`backend/freshmart.db`.

