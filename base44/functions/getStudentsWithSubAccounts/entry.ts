import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, saveCache } from '../_shared/utils.ts';

serve(createClientFromRequest, async (_req, base44) => {
  await requireAuth(base44);
  const { host, headers } = getCanvas();

  const [subAccounts, courses] = await Promise.all([
    base44.asServiceRole.entities.CanvasSubAccount.list('', 500),
    base44.asServiceRole.entities.CanvasActiveCourses.list('', 2000),
  ]);

  const saLookup: Record<string, any> = {};
  for (const sa of subAccounts) {
    const phase = sa.phase || (sa.depth >= 1 ? sa.name?.trim() : '') || '';
    saLookup[sa.account_id] = { curriculum: sa.curriculum, phase, name: sa.name };
  }

  const relevantCourses = courses.filter((c: any) => {
    const sa = saLookup[c.sub_account_id];
    return sa && sa.curriculum;
  });

  console.log(`Fetching enrollments for ${relevantCourses.length} courses (${courses.length} total)`);

  const studentMap: Record<string, any> = {};
  const BATCH_SIZE = 20;

  async function fetchCourseEnrollments(course: any) {
    const sa = saLookup[course.sub_account_id] || {};
    const url = `https://${host}/api/v1/courses/${course.course_id}/enrollments?type[]=StudentEnrollment&per_page=100&state[]=active`;
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data)) return;
      for (const enr of data) {
        const sid = String(enr.user_id);
        if (!studentMap[sid]) {
          studentMap[sid] = {
            id: sid,
            name: enr.user?.name || enr.user?.sortable_name || `Student ${sid}`,
            email: enr.user?.login_id || '',
            sis_id: enr.user?.sis_user_id || null,
            curricula: {},
            phases: {},
          };
        }
        if (sa.curriculum) studentMap[sid].curricula[sa.curriculum] = (studentMap[sid].curricula[sa.curriculum] || 0) + 1;
        if (sa.phase) studentMap[sid].phases[sa.phase] = (studentMap[sid].phases[sa.phase] || 0) + 1;
      }
    } catch { /* timeout or network error — skip */ }
  }

  for (let i = 0; i < relevantCourses.length; i += BATCH_SIZE) {
    const batch = relevantCourses.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map((c: any) => fetchCourseEnrollments(c)));
  }

  console.log(`Found ${Object.keys(studentMap).length} students from enrollments`);

  const groups: Record<string, any> = {};
  const allStudents: any[] = [];

  for (const student of Object.values(studentMap)) {
    const primaryCurr = Object.entries(student.curricula).sort((a: any, b: any) => b[1] - a[1])[0]?.[0] || 'Unassigned';
    const primaryPhase = Object.entries(student.phases).sort((a: any, b: any) => b[1] - a[1])[0]?.[0] || 'Unassigned';
    const enriched = { id: student.id, name: student.name, email: student.email, sis_id: student.sis_id, curriculum: primaryCurr, phase: primaryPhase };
    allStudents.push(enriched);
    const key = `${primaryCurr}|${primaryPhase}`;
    if (!groups[key]) groups[key] = { curriculum: primaryCurr, phase: primaryPhase, students: [] };
    groups[key].students.push(enriched);
  }

  for (const g of Object.values(groups)) g.students.sort((a: any, b: any) => a.name.localeCompare(b.name));

  const sortedGroups = Object.values(groups).sort((a: any, b: any) => {
    if (a.curriculum === 'Unassigned') return 1;
    if (b.curriculum === 'Unassigned') return -1;
    const c = a.curriculum.localeCompare(b.curriculum);
    if (c !== 0) return c;
    if (a.phase === 'Unassigned') return 1;
    if (b.phase === 'Unassigned') return -1;
    return a.phase.localeCompare(b.phase);
  });

  const result = { groups: sortedGroups, students: allStudents, total: allStudents.length };

  try {
    await saveCache(base44, 'student_groups', result);
    console.log('Saved student_groups to cache');
  } catch (cacheErr: any) {
    console.error('Failed to save cache:', cacheErr.message);
  }

  return result;
});
