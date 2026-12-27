import json
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, text
from sqlmodel import Field, Session, SQLModel, create_engine, select


BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BACKEND_DIR.parent
DEFAULT_DATABASE_URL = f"sqlite:///{(BACKEND_DIR / 'freshmart.db').as_posix()}"


def normalize_database_url(url: str) -> str:
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg://", 1)
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+psycopg://", 1)
    return url


DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL))
IS_SQLITE = DATABASE_URL.startswith("sqlite")

if DATABASE_URL.startswith("sqlite:///"):
    db_file_path = DATABASE_URL.removeprefix("sqlite:///")
    if db_file_path and db_file_path != ":memory:":
        Path(db_file_path).parent.mkdir(parents=True, exist_ok=True)

connect_args = {"check_same_thread": False} if IS_SQLITE else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=not IS_SQLITE)


class Product(SQLModel, table=True):
    __tablename__ = "products"

    id: str = Field(primary_key=True, max_length=80)
    sort_order: int = Field(default=0)
    name: str = Field(max_length=160)
    price: float
    unit: str = Field(max_length=40)
    category: str = Field(index=True, max_length=80)
    image_url: str = Field(max_length=500)
    popular_picks: str = Field(default="no", max_length=3)
    today_deal: str = Field(default="no", max_length=3)
    original_price: float | None = None
    discount_label: str | None = Field(default=None, max_length=80)


class ProductCreate(SQLModel):
    id: str = Field(max_length=80)
    name: str = Field(max_length=160)
    price: float = Field(ge=0)
    unit: str = Field(max_length=40)
    category: str = Field(max_length=80)
    image_url: str = Field(max_length=500)
    popular_picks: str = Field(default="no", max_length=3)
    today_deal: str = Field(default="no", max_length=3)
    original_price: float | None = Field(default=None, ge=0)
    discount_label: str | None = Field(default=None, max_length=80)
    sort_order: int = 0


def product_payload(product: Product) -> dict:
    return {
        "id": product.id,
        "name": product.name,
        "price": product.price,
        "unit": product.unit,
        "category": product.category,
        "image_url": product.image_url,
        "popular_picks": product.popular_picks,
        "today_deal": product.today_deal,
        "original_price": product.original_price,
        "discount_label": product.discount_label,
    }


def initialize_database() -> None:
    SQLModel.metadata.create_all(engine)
    # Upgrade the original two-table SQLite database into one products table
    # while preserving existing popular picks and deal records.
    if IS_SQLITE:
        with engine.begin() as connection:
            tables = set(connection.execute(text(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )).scalars())

            if "popular_picks" in tables:
                connection.execute(text("""
                    INSERT OR IGNORE INTO products
                        (id, sort_order, name, price, unit, category, image_url,
                         popular_picks, today_deal, original_price, discount_label)
                    SELECT id, sort_order, name, price, unit, category, image_url,
                           'yes', 'no', NULL, NULL
                    FROM popular_picks
                """))

            if "today_deals" in tables:
                connection.execute(text("""
                    INSERT OR IGNORE INTO products
                        (id, sort_order, name, price, unit, category, image_url,
                         popular_picks, today_deal, original_price, discount_label)
                    SELECT id, sort_order, name, price, unit, category, image_url,
                           'no', 'yes', original_price, discount_label
                    FROM today_deals
                """))

            if "popular_picks" in tables:
                connection.execute(text("DROP TABLE popular_picks"))
            if "today_deals" in tables:
                connection.execute(text("DROP TABLE today_deals"))

    seed_products_if_empty()


def seed_products_if_empty() -> None:
    seed_file = BACKEND_DIR / "seed_products.json"
    if not seed_file.exists():
        return

    with Session(engine) as session:
        if session.exec(select(Product.id).limit(1)).first() is not None:
            return

        with seed_file.open(encoding="utf-8") as file:
            products = json.load(file)

        session.add_all(Product(**item) for item in products)
        session.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    yield


app = FastAPI(title="FreshMart API", lifespan=lifespan)
app.mount("/frontend", StaticFiles(directory=PROJECT_DIR / "frontend"), name="frontend")
app.mount("/images", StaticFiles(directory=PROJECT_DIR / "images"), name="images")


def get_session():
    with Session(engine) as session:
        yield session


@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ok"}
    except Exception:
        return JSONResponse(status_code=503, content={"status": "error"})


@app.get("/")
def home():
    return FileResponse(PROJECT_DIR / "frontend" / "index.html")


@app.get("/api/products")
def list_products(
    category: str | None = Query(default=None),
    session: Session = Depends(get_session),
):
    query = select(Product).order_by(Product.sort_order)
    if category:
        query = query.where(func.lower(Product.category) == category.strip().lower())
    return [product_payload(product) for product in session.scalars(query).all()]


@app.get("/api/popular-picks")
def list_popular_picks(session: Session = Depends(get_session)):
    products = session.scalars(
        select(Product)
        .where(Product.popular_picks == "yes")
        .order_by(Product.sort_order)
    ).all()
    return [product_payload(product) for product in products]


@app.get("/api/today-deals")
def list_today_deals(session: Session = Depends(get_session)):
    deals = session.scalars(
        select(Product)
        .where(Product.today_deal == "yes")
        .order_by(Product.sort_order)
    ).all()
    return [product_payload(deal) for deal in deals]


@app.post("/api/products", status_code=201)
def create_product(product: ProductCreate, session: Session = Depends(get_session)):
    if product.popular_picks not in {"yes", "no"} or product.today_deal not in {"yes", "no"}:
        raise HTTPException(status_code=422, detail="popular_picks and today_deal must be yes or no")
    if session.get(Product, product.id) is not None:
        raise HTTPException(status_code=409, detail="A product with this id already exists")
    saved_product = Product(**product.model_dump())
    session.add(saved_product)
    session.commit()
    session.refresh(saved_product)
    return product_payload(saved_product)


@app.post("/api/today-deals", status_code=201)
def create_today_deal(deal: ProductCreate, session: Session = Depends(get_session)):
    deal_data = deal.model_dump()
    deal_data["today_deal"] = "yes"
    deal_data["popular_picks"] = "no"
    return create_product(ProductCreate(**deal_data), session)
