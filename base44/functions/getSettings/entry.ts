import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth } from '../_shared/utils.ts';

serve(createClientFromRequest, async (_req, base44) => {
  await requireAuth(base44, { admin: true });

  const settings = await base44.asServiceRole.entities.SyncSettings.list();
  const config = settings?.[0] || {};

  let monitored_staff: any[] = [];
  try {
    monitored_staff = config.monitored_staff ? JSON.parse(config.monitored_staff) : [];
  } catch {}

  return {
    sync_time: config.sync_time || '06:00',
    sync_interval_minutes: config.sync_interval_minutes ?? 60,
    last_run_at: config.last_run_at || null,
    enabled: config.enabled !== false,
    monitored_staff,
  };
});
