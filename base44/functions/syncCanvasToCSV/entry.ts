import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// --- Canvas pagination helper ---
async function fetchAll(url, headers) {
  let results = [];
  let nextUrl = url;
  while (nextUrl) {
    const res = await fetch(nextUrl, { headers });
    if (!res.ok) break;
    const data = await res.json();
    if (!Array.isArray(data)) break;
    results = results.concat(data);
    const link = res.headers.get('Link');
    const match = link && link.match(/<([^>]+)>;\s*rel="next"/);
    nextUrl = match ? match[1] : null;
  }
  return results;
}

async function upsertCache(base44, key, records) {
  // Upload JSON as a file and store the URL
  const jsonStr = JSON.stringify(records);
  const file = new File([jsonStr], `${key}.json`, { type: 'application/json' });
  const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file });

  const existing = await base44.asServiceRole.entities.CanvasCache.filter({ cache_key: key });
  const payload = { cache_key: key, data_json: file_url, updated_at: new Date().toISOString() };
  if (existing && existing.length > 0) {
    await base44.asServiceRole.entities.CanvasCache.update(existing[0].id, payload);
  } else {
    await base44.asServiceRole.entities.CanvasCache.create(payload);
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Allow scheduled calls (no user) OR authenticated admin users
    try {
      const user = await base44.auth.me();
      if (user && user.role !== 'admin') {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }
    } catch {
      // No user session — assume scheduled invocation
    }

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    // ── 1. Students ──────────────────────────────────────────────────────────
    const rawStudents = await fetchAll(
      `https://${cleanDomain}/api/v1/accounts/1/users?enrollment_type=student&per_page=100&include[]=email&include[]=sis_user_id`,
      headers
    );
    const students = rawStudents.map(u => ({
      id: String(u.id),
      full_name: u.name || u.sortable_name || '',
      email: u.email || u.login_id || '',
      avatar_url: u.avatar_url || '',
      sis_id: u.sis_user_id || null,
      status: 'active',
    }));
    students.sort((a, b) => a.full_name.localeCompare(b.full_name));
    await upsertCache(base44, 'students', students);

    // ── 2. Courses ───────────────────────────────────────────────────────────
    const subAccRes = await fetch(`https://${cleanDomain}/api/v1/accounts/1/sub_accounts?recursive=true&per_page=100`, { headers });
    const subAccounts = subAccRes.ok ? await subAccRes.json() : [];
    const accountIds = [1, ...subAccounts.map(a => a.id)];

    let allCourses = [];
    for (const accountId of accountIds) {
      const cs = await fetchAll(
        `https://${cleanDomain}/api/v1/accounts/${accountId}/courses?per_page=100&include[]=teachers&state[]=available&state[]=completed`,
        headers
      );
      allCourses = allCourses.concat(cs);
    }
    const seenCourses = new Set();
    const courses = allCourses
      .filter(c => { if (seenCourses.has(c.id)) return false; seenCourses.add(c.id); return true; })
      .map(c => ({
        id: String(c.id),
        title: c.name || '',
        description: c.public_description || '',
        instructor: c.teachers?.map(t => t.display_name).join('; ') || '',
        status: c.workflow_state === 'available' ? 'active' : c.workflow_state === 'completed' ? 'completed' : 'archived',
        start_date: c.start_at ? c.start_at.split('T')[0] : '',
        end_date: c.end_at ? c.end_at.split('T')[0] : '',
        course_code: c.course_code || '',
      }));
    await upsertCache(base44, 'courses', courses);

    // ── 3. Staff ─────────────────────────────────────────────────────────────
    let rawStaff = [];
    for (const role of ['teacher', 'ta', 'designer', 'observer']) {
      const data = await fetchAll(
        `https://${cleanDomain}/api/v1/accounts/1/users?enrollment_type=${role}&per_page=100`,
        headers
      );
      rawStaff = rawStaff.concat(data);
    }
    const seenStaff = new Set();
    const staff = rawStaff
      .filter(u => { if (seenStaff.has(u.id)) return false; seenStaff.add(u.id); return true; })
      .map(u => ({
        id: String(u.id),
        full_name: u.name || u.sortable_name || '',
        email: u.email || u.login_id || '',
        avatar_url: u.avatar_url || '',
      }));
    staff.sort((a, b) => a.full_name.localeCompare(b.full_name));
    await upsertCache(base44, 'staff', staff);

    // ── 4. Assignment Alerts (missing, ungraded, late) ───────────────────────
    const missing = [];
    const ungraded = [];
    const late = [];

    const courseNameMap = {};
    courses.forEach(c => { courseNameMap[c.id] = c.title; });

    // Process each student individually — same strategy as getCanvasStudentCourseAssignments
    await Promise.all(students.map(async (student) => {
      const enrollments = await fetchAll(
        `https://${cleanDomain}/api/v1/users/${student.id}/enrollments?type[]=StudentEnrollment&state[]=active&per_page=100`,
        headers
      );
      const courseIds = [...new Set(enrollments.filter(e => e.course_id).map(e => String(e.course_id)))];

      await Promise.all(courseIds.map(async (courseId) => {
        const courseName = courseNameMap[courseId] || `Course ${courseId}`;

        // Fetch assignments AND submissions in parallel — identical to getCanvasStudentCourseAssignments
        const [assignments, submissions] = await Promise.all([
          fetchAll(`https://${cleanDomain}/api/v1/courses/${courseId}/assignments?per_page=100`, headers),
          fetchAll(`https://${cleanDomain}/api/v1/courses/${courseId}/students/submissions?student_ids[]=${student.id}&per_page=100&include[]=submission_comments`, headers),
        ]);

        // Build submission map keyed by assignment_id — same as getCanvasStudentCourseAssignments
        const submissionMap = {};
        submissions.forEach(s => { submissionMap[String(s.assignment_id)] = s; });

        assignments.forEach(a => {
          // Skip ungraded-type assignments (they don't require grading)
          if (a.grading_type === 'not_graded') return;
          // Skip assignments with no submission requirement
          if (a.submission_types && a.submission_types.length === 1 && a.submission_types[0] === 'not_graded') return;

          const sub = submissionMap[String(a.id)];
          const dueAt = a.due_at ? new Date(a.due_at) : null;
          const submittedAt = sub?.submitted_at ? new Date(sub.submitted_at) : null;
          const workflowState = sub?.workflow_state || 'unsubmitted';

          // Skip excused assignments
          if (sub?.excused) return;

          // If already graded, never show in notifications regardless of lateness
          if (workflowState === 'graded') return;

          let itemStatus;
          if (!sub || workflowState === 'unsubmitted' || !submittedAt) {
            itemStatus = 'not_submitted';
          } else if (workflowState === 'submitted' || workflowState === 'pending_review') {
            itemStatus = (dueAt && submittedAt > dueAt) ? 'submitted_late' : 'submitted_ungraded';
          } else {
            itemStatus = 'not_submitted';
          }

          const base = {
            assignment_title: a.name || 'Untitled',
            student_name: student.full_name,
            student_id: student.id,
            course_name: courseName,
            course_id: courseId,
            due_date: a.due_at || '',
            submitted_at: sub?.submitted_at || '',
            score: sub?.score ?? null,
            points_possible: a.points_possible ?? null,
          };

          // All three categories go to "missing" (actionable items)
          if (itemStatus === 'not_submitted') {
            missing.push({ ...base, id: `missing-${courseId}-${a.id}-${student.id}`, status: 'missing' });
          } else if (itemStatus === 'submitted_ungraded') {
            ungraded.push({ ...base, id: `ungraded-${courseId}-${a.id}-${student.id}`, status: 'ungraded' });
          } else if (itemStatus === 'submitted_late') {
            late.push({ ...base, id: `late-${courseId}-${a.id}-${student.id}`, status: 'late' });
          }
        });
      }));
    }));

    await upsertCache(base44, 'missing', missing);
    await upsertCache(base44, 'ungraded', ungraded);
    await upsertCache(base44, 'late', late);

    return Response.json({
      success: true,
      counts: { students: students.length, courses: courses.length, staff: staff.length, missing: missing.length, ungraded: ungraded.length, late: late.length },
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});