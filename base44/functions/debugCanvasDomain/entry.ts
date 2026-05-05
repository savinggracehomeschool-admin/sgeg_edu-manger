Deno.serve(async (req) => {
  try {
    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    
    if (!domain || !token) {
      return Response.json({
        domain_set: !!domain,
        token_set: !!token,
      });
    }

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}` };

    // Test API access
    const testRes = await fetch(`https://${cleanDomain}/api/v1/courses?per_page=1`, { 
      headers,
      redirect: 'manual'
    });

    return Response.json({
      domain,
      cleanDomain,
      token_length: token?.length || 0,
      test_status: testRes.status,
      test_body_preview: (await testRes.text()).substring(0, 200),
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});