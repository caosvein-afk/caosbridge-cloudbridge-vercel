export const dynamic = "force-dynamic";

export default function Home() {
  const databaseConfigured = Boolean(process.env.DATABASE_URL?.trim());

  return (
    <main>
      <p className="eyebrow">CAOSBRIDGE FUNNEL LAB</p>
      <h1>CaosBridge Cloud Bridge</h1>
      <p>
        Minimal Vercel API bridge for storing opt-in Unreal Editor uploads in Neon PostgreSQL.
      </p>
      <p>
        Health: <strong>{databaseConfigured ? "API ready / database configured" : "API ready / database not configured"}</strong>
      </p>

      <section>
        <h2>Service endpoints</h2>
        <ul>
          <li><code>GET /api/caosbridge/health</code></li>
          <li><code>POST /api/caosbridge/ingest</code></li>
          <li><code>GET /api/caosbridge/projects</code></li>
          <li><code>GET /api/caosbridge/projects/&lt;projectLabel&gt;/latest</code></li>
        </ul>
      </section>

      <section>
        <h2>Upload contract</h2>
        <p>
          POST a CaosBridge <code>funnel_lab_bundle</code> and provide the upload token through
          <code> X-CaosBridge-Upload-Token</code>. Secrets are read only from server-side environment variables.
        </p>
      </section>

      <p className="footnote">
        Start with <a href="/api/caosbridge/health">the health endpoint</a>, then query the latest
        project snapshot after a successful ingest.
      </p>
    </main>
  );
}
