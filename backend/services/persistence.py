"""
High-Performance SQLite (WAL) Operational Persistence Store for UKIS P-011.

Provides zero-dependency ACID persistence across restarts for:
- Citizen safety check-ins & DPDP Act 2023 erasure
- Crowdsourced mountain hazard reports & moderation state
- Live shelter occupancy overrides
- Cryptographically chained admin audit logs
- DPDP encrypted emergency subscriber registry
- Active disaster alerts & SOS beacon dispatches
- Offline Bluetooth mesh sync reports & subscriber locale profiles

Uses SQLite WAL mode with PRAGMA optimizations for concurrent reads + fast writes.
Automatically uses isolated in-memory storage under pytest so test runs remain
100% deterministic without polluting disk state.
"""

from __future__ import annotations

import json
import os
import sqlite3
import sys
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional


class OperationalPersistenceStore:
    """Thread-safe SQLite WAL persistence backend for operational services."""

    def __init__(self, db_path: Optional[str] = None):
        is_pytest = "pytest" in sys.modules or bool(os.getenv("PYTEST_CURRENT_TEST"))
        if db_path:
            self.db_path = db_path
        elif is_pytest:
            self.db_path = ":memory:"
        else:
            default_dir = Path(__file__).resolve().parent.parent.parent / "data_cache"
            default_dir.mkdir(parents=True, exist_ok=True)
            self.db_path = str(default_dir / "ukis_operations.db")

        self._lock = threading.RLock()
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._configure_pragmas()
        self._init_schema()

    def _configure_pragmas(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            if self.db_path != ":memory:":
                cur.execute("PRAGMA journal_mode=WAL;")
                cur.execute("PRAGMA synchronous=NORMAL;")
            cur.execute("PRAGMA foreign_keys=ON;")
            cur.execute("PRAGMA temp_store=MEMORY;")
            cur.execute("PRAGMA cache_size=-16000;")  # 16 MB page cache
            cur.execute("PRAGMA busy_timeout=5000;")
            self._conn.commit()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS kv_records (
                    namespace TEXT NOT NULL,
                    record_key TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    updated_at REAL NOT NULL DEFAULT (unixepoch('now')),
                    PRIMARY KEY (namespace, record_key)
                );
                CREATE INDEX IF NOT EXISTS idx_kv_namespace_updated
                    ON kv_records (namespace, updated_at DESC);

                CREATE TABLE IF NOT EXISTS citizen_checkins (
                    checkin_id TEXT PRIMARY KEY,
                    phone_hash TEXT NOT NULL,
                    status TEXT NOT NULL,
                    district TEXT NOT NULL,
                    lat REAL,
                    lon REAL,
                    message TEXT,
                    timestamp TEXT NOT NULL,
                    linked_contacts_json TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_chk_phone_hash
                    ON citizen_checkins (phone_hash);
                CREATE INDEX IF NOT EXISTS idx_chk_district
                    ON citizen_checkins (district, timestamp DESC);

                CREATE TABLE IF NOT EXISTS citizen_hazard_reports (
                    report_id TEXT PRIMARY KEY,
                    reporter_phone_hash TEXT NOT NULL,
                    district TEXT NOT NULL,
                    hazard_type TEXT NOT NULL,
                    category TEXT NOT NULL,
                    description TEXT NOT NULL,
                    photo_url TEXT,
                    lat REAL NOT NULL,
                    lon REAL NOT NULL,
                    submitted_at TEXT NOT NULL,
                    status TEXT NOT NULL,
                    verification_notes TEXT,
                    verified_by TEXT,
                    is_unverified INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_rpt_status_dist
                    ON citizen_hazard_reports (status, district, submitted_at DESC);

                CREATE TABLE IF NOT EXISTS shelters (
                    shelter_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    district TEXT NOT NULL,
                    elevation_m REAL NOT NULL,
                    capacity INTEGER NOT NULL,
                    current_occupancy INTEGER NOT NULL,
                    is_live INTEGER NOT NULL,
                    last_updated TEXT NOT NULL,
                    helpline TEXT NOT NULL,
                    address TEXT
                );
                CREATE INDEX IF NOT EXISTS idx_shelters_district
                    ON shelters (district);

                CREATE TABLE IF NOT EXISTS admin_audit_logs (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT,
                    audit_id TEXT UNIQUE NOT NULL,
                    action_type TEXT NOT NULL,
                    admin_user TEXT NOT NULL,
                    target_id TEXT NOT NULL,
                    details_json TEXT NOT NULL,
                    timestamp TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_audit_user_action
                    ON admin_audit_logs (admin_user, action_type, seq DESC);

                CREATE TABLE IF NOT EXISTS dpdp_subscribers (
                    subscriber_id TEXT PRIMARY KEY,
                    encrypted_phone TEXT NOT NULL,
                    phone_hash TEXT NOT NULL,
                    device_token TEXT,
                    locale TEXT NOT NULL,
                    district TEXT NOT NULL,
                    lat REAL,
                    lon REAL,
                    registered_at_epoch REAL NOT NULL,
                    purpose TEXT NOT NULL,
                    retention_expiry_epoch REAL NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_dpdp_phone_hash
                    ON dpdp_subscribers (phone_hash);
                CREATE INDEX IF NOT EXISTS idx_dpdp_district_exp
                    ON dpdp_subscribers (district, retention_expiry_epoch);

                CREATE TABLE IF NOT EXISTS sos_dispatches (
                    dispatch_id TEXT PRIMARY KEY,
                    phone_hash TEXT NOT NULL,
                    district TEXT NOT NULL,
                    lat REAL NOT NULL,
                    lon REAL NOT NULL,
                    nearest_shelter TEXT,
                    status TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_sos_district_ts
                    ON sos_dispatches (district, created_at DESC);
                """
            )
            self._conn.commit()

    def execute(self, sql: str, params: tuple = ()) -> List[Dict[str, Any]]:
        with self._lock:
            cur = self._conn.execute(sql, params)
            if sql.lstrip().upper().startswith(("SELECT", "PRAGMA")):
                rows = [dict(r) for r in cur.fetchall()]
                return rows
            self._conn.commit()
            return []

    def upsert_kv(self, namespace: str, key: str, payload: Any) -> None:
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO kv_records (namespace, record_key, payload_json, updated_at)
                VALUES (?, ?, ?, unixepoch('now'))
                ON CONFLICT(namespace, record_key) DO UPDATE SET
                    payload_json = excluded.payload_json,
                    updated_at = excluded.updated_at
                """,
                (namespace, key, json.dumps(payload)),
            )
            self._conn.commit()

    def load_kv_namespace(self, namespace: str) -> Dict[str, Any]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT record_key, payload_json FROM kv_records WHERE namespace = ?",
                (namespace,),
            ).fetchall()
            return {r["record_key"]: json.loads(r["payload_json"]) for r in rows}

    def delete_kv(self, namespace: str, key: str) -> None:
        with self._lock:
            self._conn.execute(
                "DELETE FROM kv_records WHERE namespace = ? AND record_key = ?",
                (namespace, key),
            )
            self._conn.commit()

    def stats(self) -> Dict[str, Any]:
        with self._lock:
            tables = [
                "citizen_checkins",
                "citizen_hazard_reports",
                "shelters",
                "admin_audit_logs",
                "dpdp_subscribers",
                "sos_dispatches",
                "kv_records",
            ]
            counts: Dict[str, int] = {}
            for tbl in tables:
                row = self._conn.execute(f"SELECT COUNT(*) AS cnt FROM {tbl}").fetchone()
                counts[tbl] = int(row["cnt"]) if row else 0
            return {
                "engine": "sqlite3-wal",
                "db_path": self.db_path,
                "table_counts": counts,
            }


persistence_store = OperationalPersistenceStore()
