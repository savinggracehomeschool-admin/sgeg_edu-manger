import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, fetchAll, sleep } from '../_shared/utils.ts';

serve(createClientFromRequest, async (_req, base44) => {
  await requireAuth(base44, { admin: true, scheduled: true });
  const { baseUrl, headers } = getCanvas();

  const allCourses: any[] = await fetchAll(
    `${baseUrl}/accounts/self/courses?state[]=available&state[]=completed&per_page=100`,
    headers, 200,
  );

  console.log(`Discovered ${allCourses.length} active courses`);

  if (allCourses.length === 0) {
    return { success: true, message: 'No courses found, check API access' };
  }

  const existing = await base44.asServiceRole.entities.CanvasActiveCourses.list();
  const existingMap = new Map<string, any>(existing.map((c: any) => [String(c.course_id), c]));

  const now = new Date().toISOString();
  let created = 0, updated = 0;

  for (const course of allCourses) {
    const courseId = String(course.id);
    const payload = {
      course_id: courseId,
      course_name: course.name,
      term_id: String(course.enrollment_term_id || ''),
      sub_account_id: String(course.account_id || ''),
      last_synced_at: existingMap.has(courseId) ? existingMap.get(courseId).last_synced_at : null,
    };

    try {
      if (existingMap.has(courseId)) {
        await base44.asServiceRole.entities.CanvasActiveCourses.update(existingMap.get(courseId).id, payload);
        updated++;
      } else {
        await base44.asServiceRole.entities.CanvasActiveCourses.create(payload);
        created++;
      }
    } catch (err: any) {
      console.warn(`Failed to upsert course ${courseId}:`, err.message);
    }
    await sleep(20);
  }

  return { success: true, courses_discovered: allCourses.length, courses_created: created, courses_updated: updated, synced_at: now };
});
