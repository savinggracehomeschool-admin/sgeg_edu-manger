import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { student_id } = await req.json();
    if (!student_id) return Response.json({ error: 'student_id is required' }, { status: 400 });

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    // Fetch enrollments for this student including course details and grades
    let enrollments = [];
    let url = `https://${cleanDomain}/api/v1/users/${student_id}/enrollments?type[]=StudentEnrollment&per_page=100&include[]=course`;
    while (url) {
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const err = await res.text();
        return Response.json({ error: `Canvas API error: ${res.status} ${err}` }, { status: res.status });
      }
      const data = await res.json();
      enrollments = enrollments.concat(data);
      const link = res.headers.get('Link');
      const next = link && link.match(/<([^>]+)>;\s*rel="next"/);
      url = next ? next[1] : null;
    }

    // For enrollments missing course name, fetch course directly
    const missingNames = enrollments.filter(e => !e.course?.name).map(e => e.course_id);
    const courseNameMap = {};
    await Promise.all(missingNames.map(async (cid) => {
      const res = await fetch(`https://${cleanDomain}/api/v1/courses/${cid}`, { headers });
      if (res.ok) {
        const c = await res.json();
        courseNameMap[cid] = c.name;
      }
    }));

    // For each course, fetch assignment completion stats for this student
    const courseStats = await Promise.all(enrollments.map(async (e) => {
      const cid = e.course_id;
      try {
        // Fetch all assignments
        const aRes = await fetch(`https://${cleanDomain}/api/v1/courses/${cid}/assignments?per_page=100`, { headers });
        if (!aRes.ok) return { course_id: cid, total: null, completed: null, missing: null, late: null };
        const assignments = await aRes.json();
        if (!Array.isArray(assignments) || assignments.length === 0) {
          return { course_id: cid, total: 0, completed: 0, missing: 0, late: 0 };
        }

        // Fetch submissions
        const sRes = await fetch(
          `https://${cleanDomain}/api/v1/courses/${cid}/students/submissions?student_ids[]=${student_id}&per_page=100`,
          { headers }
        );
        if (!sRes.ok) return { course_id: cid, total: assignments.length, completed: null, missing: null, late: null };
        const submissions = await sRes.json();

        const subMap = {};
        submissions.forEach(s => { subMap[s.assignment_id] = s; });

        let completed = 0, missing = 0, late = 0;
        assignments.forEach(a => {
          const sub = subMap[a.id];
          const dueAt = a.due_at ? new Date(a.due_at) : null;
          const submittedAt = sub?.submitted_at ? new Date(sub.submitted_at) : null;

          if (!sub || sub.workflow_state === 'unsubmitted' || !submittedAt) {
            missing++;
          } else if (dueAt && submittedAt > dueAt) {
            late++;
          } else if (sub.workflow_state === 'graded' || sub.workflow_state === 'submitted') {
            completed++;
          } else {
            missing++;
          }
        });

        return { course_id: String(cid), total: assignments.length, completed, missing, late };
      } catch {
        return { course_id: String(cid), total: null, completed: null, missing: null, late: null };
      }
    }));

    const statsMap = {};
    courseStats.forEach(s => { statsMap[s.course_id] = s; });

    const courses = enrollments.map(e => {
      const stats = statsMap[String(e.course_id)] || {};
      return {
        course_id: String(e.course_id),
        course_name: e.course?.name || courseNameMap[e.course_id] || `Course ${e.course_id}`,
        enrollment_state: e.enrollment_state || 'active',
        grade: e.grades?.current_grade || null,
        score: e.grades?.current_score || null,
        total: stats.total ?? null,
        completed: stats.completed ?? null,
        missing: stats.missing ?? null,
        late: stats.late ?? null,
      };
    });

    return Response.json({ courses, total: courses.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});