import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, fetchAll, saveCache } from '../_shared/utils.ts';

const FALLBACK_STAFF = [
  { canvasId: 929,  name: 'Jacira' },
  { canvasId: 924,  name: 'Sisipho' },
  { canvasId: 1019, name: 'Kayleigh' },
  { canvasId: 957,  name: 'Caitlin' },
  { canvasId: 1010, name: 'Jaydon Bruce' },
  { canvasId: 211,  name: 'Dee' },
  { canvasId: 961,  name: 'Carlayne' },
];

serve(createClientFromRequest, async (_req, base44) => {
  await requireAuth(base44, { admin: true, scheduled: true });
  const { host, headers } = getCanvas();

  // Load monitored staff from settings, fall back to hardcoded list
  let MONITORED_STAFF = FALLBACK_STAFF;
  try {
    const settings = await base44.asServiceRole.entities.SyncSettings.list();
    const config = settings?.[0];
    if (config?.monitored_staff) {
      const parsed = JSON.parse(config.monitored_staff);
      if (Array.isArray(parsed) && parsed.length > 0) {
        MONITORED_STAFF = parsed.map((s: any) => ({ canvasId: Number(s.canvasId), name: s.name }));
      }
    }
  } catch {}

  const STAFF_ID_SET = new Set(MONITORED_STAFF.map(s => String(s.canvasId)));
  const STAFF_NAME_BY_ID = Object.fromEntries(MONITORED_STAFF.map(s => [String(s.canvasId), s.name]));

  function resolveStaff(userId: any) {
    if (!userId) return null;
    const id = String(userId);
    if (!STAFF_ID_SET.has(id)) return null;
    return { canvasUserId: id, teacherName: STAFF_NAME_BY_ID[id] };
  }

  // ── 1. Courses ──────────────────────────────────────────────────────────────
  const subAccRaw = await fetchAll(
    `https://${host}/api/v1/accounts/1/sub_accounts?recursive=true&per_page=100`,
    headers, 20,
  );
  const accountIds = [1, ...subAccRaw.map((a: any) => a.id)];

  const allCourses: any[] = [];
  for (const accountId of accountIds) {
    const cs = await fetchAll(
      `https://${host}/api/v1/accounts/${accountId}/courses?per_page=100&include[]=teachers&state[]=available&state[]=completed`,
      headers, 20,
    );
    allCourses.push(...cs);
  }
  const seenCourses = new Set<number>();
  const courses = allCourses.filter((c: any) => {
    if (seenCourses.has(c.id)) return false;
    seenCourses.add(c.id);
    return true;
  });

  // ── 2. Fetch activity per course ────────────────────────────────────────────
  const activities: any[] = [];

  await Promise.all(courses.map(async (course: any) => {
    const courseId = course.id;
    const courseName = course.name || `Course ${courseId}`;

    // Pages
    try {
      const pages = await fetchAll(`https://${host}/api/v1/courses/${courseId}/pages?per_page=50&sort=updated_at&order=desc`, headers, 5);
      for (const p of pages) {
        const ts = p.updated_at || p.created_at;
        if (!ts) continue;
        const staff = resolveStaff(p.last_edited_by?.id);
        if (!staff) continue;
        const isNew = p.created_at && Math.abs(new Date(p.created_at).getTime() - new Date(ts).getTime()) < 60000;
        activities.push({ id: `page-${courseId}-${p.page_id || p.url}`, type: 'page', action: isNew ? 'Created page' : 'Edited page', title: p.title || 'Untitled Page', courseName, courseId: String(courseId), ...staff, timestamp: ts });
      }
    } catch {}

    // Assignments
    try {
      const assignments = await fetchAll(`https://${host}/api/v1/courses/${courseId}/assignments?per_page=50&order_by=updated_at`, headers, 5);
      const primaryStaff = resolveStaff(course.teachers?.[0]?.id);
      for (const a of assignments) {
        const ts = a.updated_at || a.created_at;
        if (!ts || !primaryStaff) continue;
        const isNew = a.created_at && Math.abs(new Date(a.created_at).getTime() - new Date(ts).getTime()) < 60000;
        activities.push({ id: `assignment-${courseId}-${a.id}`, type: 'assignment', action: isNew ? 'Created assignment' : 'Updated assignment', title: a.name || 'Untitled Assignment', courseName, courseId: String(courseId), ...primaryStaff, timestamp: ts });
      }
    } catch {}

    // Files
    try {
      const files = await fetchAll(`https://${host}/api/v1/courses/${courseId}/files?sort=updated_at&order=desc&per_page=50`, headers, 5);
      const primaryStaff = resolveStaff(course.teachers?.[0]?.id);
      for (const f of files) {
        const ts = f.updated_at || f.created_at;
        if (!ts || !primaryStaff) continue;
        activities.push({ id: `file-${courseId}-${f.id}`, type: 'file', action: 'Uploaded file', title: f.display_name || f.filename || 'Untitled File', courseName, courseId: String(courseId), ...primaryStaff, timestamp: ts });
      }
    } catch {}

    // Quizzes
    try {
      const quizzes = await fetchAll(`https://${host}/api/v1/courses/${courseId}/quizzes?per_page=50`, headers, 5);
      for (const q of quizzes) {
        const ts = q.updated_at || q.created_at;
        if (!ts) continue;
        const staff = resolveStaff(q.last_edited_by?.id || q.user_id);
        if (!staff) continue;
        const isNew = q.created_at && Math.abs(new Date(q.created_at).getTime() - new Date(ts).getTime()) < 60000;
        activities.push({ id: `quiz-${courseId}-${q.id}`, type: 'quiz', action: isNew ? 'Created quiz' : 'Edited quiz', title: q.title || 'Untitled Quiz', courseName, courseId: String(courseId), ...staff, timestamp: ts });
      }
    } catch {}

    // Modules + items
    try {
      const modules = await fetchAll(`https://${host}/api/v1/courses/${courseId}/modules?include[]=items&include[]=content_details&per_page=50`, headers, 5);
      const primaryStaff = resolveStaff(course.teachers?.[0]?.id);
      for (const mod of modules) {
        if (!primaryStaff) continue;
        const modTs = mod.updated_at || mod.created_at;
        if (modTs) {
          const isNew = mod.created_at && Math.abs(new Date(mod.created_at).getTime() - new Date(modTs).getTime()) < 60000;
          activities.push({ id: `module-${courseId}-${mod.id}`, type: 'module', action: isNew ? 'Created module' : 'Updated module', title: mod.name || 'Untitled Module', courseName, courseId: String(courseId), ...primaryStaff, timestamp: modTs });
        }
        for (const item of (mod.items || [])) {
          const ts = item.updated_at || item.created_at || modTs;
          if (!ts) continue;
          let itemType = 'module_item', action = 'Added item to module';
          if (item.type === 'ExternalTool') { itemType = 'video'; action = 'Attached video/tool to module'; }
          else if (item.type === 'ExternalUrl') { itemType = 'external_url'; action = 'Added external URL to module'; }
          else if (item.type === 'File') { itemType = 'file'; action = 'Added file to module'; }
          else if (item.type === 'Quiz') { itemType = 'quiz'; action = 'Added quiz to module'; }
          else if (item.type === 'Assignment') { itemType = 'assignment'; action = 'Added assignment to module'; }
          else if (item.type === 'Page') { itemType = 'page'; action = 'Added page to module'; }
          else if (item.type === 'Discussion') { itemType = 'discussion'; action = 'Added discussion to module'; }
          activities.push({ id: `moditem-${courseId}-${mod.id}-${item.id}`, type: itemType, action, title: item.title || 'Untitled Item', moduleName: mod.name, courseName, courseId: String(courseId), ...primaryStaff, timestamp: ts });
        }
      }
    } catch {}
  }));

  // Deduplicate and sort
  const seen = new Set<string>();
  const unique = activities.filter((a: any) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
  unique.sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  await saveCache(base44, 'teacher_activity', unique);

  return { success: true, total: unique.length, syncedAt: new Date().toISOString() };
});
