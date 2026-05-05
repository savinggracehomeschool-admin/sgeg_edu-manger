import 'dotenv/config';
import {
  discoverSubAccountsWorker,
  syncActiveCoursesWorker,
  syncTeacherEnrollmentsWorker,
  syncSubmissionsWorker,
} from '../routes/functions/workers.js';
import { syncStaffCoursesWorker } from '../routes/functions/syncStaffCourses.js';

// Validate required env vars before starting
function checkEnv() {
  const missing = ['DATABASE_URL', 'CANVAS_DOMAIN', 'CANVAS_API_TOKEN'].filter(k => !process.env[k]);
  if (missing.length) {
    console.error('[sync] FATAL: Missing env vars:', missing.join(', '));
    console.error('[sync] Set these in Render → canvas-sync → Environment');
    process.exit(1);
  }
  console.log('[sync] Env OK. Domain:', process.env.CANVAS_DOMAIN);
}

async function step(label, fn) {
  const t = Date.now();
  process.stdout.write(`[sync] ${label}... `);
  try {
    const result = await fn();
    console.log(`done (${((Date.now() - t) / 1000).toFixed(1)}s)`, JSON.stringify(result));
    return result;
  } catch (err) {
    console.error(`FAILED (${((Date.now() - t) / 1000).toFixed(1)}s):`, err.message);
    return null;
  }
}

// Wrap Express-style handler (req, res) as a plain async function
function callWorker(worker) {
  return new Promise((resolve, reject) => {
    worker(
      { body: {} },
      {
        json: resolve,
        status: (code) => ({
          json: (data) => code >= 400
            ? reject(new Error(data.error || `HTTP ${code}`))
            : resolve(data),
        }),
      }
    );
  });
}

async function main() {
  checkEnv();
  console.log('[sync] Starting full Canvas sync pipeline at', new Date().toISOString());

  await step('1/5 discoverSubAccounts', discoverSubAccountsWorker);
  await step('2/5 syncActiveCourses', syncActiveCoursesWorker);
  await step('3/5 syncStaffCourses', () => callWorker(syncStaffCoursesWorker));
  await step('4/5 syncTeacherEnrollments', syncTeacherEnrollmentsWorker);
  await step('5/5 syncSubmissions', syncSubmissionsWorker);

  console.log('[sync] Pipeline complete at', new Date().toISOString());
  process.exit(0);
}

main().catch(err => {
  console.error('[sync] fatal:', err.message);
  process.exit(1);
});
