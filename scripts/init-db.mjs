import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required. No database changes were made.");
  process.exit(1);
}

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const schemaPath = resolve(currentDirectory, "../sql/schema.sql");
const schemaSql = await readFile(schemaPath, "utf8");
const sql = neon(databaseUrl);
const statements = schemaSql
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);

await sql.transaction(statements.map((statement) => sql.query(statement)));
console.log("CaosBridge Cloud Bridge schema initialized successfully.");
