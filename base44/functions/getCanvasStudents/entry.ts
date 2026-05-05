import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');

    if (!domain || !token) {
      return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });
    }

    // Strip any protocol prefix from the domain
    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');

    // Fetch all users with the student enrollment type using pagination
    let students = [];
    let url = `https://${cleanDomain}/api/v1/accounts/1/users?enrollment_type=student&per_page=100`;

    while (url) {
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const error = await response.text();
        return Response.json({ error: `Canvas API error: ${response.status} ${error}` }, { status: response.status });
      }

      const data = await response.json();
      students = students.concat(data);

      // Handle pagination via Link header
      const linkHeader = response.headers.get('Link');
      const nextMatch = linkHeader && linkHeader.match(/<([^>]+)>;\s*rel="next"/);
      url = nextMatch ? nextMatch[1] : null;
    }

    // Map Canvas user fields to our Student schema
    const mapped = students.map(u => ({
      id: String(u.id),
      full_name: u.name || u.sortable_name || '',
      email: u.email || u.login_id || '',
      phone: u.phone || '',
      avatar_url: u.avatar_url || '',
      status: 'active',
      canvas_id: String(u.id)
    }));

    mapped.sort((a, b) => a.full_name.localeCompare(b.full_name));
    return Response.json({ students: mapped, total: mapped.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});