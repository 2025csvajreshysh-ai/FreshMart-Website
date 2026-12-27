import os
import tempfile
import unittest
from pathlib import Path

from fastapi import HTTPException
from sqlmodel import Session

_TEMP_DIR = tempfile.TemporaryDirectory()
_TEST_DB = Path(_TEMP_DIR.name) / "test_freshmart.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"

from backend import main  # noqa: E402


class FreshMartBackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        main.initialize_database()
        # Calling a second time verifies seeding is idempotent.
        main.initialize_database()

    @classmethod
    def tearDownClass(cls) -> None:
        main.engine.dispose()
        _TEMP_DIR.cleanup()

    def test_normalize_database_url(self) -> None:
        self.assertEqual(
            main.normalize_database_url("postgres://u:p@host/db?sslmode=require"),
            "postgresql+psycopg://u:p@host/db?sslmode=require",
        )
        self.assertEqual(
            main.normalize_database_url("postgresql://u:p@host/db?sslmode=require"),
            "postgresql+psycopg://u:p@host/db?sslmode=require",
        )
        self.assertEqual(
            main.normalize_database_url("postgresql+psycopg://u:p@host/db"),
            "postgresql+psycopg://u:p@host/db",
        )
        self.assertEqual(
            main.normalize_database_url("sqlite:///backend/freshmart.db"),
            "sqlite:///backend/freshmart.db",
        )

    def test_health_check_ok(self) -> None:
        self.assertEqual(main.health_check(), {"status": "ok"})

    def test_seeded_counts_and_no_duplicates(self) -> None:
        with Session(main.engine) as session:
            products = main.list_products(None, session)
            popular = main.list_popular_picks(session)
            deals = main.list_today_deals(session)

        self.assertEqual(len(products), 38)
        self.assertEqual(len(popular), 15)
        self.assertEqual(len(deals), 5)
        self.assertEqual(len({p["id"] for p in products}), len(products))
        self.assertTrue(all(p["popular_picks"] == "yes" for p in popular))
        self.assertTrue(all(d["today_deal"] == "yes" for d in deals))

    def test_category_filter_case_insensitive(self) -> None:
        with Session(main.engine) as session:
            fruits_lower = main.list_products("fruits", session)
            fruits_upper = main.list_products("FRUITS", session)

        self.assertGreater(len(fruits_lower), 0)
        self.assertEqual(len(fruits_lower), len(fruits_upper))
        self.assertTrue(all(p["category"] == "fruits" for p in fruits_lower))

    def test_create_product_validation_and_conflict(self) -> None:
        bad_product = main.ProductCreate(
            id="bad-item",
            name="Bad Item",
            price=10.0,
            unit="kg",
            category="fruits",
            image_url="/images/Apples.webp",
            popular_picks="foo",
        )
        with Session(main.engine) as session:
            with self.assertRaises(HTTPException) as ctx:
                main.create_product(bad_product, session)
        self.assertEqual(ctx.exception.status_code, 422)

        duplicate = main.ProductCreate(
            id="apple",
            name="Apples",
            price=180.0,
            unit="kg",
            category="fruits",
            image_url="/images/Apples.webp",
        )
        with Session(main.engine) as session:
            with self.assertRaises(HTTPException) as ctx:
                main.create_product(duplicate, session)
        self.assertEqual(ctx.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
