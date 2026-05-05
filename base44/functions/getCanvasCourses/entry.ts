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

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    // First, fetch sub-accounts under account 1
    const subAccountsRes = await fetch(`https://${cleanDomain}/api/v1/accounts/1/sub_accounts?recursive=true&per_page=100`, { headers });
    if (!subAccountsRes.ok) {
      const err = await subAccountsRes.text();
      return Response.json({ error: `Canvas API error fetching sub-accounts: ${subAccountsRes.status} ${err}` }, { status: subAccountsRes.status });
    }
    const subAccounts = await subAccountsRes.json();

    // Collect all account IDs (root + sub-accounts)
    const accountIds = [1, ...subAccounts.map(a => a.id)];

    // Fetch courses from all accounts
    let allCourses = [];
    for (const accountId of accountIds) {
      let url = `https://${cleanDomain}/api/v1/accounts/${accountId}/courses?per_page=100&include[]=teachers&state[]=available&state[]=completed`;
      while (url) {
        const res = await fetch(url, { headers });
        if (!res.ok) break;
        const data = await res.json();
        allCourses = allCourses.concat(data);
        const linkHeader = res.headers.get('Link');
        const nextMatch = linkHeader && linkHeader.match(/<([^>]+)>;\s*rel="next"/);
        url = nextMatch ? nextMatch[1] : null;
      }
    }

    // Deduplicate by course id
    const seen = new Set();
    const unique = allCourses.filter(c => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });

    // Build sub-account lookup for curriculum/phase mapping
    const subAccountMap = {};
    for (const sa of subAccounts) {
      subAccountMap[String(sa.id)] = sa;
    }

    // Map to our Course schema
    const mapped = unique.map(c => ({
      id: String(c.id),
      title: c.name || '',
      description: c.public_description || '',
      instructor: c.teachers?.map(t => t.display_name).join(', ') || '',
      status: c.workflow_state === 'available' ? 'active' : c.workflow_state === 'completed' ? 'completed' : 'archived',
      start_date: c.start_at ? c.start_at.split('T')[0] : '',
      end_date: c.end_at ? c.end_at.split('T')[0] : '',
      canvas_id: String(c.id),
      course_code: c.course_code || '',
      sub_account_id: String(c.account_id || ''),
      sub_account_name: subAccountMap[String(c.account_id)]?.name || ''
    }));

    return Response.json({ courses: mapped, total: mapped.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});