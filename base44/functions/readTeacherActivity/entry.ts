import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const body = await req.json();
    const { startTime, endTime } = body;

    // Read from CanvasCache — same pattern as getCanvasCache
    const cached = await base44.asServiceRole.entities.CanvasCache.filter({ cache_key: 'teacher_activity' });
    if (!cached || cached.length === 0) {
      return Response.json({ activities: [], total: 0, synced_at: null });
    }

    const entry = cached[0];
    const fileRes = await fetch(entry.data_json);
    if (!fileRes.ok) {
      return Response.json({ activities: [], total: 0, synced_at: entry.updated_at });
    }

    let all = await fileRes.json();
    if (!Array.isArray(all)) all = [];

    // Filter by date range if provided
    if (startTime && endTime) {
      const start = new Date(startTime);
      const end = new Date(endTime);
      all = all.filter(a => {
        const ts = new Date(a.timestamp);
        return ts >= start && ts <= end;
      });
    }

    return Response.json({ activities: all, total: all.length, synced_at: entry.updated_at });
  } catch (error) {
    console.error('[readTeacherActivity] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});