import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "CaosBridge Cloud Bridge",
    provider: "vercel_neon",
    database_configured: isDatabaseConfigured(),
    timestamp: new Date().toISOString(),
  });
}
