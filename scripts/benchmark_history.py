"""Compare identical queries on synthetic data. Never connect to the user's store."""

from statistics import median
from timeit import repeat

from sqlalchemy import insert

from backend.core.database import build_engine
from backend.core.migrations import lookup_indexes
from backend.models.entities import ResumeRow


def main():
    engine = build_engine("sqlite://")
    sql = "SELECT * FROM resumes ORDER BY created_at DESC, id DESC LIMIT 20"
    try:
        with engine.begin() as db:
            # The database lives only on this connection.
            ResumeRow.__table__.create(db)
            db.execute(
                insert(ResumeRow),
                [{"id": str(i), "payload": {"raw_text": "X" * 512}} for i in range(20_000)],
            )

            def fetch():
                return db.exec_driver_sql(sql).all()

            expected = fetch()
            index = next(item for item in lookup_indexes if item.table is ResumeRow.__table__)
            index.drop(db)
            for label in ("baseline", "indexed"):
                if label == "indexed":
                    index.create(db)
                if expected != fetch():
                    raise RuntimeError("Pagination order changed")
                plan = db.exec_driver_sql(f"EXPLAIN QUERY PLAN {sql} -- {label}").all()
                times = repeat(fetch, number=10, repeat=5)
                print(f"{label}: {median(times) * 1000 / 10:.3f} ms/query", plan)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
