CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS projects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_label text UNIQUE NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS upload_batches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    provider text NOT NULL,
    environment text,
    source text,
    payload_type text,
    event_count integer NOT NULL DEFAULT 0,
    report_count integer NOT NULL DEFAULT 0,
    rule_pack_version text,
    decision_gate_verdict text,
    decision_gate_score numeric,
    raw_payload jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id uuid NOT NULL REFERENCES upload_batches(id) ON DELETE CASCADE,
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    session_id text,
    anon_user_id text,
    event_name text NOT NULL,
    event_timestamp text,
    time_since_session_start numeric,
    build_version text,
    platform text,
    mission_id text,
    map_area_id text,
    payload jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id uuid NOT NULL REFERENCES upload_batches(id) ON DELETE CASCADE,
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    report_type text NOT NULL,
    report jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rule_packs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id uuid NOT NULL REFERENCES upload_batches(id) ON DELETE CASCADE,
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    rule_pack_version text,
    rules_scope text,
    rule_pack jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS events_project_event_name_idx
    ON events(project_id, event_name);

CREATE INDEX IF NOT EXISTS events_project_session_id_idx
    ON events(project_id, session_id);

CREATE INDEX IF NOT EXISTS upload_batches_project_created_at_idx
    ON upload_batches(project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS reports_project_report_type_idx
    ON reports(project_id, report_type);

CREATE INDEX IF NOT EXISTS rule_packs_project_version_idx
    ON rule_packs(project_id, rule_pack_version);
