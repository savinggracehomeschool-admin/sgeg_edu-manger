import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { name } = await req.json();
    if (!name) return Response.json({ error: 'name is required' }, { status: 400 });

    const domain = Deno.env.get('CANVAS_DOMAIN').replace(/^https?:\/\//, '').replace(/\/$/, '');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    const headers = { 'Authorization': `Bearer ${token}` };

    const res = await fetch(
      `https://${domain}/api/v1/accounts/1/users?search_term=${encodeURIComponent(name)}&per_page=20`,
      { headers }
    );

    if (!res.ok) {
      const text = await res.text();
      return Response.json({ error: `Canvas error: ${res.status} ${text}` }, { status: 500 });
    }

    const users = await res.json();
    return Response.json({ users });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});