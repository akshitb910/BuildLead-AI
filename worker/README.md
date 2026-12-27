# BuildLead AI — Persistent Background Worker

This worker continuously consumes durable jobs from PostgreSQL (`backgroundJob`), enforces per-tenant fairness via `FOR UPDATE SKIP LOCKED`, records live `workerHeartbeat` rows, and handles graceful `SIGTERM` shutdown.

## Why a Separate Persistent Worker?
Standard Vercel Hobby/Pro serverless functions have a 60-second execution limit and do not include persistent Vercel Daemons. BuildLead AI supports **two production execution modes** sharing the exact same PostgreSQL job queue:

1. **Serverless Scheduled Tick (Active out of the box with `CRON_SECRET`)**:
   - GitHub Actions (`.github/workflows/autopilot-cron.yml`, every 30 minutes) + Vercel Cron (`vercel.json`) call `POST https://buildlead.akshitb.com/api/worker/tick` with `Authorization: Bearer $CRON_SECRET`.
2. **Always-On Persistent Daemon (Recommended for 15-minute cadence / high volume)**:
   - Deploy `worker/Dockerfile` on Railway, Render, Fly.io, or any Node.js host with the same environment variables (`DATABASE_URL`, `GEMINI_API_KEY`, `FIRECRAWL_API_KEY`, `RESEND_API_KEY`).

## Run Locally or on Any Host

```bash
npm install
npm run worker
```

Optional environment variables:
- `WORKER_ID` — unique worker identifier shown in Dashboard heartbeats
- `WORKER_POLL_INTERVAL_MS` — queue poll interval in ms (default `15000`)
- `WORKER_SCHEDULE_INTERVAL_MS` — due-schedule check interval in ms (default `60000`)
