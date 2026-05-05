import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, fetchAll } from '../_shared/utils.ts';

serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44);
  const { host, headers } = getCanvas();

  const body = await req.json().catch(() => ({}));
  const filterCurriculum = body.curriculum || null;
  const filterPhase = body.phase || null;

  const subAccounts = await base44.asServiceRole.entities.CanvasSubAccount.list('', 500);
  const saLookup: Record<string, any> = {};
  for (const sa of subAccounts) {
    saLookup[sa.account_id] = { curriculum: sa.curriculum, phase: sa.phase, name: sa.name };
  }

  const courses = await base44.asServiceRole.entities.CanvasActiveCourses.list('', 2000);
  const relevantCourses = courses.filter((c: any) => {
    const sa = saLookup[c.sub_account_id];
    if (!sa) return false;
    if (filterCurriculum && sa.curriculum !== filterCurriculum) return false;
    if (filterPhase && sa.phase !== filterPhase) return false;
    return true;
  });

  if (relevantCourses.length === 0) {
    return { curricula: [], students: [], total: 0 };
  }

  const studentMap: Record<string, any> = {};
  const errors: any[] = [];

  for (const course of relevantCourses) {
    try {
      const enrollments = await fetchAll(
        `https://${host}/api/v1/courses/${course.course_id}/enrollments?type[]=StudentEnrollment&per_page=100&state[]=active`,
        headers, 10,
      );
      const sa = saLookup[course.sub_account_id] || {};
      for (const enr of enrollments) {
        const sid = String(enr.user_id);
        if (!studentMap[sid]) {
          studentMap[sid] = {
            id: sid,
            name: enr.user?.name || enr.user?.sortable_name || `Student ${sid}`,
            email: enr.user?.login_id || '',
            courses: [],
          };
        }
        studentMap[sid].courses.push({
          course_id: course.course_id,
          course_name: course.course_name || `Course ${course.course_id}`,
          curriculum: sa.curriculum || 'Unknown',
          phase: sa.phase || 'Unknown',
          sub_account_id: course.sub_account_id,
        });
      }
    } catch (err: any) {
      errors.push({ course_id: course.course_id, error: err.message });
    }
  }

  const tree: Record<string, Record<string, any[]>> = {};
  for (const student of Object.values(studentMap)) {
    const currCounts: Record<string, number> = {};
    const phaseCounts: Record<string, number> = {};
    for (const c of student.courses) {
      currCounts[c.curriculum] = (currCounts[c.curriculum] || 0) + 1;
      phaseCounts[c.phase] = (phaseCounts[c.phase] || 0) + 1;
    }
    const primaryCurr = Object.entries(currCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Unknown';
    const primaryPhase = Object.entries(phaseCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Unknown';
    if (!tree[primaryCurr]) tree[primaryCurr] = {};
    if (!tree[primaryCurr][primaryPhase]) tree[primaryCurr][primaryPhase] = [];
    tree[primaryCurr][primaryPhase].push({
      id: student.id, name: student.name, email: student.email,
      curriculum: primaryCurr, phase: primaryPhase, course_count: student.courses.length,
    });
  }

  const curricula = Object.entries(tree).map(([currName, phases]) => ({
    name: currName,
    phases: Object.entries(phases).map(([phaseName, students]) => ({
      name: phaseName,
      student_count: students.length,
      students: (students as any[]).sort((a, b) => a.name.localeCompare(b.name)),
    })),
  })).sort((a, b) => a.name.localeCompare(b.name));

  return {
    curricula,
    students: Object.values(studentMap),
    total: Object.keys(studentMap).length,
    ...(errors.length > 0 ? { errors } : {}),
  };
});
