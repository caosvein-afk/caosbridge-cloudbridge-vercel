import { NextResponse } from "next/server";
import {
  extractBundle,
  secureTokenMatches,
  storeBundle,
  validateIngestEnvelope,
} from "@/lib/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 5 * 1024 * 1024;

function publicError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function POST(request: Request) {
  const serverToken = process.env.CAOSBRIDGE_UPLOAD_TOKEN;
  if (!serverToken) {
    return publicError("Server upload token is not configured.", 500);
  }

  const requestToken = request.headers.get("x-caosbridge-upload-token");
  if (!secureTokenMatches(serverToken, requestToken)) {
    return publicError("Unauthorized.", 401);
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    return publicError("Content-Type must be application/json.", 400);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return publicError("Request body could not be read.", 400);
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return publicError("Request body is too large.", 400);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody) as unknown;
  } catch {
    return publicError("Request body contains invalid JSON.", 400);
  }

  const validation = validateIngestEnvelope(body);
  if (!validation.ok) {
    return publicError(validation.error, 400);
  }

  const extracted = extractBundle(validation.envelope.payload);
  try {
    const stored = await storeBundle(validation.envelope, extracted);
    return NextResponse.json({
      ok: true,
      status: "stored",
      project_label: validation.envelope.projectLabel,
      batch_id: stored.batchId,
      event_count: stored.eventCount,
      report_count: stored.reportCount,
      stored: {
        batch: true,
        events: stored.storedEvents,
        reports: stored.storedReports,
        rule_pack: stored.storedRulePack,
      },
    });
  } catch {
    if (process.env.NODE_ENV !== "production") {
      console.error("CaosBridge ingest database operation failed.");
    }
    return publicError("Database operation failed.", 500);
  }
}
