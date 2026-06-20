import { NextResponse } from "next/server";
import { getDatabase, isDatabaseConfigured } from "@/lib/database";
import { getObject, isJsonObject, type JsonObject } from "@/lib/json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface LatestBatchRow {
  id: string;
  project_label: string;
  provider: string;
  environment: string | null;
  source: string | null;
  payload_type: string | null;
  event_count: number;
  report_count: number;
  decision_gate_verdict: string | null;
  decision_gate_score: string | number | null;
  created_at: string;
}

interface ReportRow {
  report_type: string;
  report: unknown;
}

function summarizeReport(row: ReportRow) {
  const report = isJsonObject(row.report) ? row.report : {};
  const keyMetrics = getObject(report, "key_metrics");
  const recommendedActions = Array.isArray(report.recommended_actions)
    ? report.recommended_actions.length
    : undefined;

  return {
    report_type: row.report_type,
    data_type: typeof report.data_type === "string" ? report.data_type : undefined,
    generated_at: typeof report.generated_at === "string" ? report.generated_at : undefined,
    key_metric_count: keyMetrics ? Object.keys(keyMetrics).length : undefined,
    recommended_action_count: recommendedActions,
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ projectLabel: string }> },
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Database is not configured." },
      { status: 503 },
    );
  }

  const { projectLabel } = await context.params;
  if (!projectLabel || projectLabel.length > 128) {
    return NextResponse.json(
      { ok: false, error: "Invalid project label." },
      { status: 400 },
    );
  }

  try {
    const sql = getDatabase();
    const batches = await sql`
      SELECT
        upload_batches.id,
        projects.project_label,
        upload_batches.provider,
        upload_batches.environment,
        upload_batches.source,
        upload_batches.payload_type,
        upload_batches.event_count,
        upload_batches.report_count,
        upload_batches.decision_gate_verdict,
        upload_batches.decision_gate_score,
        upload_batches.created_at
      FROM upload_batches
      INNER JOIN projects ON projects.id = upload_batches.project_id
      WHERE projects.project_label = ${projectLabel}
      ORDER BY upload_batches.created_at DESC
      LIMIT 1
    ` as LatestBatchRow[];

    const latest = batches[0];
    if (!latest) {
      return NextResponse.json(
        { ok: false, error: "Project or upload batch was not found." },
        { status: 404 },
      );
    }

    const reportRows = await sql`
      SELECT report_type, report
      FROM reports
      WHERE batch_id = ${latest.id}::uuid
      ORDER BY created_at ASC
      LIMIT 10
    ` as ReportRow[];

    const score = latest.decision_gate_score === null
      ? null
      : Number(latest.decision_gate_score);

    return NextResponse.json({
      ok: true,
      project_label: latest.project_label,
      latest_batch: {
        id: latest.id,
        provider: latest.provider,
        environment: latest.environment,
        source: latest.source,
        payload_type: latest.payload_type,
        created_at: latest.created_at,
      },
      event_count: latest.event_count,
      report_count: latest.report_count,
      decision_gate_verdict: latest.decision_gate_verdict,
      decision_gate_score: Number.isFinite(score) ? score : null,
      top_reports: reportRows.map(summarizeReport),
    });
  } catch {
    console.error("CaosBridge latest project query failed.");
    return NextResponse.json(
      { ok: false, error: "Database query failed." },
      { status: 500 },
    );
  }
}
