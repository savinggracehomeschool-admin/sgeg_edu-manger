import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve } from '../_shared/utils.ts';

const ALLOWED_INTERVALS = [30, 60, 120, 240, 1440];

serve(createClientFromRequest, async (_req, base44) => {
  const settings = await base44.asServiceRole.entities.SyncSettings.list();
  const config   = settings?.[0];

  if (!config || !config.enabled) {
    return { skipped: true, reason: 'Sync is disabled' };
  }

  const intervalMinutes: number = ALLOWED_INTERVALS.includes(config.sync_interval_minutes)
    ? config.sync_interval_minutes
    : 60;

  if (config.last_run_at) {
    const minutesSinceLast = (Date.now() - new Date(config.last_run_at).getTime()) / 60_000;
    if (minutesSinceLast < intervalMinutes) {
      return {
        skipped: true,
        reason: `Interval not reached (${Math.round(minutesSinceLast)}min elapsed, next run in ${Math.ceil(intervalMinutes - minutesSinceLast)}min)`,
      };
    }
  }

  const runAt = new Date().toISOString();
  await base44.asServiceRole.entities.SyncSettings.update(config.id, { last_run_at: runAt });

  // ── 1. Run submissions, activity, enrollments in parallel ─────────────────
  const [submissionsResult, activityResult, enrollmentsResult] = await Promise.allSettled([
    base44.asServiceRole.functions.invoke('syncSubmissionsWorker', {}),
    base44.asServiceRole.functions.invoke('syncTeacherActivity', {}),
    base44.asServiceRole.functions.invoke('syncTeacherEnrollments', {}),
  ]);

  // ── 2. Loop staff courses until fully synced (max 15 batches = 300 courses) ─
  let staffDone = false;
  let staffBatches = 0;
  let staffSynced = 0;
  let staffFailed = 0;
  let staffTotal  = 0;

  while (!staffDone && staffBatches < 15) {
    try {
      const res  = await base44.asServiceRole.functions.invoke('syncStaffCoursesWorker', {});
      const data = res?.data ?? res ?? {};
      staffSynced  = data.synced  ?? staffSynced;
      staffFailed  = data.failed  ?? staffFailed;
      staffTotal   = data.total   ?? staffTotal;
      staffDone    = data.done === true || (data.pending ?? 1) === 0;
      staffBatches++;
      if (!staffDone) await new Promise(r => setTimeout(r, 500));
    } catch (err) {
      console.error('[scheduledSync] staff courses error:', err.message);
      break;
    }
  }

  return {
    success: true,
    synced_at: runAt,
    interval_minutes: intervalMinutes,
    results: {
      submissions:    submissionsResult.status,
      activity:       activityResult.status,
      enrollments:    enrollmentsResult.status,
      staff_courses: {
        status:   staffDone ? 'fulfilled' : 'partial',
        synced:   staffSynced,
        failed:   staffFailed,
        total:    staffTotal,
        batches:  staffBatches,
      },
    },
  };
});
