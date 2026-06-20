import { timingSafeEqual } from "node:crypto";
import { getDatabase } from "@/lib/database";
import {
  getFiniteNumber,
  getObject,
  getString,
  isJsonObject,
  type JsonObject,
} from "@/lib/json";

const PROJECT_LABEL_PATTERN = /^[A-Za-z0-9._-]+$/;

export interface IngestEnvelope {
  source: string;
  provider: string;
  environment?: string;
  projectLabel: string;
  payloadType: string;
  payload: JsonObject;
}

export interface ExtractedReport {
  report_type: string;
  report: JsonObject;
}

export interface ExtractedBundle {
  events: JsonObject[];
  reports: ExtractedReport[];
  rulePack?: JsonObject;
  rulePackVersion?: string;
  rulesScope?: string;
  decisionGateVerdict?: string;
  decisionGateScore?: number;
}

export interface StoredSummary {
  batchId: string;
  eventCount: number;
  reportCount: number;
  storedEvents: boolean;
  storedReports: boolean;
  storedRulePack: boolean;
}

interface IdRow {
  id: string;
}

type DatabaseStep =
  | "project_upsert_failed"
  | "batch_insert_failed"
  | "events_insert_failed"
  | "reports_insert_failed"
  | "rule_pack_insert_failed";

function logDatabaseStep(step: DatabaseStep, error: unknown): void {
  if (process.env.NODE_ENV !== "production") {
    const details = error instanceof Error
      ? { name: error.name, message: error.message }
      : { message: "Unknown database error" };
    console.error(step, details);
  }
}

async function runDatabaseStep<T>(step: DatabaseStep, operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    logDatabaseStep(step, error);
    throw error;
  }
}

export function secureTokenMatches(expected: string, received: string | null): boolean {
  if (!received) {
    return false;
  }

  const expectedBytes = Buffer.from(expected, "utf8");
  const receivedBytes = Buffer.from(received, "utf8");
  return expectedBytes.length === receivedBytes.length
    && timingSafeEqual(expectedBytes, receivedBytes);
}

export function validateIngestEnvelope(value: unknown):
  | { ok: true; envelope: IngestEnvelope }
  | { ok: false; error: string } {
  if (!isJsonObject(value)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const source = getString(value, "source")?.trim();
  const provider = getString(value, "provider")?.trim();
  const environment = getString(value, "environment")?.trim();
  const projectLabel = getString(value, "project_label")?.trim();
  const payloadType = getString(value, "payload_type")?.trim();
  const payload = getObject(value, "payload");

  if (source !== "CaosBridge Funnel Lab") {
    return { ok: false, error: "source must be 'CaosBridge Funnel Lab'." };
  }
  if (provider !== "vercel_neon") {
    return { ok: false, error: "provider must be 'vercel_neon'." };
  }
  if (payloadType !== "funnel_lab_bundle") {
    return { ok: false, error: "payload_type must be 'funnel_lab_bundle'." };
  }
  if (!projectLabel) {
    return { ok: false, error: "project_label is required." };
  }
  if (projectLabel.length > 128 || !PROJECT_LABEL_PATTERN.test(projectLabel)) {
    return {
      ok: false,
      error: "project_label must be 1-128 characters using letters, numbers, dot, underscore, or hyphen.",
    };
  }
  if (environment && environment.length > 128) {
    return { ok: false, error: "environment must be 128 characters or fewer." };
  }
  if (!payload) {
    return { ok: false, error: "payload must be a JSON object." };
  }

  return {
    ok: true,
    envelope: {
      source,
      provider,
      environment,
      projectLabel,
      payloadType,
      payload,
    },
  };
}

function firstObjectArray(...candidates: unknown[]): JsonObject[] {
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate.filter(isJsonObject);
    }
  }
  return [];
}

function addReport(
  reports: Map<string, ExtractedReport>,
  reportType: string,
  candidate: unknown,
): void {
  if (isJsonObject(candidate) && !reports.has(reportType)) {
    reports.set(reportType, { report_type: reportType, report: candidate });
  }
}

function getRulePackCandidate(payload: JsonObject, payloadData?: JsonObject): JsonObject | undefined {
  const candidates = [
    payload.rule_pack,
    payload.decision_gate_rules,
    payloadData?.rule_pack,
    payloadData?.decision_gate_rules,
    payloadData?.rules,
  ];
  return candidates.find(isJsonObject);
}

export function extractBundle(payload: JsonObject): ExtractedBundle {
  const payloadData = getObject(payload, "payload_data");
  const mockTelemetry = payloadData
    ? getObject(payloadData, "mock_telemetry")
    : getObject(payload, "mock_telemetry");

  const events = firstObjectArray(
    mockTelemetry?.events,
    payloadData?.events,
    payload.events,
  ).filter((event) => Boolean(getString(event, "event_name")?.trim()));

  const reports = new Map<string, ExtractedReport>();
  if (payloadData) {
    addReport(reports, "funnel_report", payloadData.funnel_analysis);
    addReport(reports, "event_schema", payloadData.event_schema);
    addReport(reports, "decision_gate_report", payloadData.decision_gate_report);
    addReport(reports, "technical_integration_plan", payloadData.technical_integration_plan);

    const reportObject = getObject(payloadData, "reports");
    if (reportObject) {
      for (const [reportType, report] of Object.entries(reportObject)) {
        addReport(reports, reportType, report);
      }
    }
  }

  addReport(reports, "funnel_report", payload.funnel_report);
  addReport(reports, "event_schema", payload.event_schema);
  addReport(reports, "decision_gate_report", payload.decision_gate_report);
  addReport(reports, "technical_integration_plan", payload.technical_integration_plan);

  if (Array.isArray(payload.reports)) {
    for (const report of payload.reports) {
      if (!isJsonObject(report)) {
        continue;
      }
      const reportType = getString(report, "report_type")
        ?? getString(report, "data_type")
        ?? "unknown_report";
      addReport(reports, reportType, report);
    }
  } else {
    const reportObject = getObject(payload, "reports");
    if (reportObject) {
      for (const [reportType, report] of Object.entries(reportObject)) {
        addReport(reports, reportType, report);
      }
    }
  }

  const rulePack = getRulePackCandidate(payload, payloadData);
  const decisionGate = reports.get("decision_gate_report")?.report;

  return {
    events,
    reports: [...reports.values()],
    rulePack,
    rulePackVersion: rulePack ? getString(rulePack, "rule_pack_version") : undefined,
    rulesScope: rulePack ? getString(rulePack, "rules_scope") : undefined,
    decisionGateVerdict: decisionGate
      ? getString(decisionGate, "overall_verdict")
      : getString(payload, "decision_gate_verdict"),
    decisionGateScore: decisionGate
      ? getFiniteNumber(decisionGate, "overall_score")
      : getFiniteNumber(payload, "decision_gate_score"),
  };
}

export async function storeBundle(
  envelope: IngestEnvelope,
  extracted: ExtractedBundle,
): Promise<StoredSummary> {
  const sql = await runDatabaseStep("project_upsert_failed", async () => getDatabase());
  const eventJson = JSON.stringify(extracted.events);
  const reportJson = JSON.stringify(extracted.reports);
  const rawPayloadJson = JSON.stringify(envelope.payload);

  const projectRows = await runDatabaseStep("project_upsert_failed", () => sql`
      INSERT INTO projects (project_label)
      VALUES (${envelope.projectLabel})
      ON CONFLICT (project_label)
      DO UPDATE SET updated_at = now()
      RETURNING id
    `);
  const projectId = (projectRows as IdRow[])[0]?.id;
  if (!projectId) {
    const error = new Error("PROJECT_UPSERT_RETURNED_NO_ID");
    logDatabaseStep("project_upsert_failed", error);
    throw error;
  }

  const batchRows = await runDatabaseStep("batch_insert_failed", () => sql`
      INSERT INTO upload_batches (
        project_id,
        provider,
        environment,
        source,
        payload_type,
        event_count,
        report_count,
        rule_pack_version,
        decision_gate_verdict,
        decision_gate_score,
        raw_payload
      )
      VALUES (
        ${projectId}::uuid,
        ${envelope.provider},
        ${envelope.environment ?? null},
        ${envelope.source},
        ${envelope.payloadType},
        ${Number.parseInt(String(extracted.events.length), 10)},
        ${Number.parseInt(String(extracted.reports.length), 10)},
        ${extracted.rulePackVersion ?? null},
        ${extracted.decisionGateVerdict ?? null},
        ${extracted.decisionGateScore ?? null},
        ${rawPayloadJson}::jsonb
      )
      RETURNING id
    `);
  const batchId = (batchRows as IdRow[])[0]?.id;
  if (!batchId) {
    const error = new Error("BATCH_INSERT_RETURNED_NO_ID");
    logDatabaseStep("batch_insert_failed", error);
    throw error;
  }

  await runDatabaseStep("events_insert_failed", () => sql`
      INSERT INTO events (
        batch_id,
        project_id,
        session_id,
        anon_user_id,
        event_name,
        event_timestamp,
        time_since_session_start,
        build_version,
        platform,
        mission_id,
        map_area_id,
        payload
      )
      SELECT
        ${batchId}::uuid,
        ${projectId}::uuid,
        event->>'session_id',
        event->>'anon_user_id',
        event->>'event_name',
        event->>'timestamp',
        CASE
          WHEN jsonb_typeof(event->'time_since_session_start') = 'number'
          THEN (event->>'time_since_session_start')::numeric
          ELSE NULL
        END,
        event->>'build_version',
        event->>'platform',
        event->>'mission_id',
        event->>'map_area_id',
        event
      FROM jsonb_array_elements(${eventJson}::jsonb) AS event
      WHERE jsonb_typeof(event) = 'object'
        AND NULLIF(btrim(event->>'event_name'), '') IS NOT NULL
    `);

  await runDatabaseStep("reports_insert_failed", () => sql`
      INSERT INTO reports (
        batch_id,
        project_id,
        report_type,
        report
      )
      SELECT
        ${batchId}::uuid,
        ${projectId}::uuid,
        report_entry->>'report_type',
        report_entry->'report'
      FROM jsonb_array_elements(${reportJson}::jsonb) AS report_entry
      WHERE NULLIF(btrim(report_entry->>'report_type'), '') IS NOT NULL
        AND jsonb_typeof(report_entry->'report') = 'object'
    `);

  if (extracted.rulePack) {
    const rulePackJson = JSON.stringify(extracted.rulePack);
    await runDatabaseStep("rule_pack_insert_failed", () => sql`
        INSERT INTO rule_packs (
          batch_id,
          project_id,
          rule_pack_version,
          rules_scope,
          rule_pack
        )
        VALUES (
          ${batchId}::uuid,
          ${projectId}::uuid,
          ${extracted.rulePackVersion ?? null},
          ${extracted.rulesScope ?? null},
          ${rulePackJson}::jsonb
        )
      `);
  }

  return {
    batchId,
    eventCount: extracted.events.length,
    reportCount: extracted.reports.length,
    storedEvents: extracted.events.length > 0,
    storedReports: extracted.reports.length > 0,
    storedRulePack: Boolean(extracted.rulePack),
  };
}
