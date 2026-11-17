"""
Regression & Optimization Tests for UKIS P-011 Full-Stack Fixes:
1. /api/v1/data/hydrology/current happy path (no NameError on cached hit)
2. /api/v1/system/regions (flood_season & available_providers present)
3. /api/v1/mountain/prioritization (Field-Monitoring Prioritization Matrix)
4. /api/v1/action/sos/dispatch (SOS beacon dispatch + nearest shelter + audit log)
5. SQLite WAL persistence across simulated service restart
6. CAP XML sender remediation (USDMA, zero ASDMA remnants)
"""

from datetime import datetime, timezone
import tempfile
from pathlib import Path

import pytest
from httpx import AsyncClient, ASGITransport

from backend.main import app
from backend.services.cache import telemetry_cache
from backend.services.persistence import OperationalPersistenceStore


@pytest.mark.asyncio
async def test_hydrology_current_happy_path_after_cache_populate():
    telemetry_cache.set_telemetry(
        station_id="CWC_GAUGE_REGRESSION_01",
        payload={
            "source": "CWC_PHYSICAL_RIVER_GAUGE",
            "river_water_level_m": 1852.4,
            "river_surge_m_hr": 0.42,
            "danger_level_m": 1855.0,
            "warning_level_m": 1853.5,
        },
    )
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get(
            "/api/v1/data/hydrology/current?station_id=CWC_GAUGE_REGRESSION_01&district=Chamoli"
        )
    assert res.status_code == 200
    body = res.json()
    assert body["active_source"] == "CWC_PHYSICAL_RIVER_GAUGE"
    assert body["data_quality"] == "LIVE"
    assert body["missing_inputs"] == []
    assert body["hydrology"]["water_level_meters"] == 1852.4


@pytest.mark.asyncio
async def test_system_regions_contains_season_and_providers():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/system/regions")
    assert res.status_code == 200
    regions = res.json()["regions"]
    assert len(regions) == 1
    uk = regions[0]
    assert uk["region_id"] == "uttarakhand"
    assert "flood_season" in uk and len(uk["flood_season"]) > 0
    assert "available_providers" in uk and "open_meteo" in uk["available_providers"]


@pytest.mark.asyncio
async def test_mountain_prioritization_matrix():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/mountain/prioritization")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "SUCCESS"
    assert data["total_zones"] == 13
    scores = [z["priority_score"] for z in data["zones"]]
    assert scores == sorted(scores, reverse=True)
    assert all(
        z["priority_tier"] in ("P1_IMMEDIATE_FIELD_DEPLOY", "P2_HIGH_SURVEILLANCE", "P3_BASELINE_MONITORING")
        for z in data["zones"]
    )


@pytest.mark.asyncio
async def test_action_sos_dispatch_and_nearest_shelter():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.post(
            "/api/v1/action/sos/dispatch",
            json={
                "phone": "+919876543219",
                "district": "Chamoli",
                "lat": 30.5564,
                "lon": 79.5670,
            },
        )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "SOS_BEACON_LOGGED"
    assert body["dispatch_id"].startswith("SOS-")
    assert body["district"] == "Chamoli"
    assert "Joshimath" in body["nearest_shelter"]
    assert body["distance_km"] is not None and body["distance_km"] < 5.0


@pytest.mark.asyncio
async def test_cap_xml_uses_usdma_sender():
    from backend.services.alert_dispatch import alert_dispatch_service, AlertPayload

    alert_dispatch_service.dispatch_alert(
        AlertPayload(
            risk_level="CRITICAL",
            region="Chamoli RegTest Basin",
            latitude=30.5526,
            longitude=79.5632,
            reason="Regression verification alert",
            prediction_horizon_minutes=30,
        )
    )
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/data/alerts/active?format=cap_xml")
    assert res.status_code == 200
    assert "<sender>usdma.eoc@uk.gov.in</sender>" in res.text
    assert "asdma" not in res.text.lower()


def test_sqlite_wal_persistence_roundtrip():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_file = str(Path(tmpdir) / "ops_test.db")
        store_a = OperationalPersistenceStore(db_path=db_file)
        store_a.upsert_kv("audit_trail_chain", "AUD-0001", {"action": "BOOT", "ok": True})
        store_a.execute(
            """
            INSERT INTO citizen_checkins (checkin_id, phone_hash, status, district, lat, lon, message, timestamp, linked_contacts_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            ("chk_1", "hash_abc", "SAFE", "Chamoli", 30.55, 79.56, "All good", datetime.now(timezone.utc).isoformat(), "[]"),
        )
        store_a._conn.close()

        # Simulate process restart with new connection to same WAL DB
        store_b = OperationalPersistenceStore(db_path=db_file)
        kv = store_b.load_kv_namespace("audit_trail_chain")
        rows = store_b.execute("SELECT * FROM citizen_checkins WHERE checkin_id = ?", ("chk_1",))
        store_b._conn.close()

        assert kv["AUD-0001"]["action"] == "BOOT"
        assert len(rows) == 1
        assert rows[0]["district"] == "Chamoli"


@pytest.mark.asyncio
async def test_statewide_13_district_matrix_and_dpdp_sms_fanout():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        matrix_res = await client.get("/api/v1/alerts/state-matrix")
        assert matrix_res.status_code == 200
        matrix = matrix_res.json()
        assert matrix["state"] == "Uttarakhand"
        assert matrix["total_districts"] == 13
        for dist in ("Chamoli", "Rudraprayag", "Uttarkashi", "Pithoragarh", "Nainital", "Haridwar"):
            assert dist in matrix["district_states"]

        # Register 2 subscribers in Chamoli with Garhwali and Hindi preferences
        sub1 = await client.post(
            "/api/v1/citizen/sms-subscribe",
            json={"phone": "+919876500111", "district": "Chamoli", "locale": "gbm-IN"},
        )
        sub2 = await client.post(
            "/api/v1/citizen/sms-subscribe",
            json={"phone": "+919876500222", "district": "Chamoli", "locale": "hi-IN"},
        )
        assert sub1.status_code == 200 and sub2.status_code == 200

        # Fan out alerts in SIMULATION mode across subscribers
        bcast = await client.post(
            "/api/v1/admin/alerts/broadcast-sms",
            json={"district": "Chamoli", "hazard_level": "CRITICAL", "river_surge_m_hr": 1.8, "mode": "SIMULATION"},
        )
        assert bcast.status_code == 200
        bbody = bcast.json()
        assert bbody["total_matched"] >= 2
        assert bbody["simulated"] >= 2

        # DPDP Right to Erasure cleanup
        del1 = await client.delete("/api/v1/citizen/sms-subscribe?phone=%2B919876500111")
        del2 = await client.delete("/api/v1/citizen/sms-subscribe?phone=%2B919876500222")
        assert del1.json()["erased"] is True
        assert del2.json()["erased"] is True

