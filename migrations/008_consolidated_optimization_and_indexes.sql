-- ============================================================================
-- UKIS 2026 P-011: Consolidated Database Schema & Query Optimization Patch
-- PostgreSQL 16 + PostGIS + Optional TimescaleDB Hypertables
-- ============================================================================

-- 1. Operational Citizen Safety & DPDP Act 2023 Persistence Tables
CREATE TABLE IF NOT EXISTS citizen_checkins (
    checkin_id VARCHAR(64) PRIMARY KEY,
    phone_hash VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'SAFE',
    district VARCHAR(128) NOT NULL,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    message TEXT,
    linked_contact_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_citizen_checkins_phone_hash ON citizen_checkins (phone_hash);
CREATE INDEX IF NOT EXISTS idx_citizen_checkins_district_time ON citizen_checkins (district, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_citizen_checkins_contacts_gin ON citizen_checkins USING GIN (linked_contact_hashes);

CREATE TABLE IF NOT EXISTS citizen_hazard_reports (
    report_id VARCHAR(64) PRIMARY KEY,
    reporter_phone_hash VARCHAR(64) NOT NULL,
    district VARCHAR(128) NOT NULL,
    hazard_type VARCHAR(64) NOT NULL,
    category VARCHAR(64) NOT NULL,
    description TEXT NOT NULL,
    photo_url TEXT,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    geom geometry(Point, 4326),
    status VARCHAR(32) NOT NULL DEFAULT 'UNVERIFIED',
    is_unverified BOOLEAN NOT NULL DEFAULT TRUE,
    verification_notes TEXT,
    verified_by VARCHAR(128),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_citizen_reports_status_dist ON citizen_hazard_reports (status, district, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_citizen_reports_geom ON citizen_hazard_reports USING GIST (geom);

CREATE TABLE IF NOT EXISTS dpdp_subscribers (
    subscriber_id VARCHAR(64) PRIMARY KEY,
    encrypted_phone TEXT NOT NULL DEFAULT '',
    phone_hash VARCHAR(64) NOT NULL,
    device_token VARCHAR(256),
    locale VARCHAR(16) NOT NULL DEFAULT 'hi-IN',
    district VARCHAR(128) NOT NULL DEFAULT 'Chamoli',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    purpose VARCHAR(64) NOT NULL DEFAULT 'EMERGENCY_DISASTER_NOTIFICATION_ONLY',
    registered_at_epoch DOUBLE PRECISION NOT NULL,
    retention_expiry_epoch DOUBLE PRECISION NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dpdp_sub_phone_hash ON dpdp_subscribers (phone_hash);
CREATE INDEX IF NOT EXISTS idx_dpdp_sub_district_exp ON dpdp_subscribers (district, retention_expiry_epoch);

CREATE TABLE IF NOT EXISTS sos_dispatches (
    dispatch_id VARCHAR(64) PRIMARY KEY,
    phone_hash VARCHAR(64) NOT NULL,
    district VARCHAR(128) NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    nearest_shelter_id VARCHAR(64),
    nearest_shelter_name VARCHAR(255),
    status VARCHAR(32) NOT NULL DEFAULT 'DISPATCHED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sos_dispatches_district_time ON sos_dispatches (district, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_trail_chain (
    log_id VARCHAR(64) PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    user_id VARCHAR(128) NOT NULL,
    role VARCHAR(32) NOT NULL,
    action VARCHAR(128) NOT NULL,
    details TEXT NOT NULL,
    state_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
    previous_hash VARCHAR(128) NOT NULL,
    current_hash VARCHAR(128) NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_audit_trail_chain_ts ON audit_trail_chain (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_trail_chain_user ON audit_trail_chain (user_id, action);

-- 2. Spatial, Partial, and Composite Indexes on Core Tables
CREATE INDEX IF NOT EXISTS idx_raw_obs_location_gist ON raw_observations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_raw_obs_provenance_gin ON raw_observations USING GIN (provenance);
CREATE INDEX IF NOT EXISTS idx_raw_obs_mode_time ON raw_observations (data_mode, observation_time DESC);

CREATE INDEX IF NOT EXISTS idx_predictions_location_gist ON predictions USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_predictions_mode_time ON predictions (data_mode, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_alerts_active_dedup ON alerts (status, dedup_key, expires_at) WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_alerts_location_gist ON alerts USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_alerts_region_status ON alerts (region, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_citizen_pings_unverified ON citizen_pings (verified, reported_hazard) WHERE verified = FALSE;
CREATE INDEX IF NOT EXISTS idx_telemetry_station_time ON telemetry_features (station_id, timestamp DESC) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_road_edges_passable ON road_edges (from_node, to_node) WHERE is_blocked = FALSE;
CREATE INDEX IF NOT EXISTS idx_audit_log_action_ts ON audit_log (action, timestamp DESC);

-- 3. Conditional TimescaleDB Hypertable Promotion (safe no-op if extension absent)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'timescaledb') THEN
        PERFORM create_hypertable('raw_observations', 'observation_time', if_not_exists => TRUE, migrate_data => TRUE);
        PERFORM create_hypertable('telemetry_features', 'timestamp', if_not_exists => TRUE, migrate_data => TRUE);
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'TimescaleDB hypertable setup skipped: %', SQLERRM;
END $$;
