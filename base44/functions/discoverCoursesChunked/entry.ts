import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    try {
      const user = await base44.auth.me();
      if (user && user.role !== 'admin') {
        return Response.json({ error: 'Admin access required' }, { status: 403 });
      }
    } catch { /* scheduled */ }

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}` };

    // Fetch one page of courses (100 per page)
    const pageNum = 1;
    const courseUrl = `https://${cleanDomain}/api/v1/accounts/self/courses?state[]=available&state[]=completed&per_page=100&page=${pageNum}`;
    
    const res = await fetch(courseUrl, { headers });
    if (!res.ok) {
      return Response.json({ error: `Canvas API error: ${res.status}` }, { status: 500 });
    }
    
    const courses = await res.json();
    if (!Array.isArray(courses)) {
      return Response.json({ error: 'Invalid response from Canvas' }, { status: 500 });
    }

    console.log(`Fetched page ${pageNum}: ${courses.length} courses`);

    if (courses.length === 0) {
      return Response.json({ success: true, message: 'No new courses', courses_processed: 0 });
    }

    // Get existing courses
    const existing = await base44.asServiceRole.entities.CanvasActiveCourses.list();
    const existingMap = new Map(existing.map(c => [String(c.course_id), c]));

    let created = 0;
    let updated = 0;

    // Upsert each course
    for (const course of courses) {
      const courseId = String(course.id);
      const payload = {
        course_id: courseId,
        course_name: course.name,
        term_id: String(course.enrollment_term_id || ''),
        last_synced_at: existingMap.has(courseId) ? existingMap.get(courseId).last_synced_at : null,
      };

      if (existingMap.has(courseId)) {
        await base44.asServiceRole.entities.CanvasActiveCourses.update(existingMap.get(courseId).id, payload);
        updated++;
      } else {
        await base44.asServiceRole.entities.CanvasActiveCourses.create(payload);
        created++;
      }
    }

    return Response.json({
      success: true,
      page: pageNum,
      courses_processed: courses.length,
      courses_created: created,
      courses_updated: updated,
      synced_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[discoverCoursesChunked] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});