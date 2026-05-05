import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, sleep } from '../_shared/utils.ts';

const ROLE_MAP: Record<string, string> = {
  TeacherEnrollment: 'teacher',
  TaEnrollment: 'ta',
  DesignerEnrollment: 'designer',
};

serve(createClientFromRequest, async (_req, base44) => {
  await requireAuth(base44, { admin: true, scheduled: true });
  const { host, headers } = getCanvas();

  const courses = await base44.asServiceRole.entities.CanvasActiveCourses.list('', 5000);
  if (courses.length === 0) return { success: true, message: 'No courses to sync' };

  const existing = await base44.asServiceRole.entities.CanvasCourseTeacher.list('', 20000);
  const existingByKey = new Map<string, any>(existing.map((r: any) => [r.enrollment_key, r]));
  const seenKeys = new Set<string>();

  const canvasFetch = async (url: string) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await fetch(url, { headers });
      if (r.ok) return r;
      if ((r.status !== 403 && r.status !== 429) || attempt === 3) return r;
      await sleep(2000 * Math.pow(2, attempt));
    }
    return fetch(url, { headers });
  };

  let created = 0, updated = 0, deleted = 0, failed = 0, processed = 0;

  for (const course of courses) {
    const courseId = String(course.course_id);
    try {
      let nextUrl: string | null =
        `https://${host}/api/v1/courses/${courseId}/enrollments` +
        `?type[]=TeacherEnrollment&type[]=TaEnrollment&type[]=DesignerEnrollment` +
        `&state[]=active&state[]=invited&per_page=100`;

      const toCreate: any[] = [], toUpdate: any[] = [];

      while (nextUrl) {
        const res = await canvasFetch(nextUrl);
        if (!res.ok) { failed++; break; }
        const enrollments = await res.json();
        if (!Array.isArray(enrollments)) break;

        for (const e of enrollments) {
          const role = ROLE_MAP[e.type];
          if (!role) continue;
          const userId = String(e.user_id);
          const key = `${courseId}-${userId}-${role}`;
          seenKeys.add(key);

          const payload = {
            enrollment_key: key, course_id: courseId,
            course_name: course.course_name || '',
            sub_account_id: course.sub_account_id ? String(course.sub_account_id) : '',
            curriculum: course.curriculum || '', phase: course.phase || '',
            user_id: userId,
            user_name: e.user?.name || e.user?.sortable_name || '',
            user_email: e.user?.login_id || e.user?.email || '',
            role, canvas_enrollment_id: String(e.id || ''),
            last_synced_at: new Date().toISOString(),
          };

          const cached = existingByKey.get(key);
          if (!cached) {
            toCreate.push(payload);
          } else if (
            cached.user_name !== payload.user_name ||
            cached.user_email !== payload.user_email ||
            cached.course_name !== payload.course_name ||
            cached.sub_account_id !== payload.sub_account_id
          ) {
            toUpdate.push({ id: cached.id, payload });
          }
        }

        const link = res.headers.get('Link');
        const match = link?.match(/<([^>]+)>;\s*rel="next"/);
        nextUrl = match ? match[1] : null;
      }

      if (toCreate.length > 0) {
        await base44.asServiceRole.entities.CanvasCourseTeacher.bulkCreate(toCreate);
        created += toCreate.length;
      }
      for (const { id, payload } of toUpdate) {
        await base44.asServiceRole.entities.CanvasCourseTeacher.update(id, payload);
        updated++;
        await sleep(50);
      }
      processed++;
    } catch (err: any) {
      console.error(`Course ${courseId} teacher sync failed:`, err.message);
      failed++;
    }
  }

  for (const [key, row] of existingByKey) {
    if (!seenKeys.has(key)) {
      await base44.asServiceRole.entities.CanvasCourseTeacher.delete(row.id);
      deleted++;
      await sleep(50);
    }
  }

  return { success: true, courses_processed: processed, courses_failed: failed, created, updated, deleted, synced_at: new Date().toISOString() };
});
