import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, fetchAll, HttpError, assertCanvasId } from '../_shared/utils.ts';

function calcGradeLevel(score: number): number {
  if (score >= 80) return 7;
  if (score >= 70) return 6;
  if (score >= 60) return 5;
  if (score >= 50) return 4;
  if (score >= 40) return 3;
  if (score >= 30) return 2;
  return 1;
}

function detectPhaseFromNames(names: string[]): string {
  for (const name of names) {
    const n = (name || '').toLowerCase();
    if (n.includes('foundation')) return 'Foundation Phase';
    if (n.includes('intermediate')) return 'Intermediate Phase';
    if (n.includes('senior')) return 'Senior Phase';
    if (n.includes('fet') || n.includes('further education')) return 'FET';
  }
  return 'Other';
}

function detectCurriculumFromNames(names: string[]): string {
  for (const name of names) {
    const n = (name || '').toLowerCase();
    if (n.includes('special needs caps')) return 'Special Needs CAPS';
    if (n.includes('special needs')) return 'Special Needs';
    if (n.includes('remedial')) return 'Remedial';
    if (n.includes('cambridge')) return 'Cambridge';
  }
  return 'CAPS';
}

serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44);
  const { host, headers } = getCanvas();

  const { student_id, term, year } = await req.json();
  if (!student_id || !term || !year) throw new HttpError('student_id, term, and year are required', 400);
  assertCanvasId(student_id, 'student_id');

  const profileRes = await fetch(`https://${host}/api/v1/users/${student_id}/profile`, { headers });
  const profile = profileRes.ok ? await profileRes.json() : {};
  const sisId: string | null = profile.sis_user_id || null;
  const studentName: string = profile.name || profile.sortable_name || '';

  const enrollments = await fetchAll(
    `https://${host}/api/v1/users/${student_id}/enrollments?type[]=StudentEnrollment&per_page=100&state[]=active&state[]=completed`,
    headers, 20,
  );
  console.log(`[syncMarks] Found ${enrollments.length} enrollments`);

  const courseCache: Record<string, any> = {};
  const accountCache: Record<string, any> = {};

  async function fetchCourse(courseId: string) {
    if (courseCache[courseId] !== undefined) return courseCache[courseId];
    const res = await fetch(`https://${host}/api/v1/courses/${courseId}`, { headers });
    courseCache[courseId] = res.ok ? await res.json() : null;
    return courseCache[courseId];
  }

  async function getAccountChainNames(accountId: string): Promise<string[]> {
    const names: string[] = [];
    let currentId = String(accountId);
    const visited = new Set<string>();
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      if (!accountCache[currentId]) {
        const res = await fetch(`https://${host}/api/v1/accounts/${currentId}`, { headers });
        accountCache[currentId] = res.ok ? await res.json() : null;
      }
      const acc = accountCache[currentId];
      if (!acc) break;
      names.push(acc.name || '');
      if (!acc.parent_account_id || String(acc.parent_account_id) === currentId) break;
      currentId = String(acc.parent_account_id);
    }
    return names;
  }

  const synced: any[] = [], errors: any[] = [], skipped: any[] = [];

  for (const enrollment of enrollments) {
    const courseId = String(enrollment.course_id);
    try {
      let score: number | null = enrollment.grades?.current_score ?? null;
      let scoreSource = 'canvas_current_score';

      if (score == null) {
        score = enrollment.grades?.final_score ?? null;
        scoreSource = 'canvas_final_score';
      }

      if (score == null) {
        try {
          const gradeRes = await fetch(
            `https://${host}/api/v1/courses/${courseId}/enrollments?user_id=${student_id}&type[]=StudentEnrollment`,
            { headers },
          );
          if (gradeRes.ok) {
            const gradeData = await gradeRes.json();
            if (Array.isArray(gradeData) && gradeData.length > 0) {
              score = gradeData[0].grades?.current_score ?? gradeData[0].grades?.final_score ?? null;
              scoreSource = 'canvas_course_enrollment';
            }
          }
        } catch {}
      }

      if (score == null) {
        skipped.push({ course_id: courseId, reason: 'no_score', grades_raw: JSON.stringify(enrollment.grades || {}) });
        continue;
      }

      const course = await fetchCourse(courseId);
      const courseName = course?.name || `Course ${courseId}`;
      const accountChain = course?.account_id ? await getAccountChainNames(String(course.account_id)) : [];
      const phase = detectPhaseFromNames(accountChain);
      const curriculum = detectCurriculumFromNames(accountChain);
      const gradeLevel = calcGradeLevel(score);

      const existing = await base44.asServiceRole.entities.SubjectMark.filter({
        student_id, course_id: courseId, year: Number(year), term: Number(term),
      });

      const payload = {
        student_id, student_name: studentName, sis_id: sisId,
        course_id: courseId, subject_name: courseName, curriculum, phase,
        year: Number(year), term: Number(term),
        score: Math.round(score * 10) / 10,
        grade_level: gradeLevel, canvas_score_source: scoreSource,
      };

      if (existing && existing.length > 0) {
        await base44.asServiceRole.entities.SubjectMark.update(existing[0].id, payload);
        synced.push({ course_id: courseId, subject_name: courseName, score, grade_level: gradeLevel, action: 'updated', source: scoreSource });
      } else {
        await base44.asServiceRole.entities.SubjectMark.create(payload);
        synced.push({ course_id: courseId, subject_name: courseName, score, grade_level: gradeLevel, action: 'created', source: scoreSource });
      }
    } catch (err: any) {
      console.error(`[syncMarks] Error processing course ${courseId}: ${err.message}`);
      errors.push({ course_id: courseId, error: err.message });
    }
  }

  console.log(`[syncMarks] Done: ${synced.length} synced, ${skipped.length} skipped, ${errors.length} errors`);

  return {
    success: true, student_id, student_name: studentName, sis_id: sisId, term, year,
    synced_count: synced.length, skipped_count: skipped.length, error_count: errors.length,
    synced, skipped, errors,
  };
});
