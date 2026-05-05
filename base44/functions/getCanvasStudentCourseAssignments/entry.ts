import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { student_id, course_id } = await req.json();
    if (!student_id || !course_id) return Response.json({ error: 'student_id and course_id are required' }, { status: 400 });

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    // Fetch all assignments for this course
    let assignments = [];
    let url = `https://${cleanDomain}/api/v1/courses/${course_id}/assignments?per_page=100`;
    while (url) {
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const err = await res.text();
        return Response.json({ error: `Canvas API error (assignments): ${res.status} ${err}` }, { status: res.status });
      }
      const data = await res.json();
      assignments = assignments.concat(data);
      const link = res.headers.get('Link');
      const next = link && link.match(/<([^>]+)>;\s*rel="next"/);
      url = next ? next[1] : null;
    }

    // Fetch this student's submissions for the course
    let submissions = [];
    let subUrl = `https://${cleanDomain}/api/v1/courses/${course_id}/students/submissions?student_ids[]=${student_id}&per_page=100`;
    while (subUrl) {
      const res = await fetch(subUrl, { headers });
      if (!res.ok) { subUrl = null; break; }
      const data = await res.json();
      submissions = submissions.concat(data);
      const link = res.headers.get('Link');
      const next = link && link.match(/<([^>]+)>;\s*rel="next"/);
      subUrl = next ? next[1] : null;
    }

    // Map submissions by assignment_id
    const submissionMap = {};
    submissions.forEach(s => { submissionMap[s.assignment_id] = s; });

    const mapped = assignments.map(a => {
      const sub = submissionMap[a.id];
      const dueAt = a.due_at ? new Date(a.due_at) : null;
      const submittedAt = sub?.submitted_at ? new Date(sub.submitted_at) : null;

      let status;
      if (!sub || sub.workflow_state === 'unsubmitted' || !submittedAt) {
        status = 'missing';
      } else if (sub.workflow_state === 'graded') {
        // Already graded — mark as graded (not an alert)
        status = 'graded';
      } else if (sub.workflow_state === 'submitted' || sub.workflow_state === 'pending_review') {
        status = (dueAt && submittedAt > dueAt) ? 'late' : 'submitted';
      } else {
        status = 'missing';
      }

      return {
        id: String(a.id),
        title: a.name || 'Untitled',
        due_date: a.due_at || null,
        submitted_at: sub?.submitted_at || null,
        points_possible: a.points_possible ?? null,
        score: sub?.score ?? null,
        status,
      };
    });

    const summary = {
      total: mapped.length,
      graded: mapped.filter(a => a.status === 'graded').length,
      submitted: mapped.filter(a => a.status === 'submitted').length,
      late: mapped.filter(a => a.status === 'late').length,
      missing: mapped.filter(a => a.status === 'missing').length,
    };

    return Response.json({ assignments: mapped, summary });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});