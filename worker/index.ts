import "dotenv/config";
import os from "node:os";
import { pool } from "@/src/lib/db/pool";
import {
  enqueueDueDiscoveryJobs,
  processQueuedJobsBatch,
} from "@/src/lib/jobs/processor";
import { recordWorkerHeartbeat } from "@/src/lib/jobs/queue";
import { ensureBackgroundWorkerSchema } from "@/src/lib/jobs/schema";

const WORKER_ID =
  process.env.WORKER_ID?.trim() ||
  `daemon-${os.hostname()}-${process.pid}`.slice(0, 64);
const POLL_INTERVAL_MS = Math.max(
  5_000,
  Number(process.env.WORKER_POLL_INTERVAL_MS || 15_000)
);
const SCHEDULE_CHECK_EVERY_MS = Math.max(
  60_000,
  Number(process.env.WORKER_SCHEDULE_INTERVAL_MS || 60_000)
);

let shuttingDown = false;

function handleSignal(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[BuildLead Worker ${WORKER_ID}] Received ${signal}; draining current job before exit...`);
}

process.on("SIGTERM", () => handleSignal("SIGTERM"));
process.on("SIGINT", () => handleSignal("SIGINT"));

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required to run the BuildLead AI persistent worker.");
    process.exit(1);
  }

  await ensureBackgroundWorkerSchema();
  const host = os.hostname() || "worker-host";
  console.log(`[BuildLead Worker ${WORKER_ID}] Started on ${host} (poll ${POLL_INTERVAL_MS}ms)`);

  let lastScheduleCheck = 0;

  while (!shuttingDown) {
    try {
      const now = Date.now();
      if (now - lastScheduleCheck >= SCHEDULE_CHECK_EVERY_MS) {
        lastScheduleCheck = now;
        const sched = await enqueueDueDiscoveryJobs();
        if (sched.enqueued > 0) {
          console.log(
            `[BuildLead Worker ${WORKER_ID}] Enqueued ${sched.enqueued} due discovery job(s).`
          );
        }
      }

      const batch = await processQueuedJobsBatch({
        workerId: WORKER_ID,
        mode: "DAEMON",
        maxJobs: 5,
        timeBudgetMs: 120_000,
        shouldStop: () => shuttingDown,
      });

      if (batch.processed > 0) {
        console.log(
          `[BuildLead Worker ${WORKER_ID}] Processed ${batch.processed} job(s) (${batch.succeeded} ok, ${batch.retrying} retrying, ${batch.failed} failed).`
        );
      } else {
        await recordWorkerHeartbeat({
          workerId: WORKER_ID,
          host,
          mode: "DAEMON",
          status: "IDLE",
          currentJobId: null,
        });
      }
    } catch (err) {
      console.error(`[BuildLead Worker ${WORKER_ID}] Loop error:`, err);
      try {
        await recordWorkerHeartbeat({
          workerId: WORKER_ID,
          host,
          mode: "DAEMON",
          status: "IDLE",
          currentJobId: null,
          lastError: err instanceof Error ? err.message : "Worker loop error",
        });
      } catch {
        // DB may be transiently unavailable; retry next poll
      }
    }

    if (!shuttingDown) {
      await sleep(POLL_INTERVAL_MS);
    }
  }

  try {
    await recordWorkerHeartbeat({
      workerId: WORKER_ID,
      host,
      mode: "DAEMON",
      status: "STOPPING",
      currentJobId: null,
    });
  } catch {
    // Best-effort final heartbeat
  }

  await pool.end();
  console.log(`[BuildLead Worker ${WORKER_ID}] Shutdown complete.`);
}

void main();
