import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, withRetry, curriculumPhase, sleep } from '../_shared/utils.ts';

serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44, { admin: true, scheduled: true });
  const { host, headers } = getCanvas();

  let body: any = {};
  try { body = await req.json(); } catch { /* no body */ }
  const priorityCourseId = body.priority_course_id ?? null;

  const now = new Date();
  const courses = await withRetry(() => base44.asServiceRole.entities.CanvasActiveCourses.list());
  if (courses.length === 0) return { success: true, message: 'No courses to sync' };

  let coursesToSync: any[];
  if (priorityCourseId) {
    coursesToSync = courses.filter((c: any) => String(c.course_id) === String(priorityCourseId));
  } else {
    const sorted = [...courses].sort((a: any, b: any) => {
      const aTime = a.last_synced_at ? new Date(a.last_synced_at).getTime() : 0;
      const bTime = b.last_synced_at ? new Date(b.last_synced_at).getTime() : 0;
      return aTime - bTime;
    });
    coursesToSync = sorted.slice(0, 15);
  }

  if (coursesToSync.length === 0) return { success: true, message: 'Nothing to sync' };

  const cachedForCourses: any[] = [];
  for (const c of coursesToSync) {
    const existing = await withRetry(() => base44.asServiceRole.entities.CanvasSubmissionsCache.filter({ course_id: String(c.course_id) }));
    cachedForCourses.push(...existing);
    await sleep(100);
  }
  const cacheMap = new Map<string, any>(cachedForCourses.map((c: any) => [c.submission_id, c]));
  const courseIdsSyncing = new Set(coursesToSync.map((c: any) => String(c.course_id)));

  let processed = 0, updated = 0, created = 0, deleted = 0, failed = 0;
  const processed_ids = new Set<string>();

  const canvasFetch = async (url: string) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await fetch(url, { headers });
      if (r.ok) return r;
      if ((r.status !== 403 && r.status !== 429) || attempt === 3) return r;
      await sleep(2000 * Math.pow(2, attempt));
    }
    return fetch(url, { headers });
  };

  const syncOneCourse = async (course: any) => {
    const courseId = String(course.course_id);
    const { curriculum, phase } = curriculumPhase(course.course_name || '');

    await withRetry(() => base44.asServiceRole.entities.CanvasActiveCourses.update(course.id, { sync_status: 'syncing' }));

    let courseSubmissionCount = 0, courseError: string | null = null;
    let localCreated = 0, localUpdated = 0;

    try {
      let baseUrl = `https://${host}/api/v1/courses/${courseId}/students/submissions?student_ids[]=all&include[]=assignment&include[]=user&per_page=100`;
      if (course.last_synced_at) {
        const since = encodeURIComponent(new Date(course.last_synced_at).toISOString());
        baseUrl += `&submitted_since=${since}&graded_since=${since}`;
      }
      let nextUrl: string | null = baseUrl;
      let pageCount = 0;

      while (nextUrl && pageCount < 50) {
        const res = await canvasFetch(nextUrl);
        if (!res.ok) { courseError = `Canvas API ${res.status}`; break; }
        const subs = await res.json();
        if (!Array.isArray(subs) || subs.length === 0) break;

        const toUpdate: any[] = [], toCreate: any[] = [];

        for (const sub of subs) {
          const a = sub.assignment || {};
          const dueAt = a.due_at ? new Date(a.due_at) : null;
          const submittedAt = sub.submitted_at ? new Date(sub.submitted_at) : null;
          const canvasUpdatedAt = new Date(sub.updated_at || sub.created_at || now);
          const name = sub.user?.name || sub.user?.sortable_name || '';
          if (!name || !a.id) continue;

          const submissionId = `${courseId}-${sub.assignment_id}-${sub.user_id}`;
          processed_ids.add(submissionId);

          const isGraded = sub.workflow_state === 'graded' || sub.score != null;
          const isSubmitted = sub.workflow_state === 'submitted' || sub.workflow_state === 'pending_review' || submittedAt != null;
          const isPastDue = dueAt && now > dueAt;
          const isLate = isSubmitted && dueAt && submittedAt && submittedAt > dueAt;
          const isPublished = a.published !== false;

          let status: string | null = null;
          if (isGraded && isLate) status = 'late';
          else if (isSubmitted && !isGraded) status = 'ungraded';
          else if (!isSubmitted && (isPastDue || (!dueAt && isPublished))) status = 'missing';
          if (!status) continue;
          courseSubmissionCount++;

          const cached = cacheMap.get(submissionId);
          const shouldUpdate = !cached
            || new Date(cached.canvas_updated_at) < canvasUpdatedAt
            || cached.status !== status
            || !cached.canvas_url;
          if (!shouldUpdate) continue;

          const quizId = a.quiz_id ? String(a.quiz_id) : null;
          const canvasUrl = quizId
            ? `https://${host}/courses/${courseId}/quizzes/${quizId}/history?user_id=${sub.user_id}`
            : `https://${host}/courses/${courseId}/gradebook/speed_grader?assignment_id=${sub.assignment_id}&student_id=${sub.user_id}`;

          const payload = {
            submission_id: submissionId, course_id: courseId,
            student_id: String(sub.user_id), student_name: name,
            assignment_id: String(sub.assignment_id), assignment_title: a.name || 'Untitled',
            course_name: course.course_name, curriculum, phase, status,
            canvas_updated_at: canvasUpdatedAt.toISOString(),
            due_date: a.due_at || null,
            submitted_at: submittedAt ? submittedAt.toISOString() : null,
            score: sub.score ?? null, points_possible: a.points_possible ?? null,
            quiz_id: quizId, canvas_url: canvasUrl,
          };

          if (cached) toUpdate.push({ id: cached.id, payload });
          else toCreate.push(payload);
        }

        if (toCreate.length > 0) {
          for (let i = 0; i < toCreate.length; i += 50) {
            await withRetry(() => base44.asServiceRole.entities.CanvasSubmissionsCache.bulkCreate(toCreate.slice(i, i + 50)));
            await sleep(200);
          }
          localCreated += toCreate.length;
        }
        for (const { id, payload } of toUpdate) {
          await withRetry(() => base44.asServiceRole.entities.CanvasSubmissionsCache.update(id, payload));
          localUpdated++;
          await sleep(100);
        }

        const link = res.headers.get('Link');
        const match = link?.match(/<([^>]+)>;\s*rel="next"/);
        nextUrl = match ? match[1] : null;
        pageCount++;
      }

      await withRetry(() => base44.asServiceRole.entities.CanvasActiveCourses.update(course.id, {
        last_synced_at: new Date().toISOString(),
        sync_status: courseError ? 'failed' : 'synced',
        last_sync_error: courseError || '',
        submission_count: courseSubmissionCount,
      }));

      return { ok: !courseError, created: localCreated, updated: localUpdated };
    } catch (err: any) {
      console.error(`Course ${courseId} sync failed:`, err.message);
      try {
        await withRetry(() => base44.asServiceRole.entities.CanvasActiveCourses.update(course.id, {
          last_synced_at: new Date().toISOString(),
          sync_status: 'failed',
          last_sync_error: err.message,
        }));
      } catch { /* ignore */ }
      return { ok: false, created: 0, updated: 0 };
    }
  };

  const BATCH_SIZE = 3;
  for (let i = 0; i < coursesToSync.length; i += BATCH_SIZE) {
    const batch = coursesToSync.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map(syncOneCourse));
    for (const r of results) {
      if (r.ok) processed++; else failed++;
      created += r.created;
      updated += r.updated;
    }
    if (i + BATCH_SIZE < coursesToSync.length) await sleep(500);
  }

  for (const [id, cached] of cacheMap) {
    if (courseIdsSyncing.has(String(cached.course_id)) && !processed_ids.has(id)) {
      await withRetry(() => base44.asServiceRole.entities.CanvasSubmissionsCache.delete(cached.id));
      deleted++;
      await sleep(100);
    }
  }

  const remaining = courses.filter((c: any) => !c.last_synced_at || c.sync_status === 'pending').length;

  return {
    success: true,
    courses_processed: processed, courses_failed: failed,
    submissions_created: created, submissions_updated: updated, submissions_deleted: deleted,
    courses_remaining_pending: remaining, total_courses: courses.length,
    synced_at: new Date().toISOString(),
  };
});
