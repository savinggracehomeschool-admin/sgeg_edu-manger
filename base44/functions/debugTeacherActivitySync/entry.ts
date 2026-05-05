import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const MONITORED_STAFF = [
  { canvasId: 929,  name: "Jacira" },
  { canvasId: 924,  name: "Sisipho" },
  { canvasId: 1019, name: "Kayleigh" },
  { canvasId: 957,  name: "Caitlin" },
  { canvasId: 1010, name: "Jaydon Bruce" },
  { canvasId: 211,  name: "Dee" },
  { canvasId: 961,  name: "Carlayne" },
];

const STAFF_ID_SET = new Set(MONITORED_STAFF.map(s => String(s.canvasId)));
const STAFF_NAME_BY_ID = Object.fromEntries(MONITORED_STAFF.map(s => [String(s.canvasId), s.name]));

async function fetchAll(url, headers, maxPages = 20) {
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

    // Get cached data
    const cached = await base44.asServiceRole.entities.CanvasCache.filter({ cache_key: 'teacher_activity' });
    let rawRecords = [];
    let syncedAt = null;

    if (cached && cached.length > 0) {
      const entry = cached[0];
      syncedAt = entry.updated_at;
      const fileRes = await fetch(entry.data_json);
      if (fileRes.ok) {
        const data = await fileRes.json();
        rawRecords = Array.isArray(data) ? data : [];
      }
    }

    // Test Canvas API per staff member
    const staffTestResults = {};
    for (const staff of MONITORED_STAFF) {
      const canvasId = String(staff.canvasId);
      staffTestResults[canvasId] = { name: staff.name, tests: {} };

      // Test 1: page_views
      try {
        const res = await fetch(`https://${cleanDomain}/api/v1/users/${canvasId}/page_views?per_page=5`, { headers });
        if (res.ok) {
          const data = await res.json();
          const count = Array.isArray(data) ? data.length : 0;
          staffTestResults[canvasId].tests.page_views = { status: 'success', count };
        } else {
          staffTestResults[canvasId].tests.page_views = { status: 'error', message: `HTTP ${res.status}` };
        }
      } catch (err) {
        staffTestResults[canvasId].tests.page_views = { status: 'error', message: err.message };
      }

      // Test 2: audit events
      try {
        const res = await fetch(`https://${cleanDomain}/api/v1/audit/course/courses?user_id=${canvasId}&per_page=5`, { headers });
        if (res.ok) {
          const data = await res.json();
          const count = Array.isArray(data) ? data.length : 0;
          staffTestResults[canvasId].tests.audit = { status: 'success', count };
        } else {
          staffTestResults[canvasId].tests.audit = { status: 'error', message: `HTTP ${res.status}` };
        }
      } catch (err) {
        staffTestResults[canvasId].tests.audit = { status: 'error', message: err.message };
      }
    }

    // Count per staff ID in raw records
    const countsPerStaff = {};
    for (const staff of MONITORED_STAFF) {
      countsPerStaff[String(staff.canvasId)] = 0;
    }
    rawRecords.forEach(r => {
      const id = String(r.canvasUserId || '');
      if (id in countsPerStaff) {
        countsPerStaff[id]++;
      }
    });

    // Filter check — first 20 records
    const filterCheck = rawRecords.slice(0, 20).map(r => ({
      canvasUserId: r.canvasUserId,
      teacherName: r.teacherName,
      isMonitored: STAFF_ID_SET.has(String(r.canvasUserId)),
      matchedName: STAFF_NAME_BY_ID[String(r.canvasUserId)] || null,
    }));

    return Response.json({
      syncedAt,
      rawRecordsCount: rawRecords.length,
      countsPerStaff,
      staffTestResults,
      rawSample: rawRecords.slice(0, 5),
      filterCheck,
    });
  } catch (error) {
    console.error('[debugTeacherActivitySync] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});