import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth } from '../_shared/utils.ts';

async function getCache(base44: any, key: string): Promise<any | null> {
  try {
    const rows = await base44.asServiceRole.entities.CanvasCache.filter({ cache_key: key });
    if (!rows || rows.length === 0) return null;
    const fileUrl = rows[0].data_json;
    if (!fileUrl) return null;
    const res = await fetch(fileUrl);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44);

  const body = await req.json().catch(() => ({}));
  const type = body.type || 'all';

  if (type === 'students') {
    const students = await getCache(base44, 'students') || [];
    return { students, total: students.length };
  }
  if (type === 'courses') {
    const courses = await getCache(base44, 'courses') || [];
    return { courses, total: courses.length };
  }
  if (type === 'staff') {
    const staff = await getCache(base44, 'staff') || [];
    return { staff, total: staff.length };
  }
  if (type === 'student_groups') {
    const cached = await getCache(base44, 'student_groups');
    if (!cached) return { groups: [], students: [], total: 0, cached: false };
    return { ...cached, cached: true };
  }
  if (type === 'staff_courses') {
    const cached = await getCache(base44, 'staff_courses');
    if (!cached) return { staff: [], terms: [], synced_at: null };
    return cached;
  }
  if (type === 'alerts') {
    const missing = await getCache(base44, 'missing') || [];
    const ungraded = await getCache(base44, 'ungraded') || [];
    return { missing, ungraded, counts: { missing: missing.length, ungraded: ungraded.length, total: missing.length + ungraded.length } };
  }

  // type=all
  const [students, courses, staff, missing, ungraded, late] = await Promise.all([
    getCache(base44, 'students'), getCache(base44, 'courses'), getCache(base44, 'staff'),
    getCache(base44, 'missing'), getCache(base44, 'ungraded'), getCache(base44, 'late'),
  ]);
  const s = students || [], c = courses || [], st = staff || [], m = missing || [], u = ungraded || [], l = late || [];
  return { students: s, courses: c, staff: st, missing: m, ungraded: u, late: l, counts: { students: s.length, courses: c.length, staff: st.length, missing: m.length, ungraded: u.length, late: l.length } };
});
