import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Canvas pagination helper — same pattern as syncCanvasToCSV
async function fetchAll(url, headers, maxPages = 5) {
  let results = [];
  let nextUrl = url;
  let page = 0;
  while (nextUrl && page < maxPages) {
    const res = await fetch(nextUrl, { headers });
    if (!res.ok) break;
    const data = await res.json();
    if (!Array.isArray(data)) break;
    results = results.concat(data);
    const link = res.headers.get('Link');
    const match = link && link.match(/<([^>]+)>;\s*rel="next"/);
    nextUrl = match ? match[1] : null;
    page++;
  }
  return results;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) {
      return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });
    }

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    const body = await req.json().catch(() => ({}));
    const { startTime, endTime } = body;

    if (!startTime || !endTime) {
      return Response.json({ error: 'startTime and endTime are required' }, { status: 400 });
    }

    // ── 1. Fetch all courses (same as getCanvasCourses) ──────────────────────
    const subAccRes = await fetch(`https://${cleanDomain}/api/v1/accounts/1/sub_accounts?recursive=true&per_page=100`, { headers });
    const subAccounts = subAccRes.ok ? await subAccRes.json() : [];
    const accountIds = [1, ...subAccounts.map(a => a.id)];

    let allCourses = [];
    for (const accountId of accountIds) {
      const cs = await fetchAll(
        `https://${cleanDomain}/api/v1/accounts/${accountId}/courses?per_page=50&include[]=teachers&state[]=available&state[]=completed`,
        headers, 10
      );
      allCourses = allCourses.concat(cs);
    }
    const seenCourses = new Set();
    const courses = allCourses.filter(c => {
      if (seenCourses.has(c.id)) return false;
      seenCourses.add(c.id);
      return true;
    });

    // ── 2. Fetch teachers ─────────────────────────────────────────────────────
    const rawTeachers = await fetchAll(
      `https://${cleanDomain}/api/v1/accounts/1/users?enrollment_type=teacher&per_page=100`,
      headers, 10
    );
    const teacherMap = {};
    rawTeachers.forEach(t => { teacherMap[String(t.id)] = t.name || t.sortable_name || `User ${t.id}`; });

    // ── 3. For each course fetch pages, assignments, modules ─────────────────
    const activities = [];

    await Promise.all(courses.map(async (course) => {
      const courseId = course.id;
      const courseName = course.name || `Course ${courseId}`;

      // Pages
      try {
        const pages = await fetchAll(
          `https://${cleanDomain}/api/v1/courses/${courseId}/pages?per_page=50&sort=updated_at&order=desc`,
          headers, 3
        );
        for (const p of pages) {
          const updatedAt = p.updated_at || p.created_at;
          if (!updatedAt) continue;
          const ts = new Date(updatedAt);
          if (ts < new Date(startTime) || ts > new Date(endTime)) continue;
          const isNew = p.created_at && Math.abs(new Date(p.created_at) - ts) < 60000;
          activities.push({
            id: `page-${courseId}-${p.page_id || p.url}`,
            type: 'page',
            action: isNew ? 'Created page' : 'Edited page',
            title: p.title || 'Untitled Page',
            courseName,
            courseId: String(courseId),
            userId: String(p.last_edited_by?.id || p.editing_roles || ''),
            teacherName: p.last_edited_by?.display_name || teacherMap[String(p.last_edited_by?.id)] || 'Unknown Teacher',
            timestamp: updatedAt,
          });
        }
      } catch {}

      // Assignments
      try {
        const assignments = await fetchAll(
          `https://${cleanDomain}/api/v1/courses/${courseId}/assignments?per_page=50&order_by=updated_at`,
          headers, 3
        );
        for (const a of assignments) {
          const updatedAt = a.updated_at || a.created_at;
          if (!updatedAt) continue;
          const ts = new Date(updatedAt);
          if (ts < new Date(startTime) || ts > new Date(endTime)) continue;
          const isNew = a.created_at && Math.abs(new Date(a.created_at) - ts) < 60000;
          activities.push({
            id: `assignment-${courseId}-${a.id}`,
            type: 'assignment',
            action: isNew ? 'Created assignment' : 'Updated assignment',
            title: a.name || 'Untitled Assignment',
            courseName,
            courseId: String(courseId),
            userId: String(a.user_id || ''),
            teacherName: teacherMap[String(a.user_id)] || course.teachers?.[0]?.display_name || 'Unknown Teacher',
            timestamp: updatedAt,
          });
        }
      } catch {}

      // Modules + items
      try {
        const modules = await fetchAll(
          `https://${cleanDomain}/api/v1/courses/${courseId}/modules?per_page=50`,
          headers, 3
        );
        for (const mod of modules) {
          const updatedAt = mod.updated_at || mod.created_at;
          if (updatedAt) {
            const ts = new Date(updatedAt);
            if (ts >= new Date(startTime) && ts <= new Date(endTime)) {
              const isNew = mod.created_at && Math.abs(new Date(mod.created_at) - ts) < 60000;
              activities.push({
                id: `module-${courseId}-${mod.id}`,
                type: 'module',
                action: isNew ? 'Created module' : 'Updated module',
                title: mod.name || 'Untitled Module',
                courseName,
                courseId: String(courseId),
                userId: '',
                teacherName: course.teachers?.[0]?.display_name || 'Unknown Teacher',
                timestamp: updatedAt,
              });
            }
          }

          // Module items
          const items = await fetchAll(
            `https://${cleanDomain}/api/v1/courses/${courseId}/modules/${mod.id}/items?per_page=50`,
            headers, 2
          );
          for (const item of items) {
            const itemUpdated = item.updated_at || item.created_at;
            if (!itemUpdated) continue;
            const ts = new Date(itemUpdated);
            if (ts < new Date(startTime) || ts > new Date(endTime)) continue;

            let itemType = 'module_item';
            let action = 'Added item to module';
            if (item.type === 'ExternalUrl') { itemType = 'external_url'; action = 'Added external URL to module'; }
            else if (item.type === 'File') { itemType = 'file'; action = 'Added file to module'; }
            else if (item.type === 'ExternalTool') { itemType = 'video'; action = 'Added external tool/video to module'; }
            else if (item.type === 'Assignment') { itemType = 'assignment'; action = 'Added assignment to module'; }
            else if (item.type === 'Page') { itemType = 'page'; action = 'Added page to module'; }

            activities.push({
              id: `moditem-${courseId}-${mod.id}-${item.id}`,
              type: itemType,
              action,
              title: item.title || 'Untitled Item',
              moduleName: mod.name,
              courseName,
              courseId: String(courseId),
              userId: '',
              teacherName: course.teachers?.[0]?.display_name || 'Unknown Teacher',
              timestamp: itemUpdated,
            });
          }
        }
      } catch {}
    }));

    // Sort newest first
    activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return Response.json({ activities, total: activities.length });
  } catch (error) {
    console.error('[getTeacherActivity] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});