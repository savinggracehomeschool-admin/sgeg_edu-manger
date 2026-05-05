import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { course_id } = await req.json();
    if (!course_id) return Response.json({ error: 'course_id is required' }, { status: 400 });

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    let enrollments = [];
    let url = `https://${cleanDomain}/api/v1/courses/${course_id}/enrollments?type[]=StudentEnrollment&state[]=active&per_page=100`;

    while (url) {
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const err = await res.text();
        return Response.json({ error: `Canvas API error: ${res.status} ${err}` }, { status: res.status });
      }
      const data = await res.json();
      enrollments = enrollments.concat(data);
      const linkHeader = res.headers.get('Link');
      const nextMatch = linkHeader && linkHeader.match(/<([^>]+)>;\s*rel="next"/);
      url = nextMatch ? nextMatch[1] : null;
    }

    const students = enrollments.map(e => ({
      id: String(e.user_id),
      full_name: e.user?.name || e.user?.sortable_name || '',
      email: e.user?.login_id || '',
      avatar_url: e.user?.avatar_image_url || '',
      enrollment_state: e.enrollment_state || 'active',
      grade: e.grades?.current_grade || null,
      score: e.grades?.current_score || null,
    }));

    return Response.json({ students, total: students.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});