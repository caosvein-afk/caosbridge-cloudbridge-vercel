import { NextResponse } from "next/server";
import { getDatabase, isDatabaseConfigured } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ProjectRow {
  project_label: string;
  latest_batch_time: string | null;
}

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Database is not configured." },
      { status: 503 },
    );
  }

  try {
    const sql = getDatabase();
    const rows = await sql`
      SELECT
        projects.project_label,
        max(upload_batches.created_at) AS latest_batch_time
      FROM projects
      LEFT JOIN upload_batches ON upload_batches.project_id = projects.id
      GROUP BY projects.id, projects.project_label
      ORDER BY latest_batch_time DESC NULLS LAST, projects.project_label ASC
    ` as ProjectRow[];

    return NextResponse.json({ ok: true, projects: rows });
  } catch {
    console.error("CaosBridge projects query failed.");
    return NextResponse.json(
      { ok: false, error: "Database query failed." },
      { status: 500 },
    );
  }
}
