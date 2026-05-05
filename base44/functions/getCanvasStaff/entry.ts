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
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    // Fetch all teachers/staff enrollments across all courses to get non-student users
    // Use the accounts endpoint to get teachers
    let teachers = [];
    let url = `https://${cleanDomain}/api/v1/accounts/1/users?enrollment_type=teacher&per_page=100`;
    while (url) {
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const err = await res.text();
        return Response.json({ error: `Canvas API error: ${res.status} ${err}` }, { status: res.status });
      }
      const data = await res.json();
      teachers = teachers.concat(data);
      const link = res.headers.get('Link');
      const next = link && link.match(/<([^>]+)>;\s*rel="next"/);
      url = next ? next[1] : null;
    }

    // Also fetch TAs and designers
    for (const role of ['ta', 'designer', 'observer']) {
      let roleUrl = `https://${cleanDomain}/api/v1/accounts/1/users?enrollment_type=${role}&per_page=100`;
      while (roleUrl) {
        const res = await fetch(roleUrl, { headers });
        if (!res.ok) { roleUrl = null; break; }
        const data = await res.json();
        teachers = teachers.concat(data);
        const link = res.headers.get('Link');
        const next = link && link.match(/<([^>]+)>;\s*rel="next"/);
        roleUrl = next ? next[1] : null;
      }
    }

    // Deduplicate by id
    const seen = new Set();
    const unique = teachers.filter(u => {
      if (seen.has(u.id)) return false;
      seen.add(u.id);
      return true;
    });

    const staff = unique.map(u => ({
      id: String(u.id),
      full_name: u.name || u.sortable_name || '',
      email: u.email || u.login_id || '',
      avatar_url: u.avatar_url || '',
    }));

    staff.sort((a, b) => a.full_name.localeCompare(b.full_name));

    return Response.json({ staff, total: staff.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});