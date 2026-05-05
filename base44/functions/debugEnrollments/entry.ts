import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });
    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}` };

    const STAFF_IDS = ['929', '957', '1010', '924', '1019', '961'];

    // Simulate fetchAll for user 929
    async function fetchAll2(url) {
      let results = [];
      let nextUrl = url;
      let pages = 0;
      while (nextUrl && pages < 20) {
        pages++;
        const res = await fetch(nextUrl, { headers });
        console.log('fetchAll page', pages, 'status:', res.status, 'url:', nextUrl.substring(0, 80));
        if (!res.ok) { console.log('not ok, breaking'); break; }
        const data = await res.json();
        if (!Array.isArray(data)) { console.log('not array:', JSON.stringify(data).substring(0, 200)); break; }
        results = results.concat(data);
        const link = res.headers.get('Link');
        const match = link && link.match(/<([^>]+)>;\s*rel="next"/);
        nextUrl = match ? match[1] : null;
        console.log('nextUrl:', nextUrl ? nextUrl.substring(0, 80) : 'none');
      }
      return results;
    }

    const enrollments = await fetchAll2(`https://${cleanDomain}/api/v1/users/929/enrollments?type[]=TeacherEnrollment&state[]=active&state[]=completed&state[]=creation_pending&state[]=inactive&per_page=100`);
    const results = { enrollmentCount: enrollments.length, courseIds: [...new Set(enrollments.map(e => e.course_id))] };

    return Response.json(results);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});