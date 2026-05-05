import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, HttpError } from '../_shared/utils.ts';

const ALLOWED_INTERVALS = [30, 60, 120, 240, 1440];

serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44, { admin: true });

  const body = await req.json();
  const { sync_time, sync_interval_minutes, enabled, monitored_staff } = body;

  // Validate interval if provided
  if (sync_interval_minutes !== undefined && !ALLOWED_INTERVALS.includes(Number(sync_interval_minutes))) {
    throw new HttpError(`sync_interval_minutes must be one of: ${ALLOWED_INTERVALS.join(', ')}`, 400);
  }

  // Keep sync_time validation for backwards compat (optional now)
  if (sync_time && !/^\d{2}:\d{2}$/.test(sync_time)) {
    throw new HttpError('Invalid time format. Use HH:MM', 400);
  }

  const existing = await base44.asServiceRole.entities.SyncSettings.list();
  const config = existing?.[0];

  const payload: Record<string, unknown> = {
    enabled: enabled !== false,
  };
  if (sync_time) payload.sync_time = sync_time;
  if (sync_interval_minutes !== undefined) payload.sync_interval_minutes = Number(sync_interval_minutes);
  if (Array.isArray(monitored_staff)) payload.monitored_staff = JSON.stringify(monitored_staff);

  if (config) {
    await base44.asServiceRole.entities.SyncSettings.update(config.id, payload);
  } else {
    await base44.asServiceRole.entities.SyncSettings.create({ sync_interval_minutes: 60, enabled: true, ...payload });
  }

  return {
    success: true,
    sync_interval_minutes: sync_interval_minutes ?? config?.sync_interval_minutes ?? 60,
    enabled: payload.enabled,
    monitored_staff: monitored_staff || [],
  };
});
