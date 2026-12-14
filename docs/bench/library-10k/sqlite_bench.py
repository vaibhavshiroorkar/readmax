"""Times Readmax's library query on a generated 10,000-book database.

Throwaway benchmark, not part of the app. The schema and the SQL are read from
the Rust sources, so they match the commit it runs on. Run:
    python docs/bench/library-10k/sqlite_bench.py
"""

import json
import random
import re
import sqlite3
import statistics
import tempfile
import time
from pathlib import Path

BOOKS = 10_000
ROOT = Path(__file__).resolve().parents[3]
STORE = ROOT / "src-tauri" / "src" / "store"


def rust_strings(text: str) -> list[str]:
    body = text.split("const MIGRATIONS: &[&str] = &[", 1)[1].split("\n];", 1)[0]
    body = re.sub(r"(?m)^\s*//.*$", "", body)
    return re.findall(r'"((?:[^"\\]|\\.)*)"', body)


def generate(db: sqlite3.Connection, shelved: int) -> None:
    random.seed(1)
    db.execute("INSERT INTO folders VALUES (1, 'D:/Books', 0, 0)")
    for s in range(1, 41):
        db.execute("INSERT INTO shelves VALUES (?, ?, 0)", (s, f"Group {s}"))
    for i in range(BOOKS):
        h = f"{i:032x}"
        author, series = f"Author {i % 1200}", f"Series {i % 600}" if i % 3 else None
        db.execute(
            "INSERT INTO books (hash, title, author, format, series, series_index,"
            " cover_version, meta_done, added_at, last_opened)"
            " VALUES (?, ?, ?, 'epub', ?, ?, 1, 1, ?, ?)",
            (h, f"The Long Title of Book Number {i}", author, series, i % 12, i,
             i if i % 10 == 0 else 0),
        )
        db.execute(
            "INSERT INTO files (path, hash, folder_id, size, mtime, seen_at)"
            " VALUES (?, ?, 1, 500000, 0, 0)",
            (f"D:/Books/{author}/book-{i}.epub", h),
        )
        if i % 4 == 0:
            db.execute(
                "INSERT INTO positions VALUES (?, ?, 0)",
                (h, json.dumps({"type": "cfi", "cfi": "x", "fraction": 0.4})),
            )
        if i % 5 == 0:
            db.executemany("INSERT INTO book_tags VALUES (?, ?)",
                           [(h, "fantasy"), (h, "fiction")])
    for i in random.sample(range(BOOKS), shelved):
        db.execute("INSERT INTO shelf_books VALUES (?, ?)",
                   (random.randint(1, 40), f"{i:032x}"))
    db.commit()


def timed(db: sqlite3.Connection, sql: str, runs: int = 7) -> float:
    ms = []
    for _ in range(runs):
        start = time.perf_counter()
        db.execute(sql).fetchall()
        ms.append((time.perf_counter() - start) * 1000)
    return statistics.median(ms)


def main() -> None:
    mod = (STORE / "mod.rs").read_text(encoding="utf-8")
    books_rs = (STORE / "books.rs").read_text(encoding="utf-8")
    select = re.search(r'const BOOK_SELECT: &str = "(.*?)";', books_rs, re.S).group(1)
    print("sqlite", sqlite3.sqlite_version)
    for shelved in (0, 1_000, 5_000, 10_000):
        with tempfile.TemporaryDirectory() as tmp:
            db = sqlite3.connect(Path(tmp) / "library.db")
            db.execute("PRAGMA journal_mode=WAL")
            for script in rust_strings(mod):
                db.executescript(script)
            # Migration 8 adds the index; time the schema without it first.
            db.execute("DROP INDEX IF EXISTS shelf_books_by_hash")
            generate(db, shelved)
            before = timed(db, select)
            db.execute("CREATE INDEX shelf_books_by_hash ON shelf_books(hash)")
            after = timed(db, select)
            print(f"shelved={shelved:>6}  all_books {before:8.1f} ms"
                  f"  with index on shelf_books(hash) {after:6.1f} ms")
            if shelved == 5_000:
                rows = db.execute(select).fetchall()
                print("payload about", len(json.dumps(rows)) // 1024, "KiB as arrays")
                db.execute("DROP INDEX shelf_books_by_hash")
                for row in db.execute("EXPLAIN QUERY PLAN " + select):
                    print("   ", row[3])
                folder = ("SELECT count(DISTINCT hash) FROM files"
                          " WHERE folder_id = 1 AND missing = 0")
                print("folder count", round(timed(db, folder), 1), "ms")
            db.close()


if __name__ == "__main__":
    main()
