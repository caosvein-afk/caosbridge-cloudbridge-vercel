# CaosBridge Cloud Bridge — Vercel + Neon

Minimal Next.js App Router backend for receiving opt-in CaosBridge Funnel Lab uploads and storing them in Neon PostgreSQL.

The Unreal plugin sends one JSON bundle to this service. The service validates the wrapper and upload token, then stores the raw payload and any recognizable events, reports, and rule-pack snapshot in one database transaction.

## Stack

- Next.js App Router with TypeScript
- Vercel-compatible route handlers
- Neon PostgreSQL through `@neondatabase/serverless`
- Plain SQL; no ORM

## Environment variables

Copy `.env.example` to `.env.local` for local development and replace both placeholders:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
CAOSBRIDGE_UPLOAD_TOKEN=replace-with-a-long-random-token
```

Never commit `.env.local`. It is ignored by Git.

## Neon setup

1. Create a Neon project and database.
2. Copy the pooled or direct Neon PostgreSQL connection string.
3. Set it as `DATABASE_URL` locally and in Vercel.
4. Initialize the schema using one of these methods:

### Neon SQL Editor

Open `sql/schema.sql`, paste it into the Neon SQL Editor, and run it once.

### Local schema script

PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
npm run db:init
Remove-Item Env:DATABASE_URL
```

The schema script executes the statements from `sql/schema.sql` as one non-interactive Neon transaction.

## Local development

With Node.js 20.9 or newer and npm:

```powershell
Copy-Item .env.example .env.local
npm install
npm run db:init
npm run dev
```

Then open:

- `http://localhost:3000/`
- `http://localhost:3000/api/caosbridge/health`

## API

### `GET /api/caosbridge/health`

Returns service identity, provider, timestamp, and whether `DATABASE_URL` exists. It never returns the connection string.

### `POST /api/caosbridge/ingest`

Requires the `X-CaosBridge-Upload-Token` header. The server compares it with `CAOSBRIDGE_UPLOAD_TOKEN` using a timing-safe comparison.

Example request with placeholders only:

```bash
curl -X POST "http://localhost:3000/api/caosbridge/ingest" \
  -H "Content-Type: application/json" \
  -H "X-CaosBridge-Upload-Token: replace-with-your-local-test-token" \
  --data '{
    "source": "CaosBridge Funnel Lab",
    "provider": "vercel_neon",
    "environment": "local_hackathon_demo",
    "project_label": "scrapline-demo",
    "payload_type": "funnel_lab_bundle",
    "payload": {
      "data_type": "firebase_payload",
      "payload_data": {
        "mock_telemetry": {
          "events": [
            {
              "session_id": "demo-session",
              "anon_user_id": "demo-user",
              "event_name": "session_start",
              "timestamp": "2026-06-20T10:00:00Z",
              "time_since_session_start": 0,
              "build_version": "0.1.0-demo",
              "platform": "Windows",
              "mission_id": "rustyard_07",
              "map_area_id": "drop_yard"
            }
          ]
        },
        "funnel_analysis": {
          "data_type": "funnel_report",
          "key_metrics": {}
        },
        "event_schema": {
          "data_type": "event_schema"
        }
      }
    }
  }'
```

For Windows PowerShell, save the JSON body to `request.json` and use:

```powershell
curl.exe -X POST "http://localhost:3000/api/caosbridge/ingest" `
  -H "Content-Type: application/json" `
  -H "X-CaosBridge-Upload-Token: replace-with-your-local-test-token" `
  --data-binary "@request.json"
```

### `GET /api/caosbridge/projects`

Returns project labels and their latest upload-batch time. This demo endpoint is public and returns no secrets or raw payloads.

### `GET /api/caosbridge/projects/[projectLabel]/latest`

Returns the latest batch metadata, event/report counts, Decision Gate summary fields when present, and compact report summaries. It does not return raw payloads.

## Configure the Unreal Cloud Bridge

In `Saved/CaosBridge/Cloud/cloud_bridge_config.local.json`, use the deployed ingest route:

```json
{
  "data_type": "cloud_bridge_config",
  "enabled": true,
  "dry_run": false,
  "provider": "vercel_neon",
  "endpoint_url": "https://YOUR-VERCEL-APP.vercel.app/api/caosbridge/ingest",
  "allowed_host_suffix": "vercel.app",
  "upload_token": "USE-THE-SAME-VALUE-AS-CAOSBRIDGE_UPLOAD_TOKEN",
  "project_label": "scrapline-demo",
  "environment": "local_hackathon_demo"
}
```

Keep the plugin disabled and in dry-run mode until the health endpoint, schema, and token are configured.

## Vercel deployment

1. Create a Git repository for this backend project.
2. Import the repository into Vercel as a Next.js project.
3. Add `DATABASE_URL` and `CAOSBRIDGE_UPLOAD_TOKEN` under Project Settings → Environment Variables.
4. Apply `sql/schema.sql` to Neon before the first upload.
5. Deploy.
6. Verify `/api/caosbridge/health` reports `database_configured: true`.
7. Configure the Unreal plugin with the canonical, non-redirecting Vercel ingest URL.
8. Run a dry run in Unreal before enabling a real upload.

## Safety boundaries

- No secrets are included in source code or client-side bundles.
- Upload tokens are not logged, returned, or stored.
- Database errors return safe messages without stack traces.
- The ingest body is limited to 5 MiB.
- All SQL values are parameterized through the Neon driver.
- Ingestion uses one atomic database transaction.
- Read endpoints do not expose raw payloads, database URLs, or tokens.
- No Firebase, Railway, service account, auth provider, or ORM is used.
