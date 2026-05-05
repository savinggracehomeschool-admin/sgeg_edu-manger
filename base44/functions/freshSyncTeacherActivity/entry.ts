import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    // Clear existing cache
    const cached = await base44.asServiceRole.entities.CanvasCache.filter({ cache_key: 'teacher_activity' });
    if (cached && cached.length > 0) {
      await base44.asServiceRole.entities.CanvasCache.delete(cached[0].id);
    }

    // Run fresh sync
    const syncRes = await base44.asServiceRole.functions.invoke('syncTeacherActivity', {});

    return Response.json(syncRes.data);
  } catch (error) {
    console.error('[freshSyncTeacherActivity] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});