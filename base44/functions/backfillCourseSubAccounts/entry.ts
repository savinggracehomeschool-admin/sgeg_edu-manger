import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Fetch each course from Canvas and update its sub_account_id in our DB.
// One-shot utility — run after discoverSubAccounts to tag existing courses.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    try {
      const user = await base44.auth.me();
      if (user && user.role !== 'admin') {
        return Response.json({ error: 'Admin access required' }, { status: 403 });
      }
    } catch { /* scheduled */ }

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}` };

    const courses = await base44.asServiceRole.entities.CanvasActiveCourses.list('', 1000);
    const missing = courses.filter(c => !c.sub_account_id);

    if (missing.length === 0) {
      return Response.json({ success: true, message: 'All courses already tagged', total: courses.length });
    }

    let updated = 0;
    let failed = 0;

    // Sequential with small delay to stay under Base44 DB rate limit
    for (const c of missing) {
      try {
        const res = await fetch(`https://${cleanDomain}/api/v1/courses/${c.course_id}`, { headers });
        if (!res.ok) { failed++; continue; }
        const data = await res.json();
        await base44.asServiceRole.entities.CanvasActiveCourses.update(c.id, {
          sub_account_id: String(data.account_id || ''),
        });
        updated++;
      } catch {
        failed++;
      }
      await new Promise(r => setTimeout(r, 150));
    }

    return Response.json({ success: true, total: courses.length, updated, failed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});