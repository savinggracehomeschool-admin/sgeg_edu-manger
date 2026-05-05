import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

async function withRetry(fn, maxRetries = 4) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const msg = (err?.message || '').toLowerCase();
      const is429 = msg.includes('rate limit') || msg.includes('429') || msg.includes('too many');
      const status = err?.status || err?.response?.status;
      const isRetryable = is429 || status === 429 || status === 503;
      if (!isRetryable || attempt === maxRetries) throw err;
      const delay = 1000 * Math.pow(2, attempt);
      console.log(`[retry] attempt ${attempt + 1}, waiting ${delay}ms`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    const body = await req.json();
    const { course_ids, action, teacher_id, new_teacher_id, subaccount_id } = body;

    if (!course_ids || !Array.isArray(course_ids) || course_ids.length === 0) {
      return Response.json({ error: 'course_ids is required' }, { status: 400 });
    }
    if (!action) {
      return Response.json({ error: 'action is required' }, { status: 400 });
    }

    const results = [];

    const canvasFetch = async (url, options = {}) => {
      return await withRetry(async () => {
        const res = await fetch(url, { headers, ...options });
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`Canvas API ${res.status}: ${text.slice(0, 200)}`);
        }
        return res.json();
      });
    };

    for (const courseId of course_ids) {
      try {
        if (action === 'assign') {
          if (!teacher_id) throw new Error('teacher_id required for assign');
          // Enroll teacher in course
          const data = await canvasFetch(
            `https://${cleanDomain}/api/v1/courses/${courseId}/enrollments`,
            {
              method: 'POST',
              body: JSON.stringify({
                enrollment: {
                  user_id: teacher_id,
                  type: 'TeacherEnrollment',
                  enrollment_state: 'active',
                  notify: false,
                }
              })
            }
          );
          results.push({ course_id: courseId, status: 'success', detail: `Enrolled user ${teacher_id}` });

        } else if (action === 'remove') {
          if (!teacher_id) throw new Error('teacher_id required for remove');
          // Find the enrollment for this teacher in this course
          const enrollments = await canvasFetch(
            `https://${cleanDomain}/api/v1/courses/${courseId}/enrollments?type[]=TeacherEnrollment&user_id=${teacher_id}&per_page=100`
          );
          if (!Array.isArray(enrollments) || enrollments.length === 0) {
            results.push({ course_id: courseId, status: 'skipped', detail: 'No enrollment found' });
          } else {
            for (const e of enrollments) {
              await canvasFetch(
                `https://${cleanDomain}/api/v1/courses/${courseId}/enrollments/${e.id}`,
                { method: 'DELETE', body: JSON.stringify({ task: 'conclude' }) }
              );
            }
            results.push({ course_id: courseId, status: 'success', detail: `Removed ${enrollments.length} enrollment(s)` });
          }

        } else if (action === 'replace') {
          if (!teacher_id || !new_teacher_id) throw new Error('teacher_id and new_teacher_id required for replace');
          // Remove old teacher
          const enrollments = await canvasFetch(
            `https://${cleanDomain}/api/v1/courses/${courseId}/enrollments?type[]=TeacherEnrollment&user_id=${teacher_id}&per_page=100`
          );
          for (const e of (enrollments || [])) {
            await canvasFetch(
              `https://${cleanDomain}/api/v1/courses/${courseId}/enrollments/${e.id}`,
              { method: 'DELETE', body: JSON.stringify({ task: 'conclude' }) }
            );
          }
          // Add new teacher
          await canvasFetch(
            `https://${cleanDomain}/api/v1/courses/${courseId}/enrollments`,
            {
              method: 'POST',
              body: JSON.stringify({
                enrollment: {
                  user_id: new_teacher_id,
                  type: 'TeacherEnrollment',
                  enrollment_state: 'active',
                  notify: false,
                }
              })
            }
          );
          results.push({ course_id: courseId, status: 'success', detail: `Replaced ${teacher_id} with ${new_teacher_id}` });

        } else if (action === 'move') {
          if (!subaccount_id) throw new Error('subaccount_id required for move');
          await canvasFetch(
            `https://${cleanDomain}/api/v1/courses/${courseId}`,
            {
              method: 'PUT',
              body: JSON.stringify({ course: { account_id: subaccount_id } })
            }
          );
          results.push({ course_id: courseId, status: 'success', detail: `Moved to account ${subaccount_id}` });

        } else {
          results.push({ course_id: courseId, status: 'error', detail: `Unknown action: ${action}` });
        }
      } catch (err) {
        console.error(`[bulkManage] ${action} course ${courseId} failed:`, err.message);
        results.push({ course_id: courseId, status: 'error', detail: err.message });
      }
      // Pace requests
      await new Promise(r => setTimeout(r, 200));
    }

    const succeeded = results.filter(r => r.status === 'success').length;
    const failed = results.filter(r => r.status === 'error').length;

    return Response.json({
      success: true,
      action,
      total: course_ids.length,
      succeeded,
      failed,
      results,
    });
  } catch (error) {
    console.error('[bulkManageCourses] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});