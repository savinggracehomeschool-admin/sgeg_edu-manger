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
    const headers = { 'Authorization': `Bearer ${token}` };

    // Fetch student enrollments from Canvas
    let enrollments = [];
    let url = `https://${cleanDomain}/api/v1/users/${student_id}/enrollments?type[]=StudentEnrollment&per_page=100`;
    while (url) {
      const res = await fetch(url, { headers });
      if (!res.ok) break;
      const data = await res.json();
      if (!Array.isArray(data)) break;
      enrollments = enrollments.concat(data);
      const link = res.headers.get('Link');
      const match = link && link.match(/<([^>]+)>;\s*rel="next"/);
      url = match ? match[1] : null;
    }

    // Get unique course IDs
    const courseIds = [...new Set(enrollments.map(e => String(e.course_id)))];

    // Look up courses in our mirrored CanvasActiveCourses to get sub_account_ids
    const subAccountIds = new Set();
    for (const cid of courseIds) {
      const courses = await base44.asServiceRole.entities.CanvasActiveCourses.filter({ course_id: cid });
      if (courses && courses.length > 0 && courses[0].sub_account_id) {
        subAccountIds.add(courses[0].sub_account_id);
      }
    }

    // Look up sub-accounts to get curriculum values
    const curricula = new Set();
    for (const saId of subAccountIds) {
      const subs = await base44.asServiceRole.entities.CanvasSubAccount.filter({ account_id: saId });
      if (subs && subs.length > 0 && subs[0].curriculum) {
        curricula.add(subs[0].curriculum);
      }
    }

    // Also check existing SubjectMark records for this student as fallback
    const existingMarks = await base44.asServiceRole.entities.SubjectMark.filter({ student_id });
    existingMarks.forEach(m => {
      if (m.curriculum) curricula.add(m.curriculum);
    });

    const curriculaList = [...curricula];

    return Response.json({
      student_id,
      curricula: curriculaList,
      detected: curriculaList.length === 1 ? curriculaList[0] : null,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});