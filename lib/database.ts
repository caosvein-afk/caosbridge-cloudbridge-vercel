import { neon } from "@neondatabase/serverless";

function getDatabaseUrl(): string | undefined {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return undefined;
  }

  try {
    const parsed = new URL(databaseUrl);
    return parsed.protocol === "postgres:" || parsed.protocol === "postgresql:"
      ? databaseUrl
      : undefined;
  } catch {
    return undefined;
  }
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

export function getDatabase() {
  const databaseUrl = getDatabaseUrl();
  if (!databaseUrl) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  return neon(databaseUrl);
}
