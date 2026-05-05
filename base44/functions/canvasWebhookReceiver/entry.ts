import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// ── Signature validation ─────────────────────────────────────────────────────
async function verifySignature(secret: string, body: string, signature: string): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']
    );
    const sigBytes = Uint8Array.from(atob(signature), c => c.charCodeAt(0));
    return await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(body));
  } catch {
    return false;
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const extractCurriculumPhase = (courseName: string) => {
  const lower = (courseName || '').toLowerCase();
  let curriculum = 'Other', phase = 'Other';
  if (lower.includes('cambridge')) { curriculum = 'Cambridge'; phase = 'Cambridge'; }
  else if (lower.includes('caps')) {
    curriculum = 'CAPS';
    if (lower.includes('foundation')) phase = 'Foundation Phase';
    else if (lower.includes('intermediate')) phase = 'Intermediate Phase';
    else if (lower.includes('senior')) phase = 'Senior Phase';
    else if (lower.includes('fet')) phase = 'FET';
    else phase = 'CAPS';
  } else if (lower.includes('remedial')) { curriculum = 'Remedial'; phase = 'Remedial CAPS'; }
  else if (lower.includes('special needs')) { curriculum = 'Special Needs'; phase = 'Special Needs'; }
  return { curriculum, phase };
};

// ── Event handlers ───────────────────────────────────────────────────────────

async function handleSubmission(base44: any, data: any) {
  const sub = data.submission || data;
  if (!sub?.id) return { skipped: true };

  const status = sub.workflow_state === 'unsubmitted' ? 'missing'
    : sub.late ? 'late'
    : sub.workflow_state === 'submitted' ? 'ungraded'
    : null;

  if (!status) return { skipped: true };

  const submissionId = String(sub.id);
  const payload = {
    submission_id: submissionId,
    course_id: String(sub.course_id || ''),
    student_id: String(sub.user_id || ''),
    assignment_id: String(sub.assignment_id || ''),
    status,
    due_date: sub.cached_due_date || null,
    submitted_at: sub.submitted_at || null,
    score: sub.score ?? null,
    points_possible: sub.assignment?.points_possible ?? null,
    quiz_id: sub.assignment?.quiz_id ? String(sub.assignment.quiz_id) : null,
    canvas_url: sub.preview_url || null,
  };

  const existing = await base44.asServiceRole.entities.CanvasSubmissionsCache.filter({ submission_id: submissionId });
  if (existing?.length > 0) {
    await base44.asServiceRole.entities.CanvasSubmissionsCache.update(existing[0].id, payload);
    return { action: 'updated', submission_id: submissionId };
  } else {
    await base44.asServiceRole.entities.CanvasSubmissionsCache.create(payload);
    return { action: 'created', submission_id: submissionId };
  }
}

async function handleCourse(base44: any, data: any) {
  const course = data.course || data;
  if (!course?.id) return { skipped: true };

  const courseId = String(course.id);
  const payload = {
    course_id: courseId,
    course_name: course.name || '',
    term_id: String(course.enrollment_term_id || ''),
    sub_account_id: String(course.account_id || ''),
  };

  const existing = await base44.asServiceRole.entities.CanvasActiveCourses.filter({ course_id: courseId });
  if (existing?.length > 0) {
    await base44.asServiceRole.entities.CanvasActiveCourses.update(existing[0].id, payload);
    return { action: 'updated', course_id: courseId };
  } else {
    await base44.asServiceRole.entities.CanvasActiveCourses.create({ ...payload, last_synced_at: null });
    return { action: 'created', course_id: courseId };
  }
}

async function handleEnrollment(base44: any, data: any) {
  const enrollment = data.enrollment || data;
  if (!enrollment?.id) return { skipped: true };

  const teacherRoles = ['TeacherEnrollment', 'TaEnrollment', 'DesignerEnrollment'];
  if (!teacherRoles.includes(enrollment.type)) return { skipped: true };

  const enrollmentKey = `${enrollment.course_id}_${enrollment.user_id}`;
  const roleMap: Record<string, string> = { TeacherEnrollment: 'teacher', TaEnrollment: 'ta', DesignerEnrollment: 'designer' };

  const courseRec = await base44.asServiceRole.entities.CanvasActiveCourses.filter({ course_id: String(enrollment.course_id) });
  const courseName = courseRec?.[0]?.course_name || '';
  const { curriculum, phase } = extractCurriculumPhase(courseName);

  const payload = {
    enrollment_key: enrollmentKey,
    course_id: String(enrollment.course_id || ''),
    course_name: courseName,
    user_id: String(enrollment.user_id || ''),
    user_name: enrollment.user?.name || '',
    user_email: enrollment.user?.primary_email || '',
    role: roleMap[enrollment.type] || 'teacher',
    curriculum,
    phase,
  };

  const existing = await base44.asServiceRole.entities.CanvasCourseTeacher.filter({ enrollment_key: enrollmentKey });
  if (existing?.length > 0) {
    await base44.asServiceRole.entities.CanvasCourseTeacher.update(existing[0].id, payload);
    return { action: 'updated', enrollment_key: enrollmentKey };
  } else {
    await base44.asServiceRole.entities.CanvasCourseTeacher.create(payload);
    return { action: 'created', enrollment_key: enrollmentKey };
  }
}

async function handleEnrollmentDeleted(base44: any, data: any) {
  const enrollment = data.enrollment || data;
  if (!enrollment?.id) return { skipped: true };

  const enrollmentKey = `${enrollment.course_id}_${enrollment.user_id}`;
  const existing = await base44.asServiceRole.entities.CanvasCourseTeacher.filter({ enrollment_key: enrollmentKey });
  for (const rec of existing || []) {
    await base44.asServiceRole.entities.CanvasCourseTeacher.delete(rec.id);
  }
  return { action: 'deleted', enrollment_key: enrollmentKey };
}

// ── Main handler ─────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  // Canvas sends POST — anything else is not a webhook
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const rawBody = await req.text();
  const webhookSecret = Deno.env.get('CANVAS_WEBHOOK_SECRET');

  // Validate signature if secret is configured
  if (webhookSecret) {
    const signature = req.headers.get('X-Canvas-Signature') || req.headers.get('x-canvas-signature') || '';
    if (!signature) {
      return Response.json({ error: 'Missing signature' }, { status: 401 });
    }
    const valid = await verifySignature(webhookSecret, rawBody, signature);
    if (!valid) {
      return Response.json({ error: 'Invalid signature' }, { status: 401 });
    }
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  // Canvas puts event type in header OR body field
  const eventType = req.headers.get('X-Canvas-Event')
    || req.headers.get('x-canvas-event')
    || payload.event_type
    || payload.type
    || '';

  const data = payload.data || payload.body || payload;

  try {
    const base44 = createClientFromRequest(req);
    let result: any = { event: eventType, skipped: true };

    switch (eventType) {
      case 'submission_created':
      case 'submission_updated':
        result = await handleSubmission(base44, data);
        break;

      case 'grade_changed':
        result = await handleSubmission(base44, data);
        break;

      case 'course_created':
      case 'course_updated':
        result = await handleCourse(base44, data);
        break;

      case 'enrollment_created':
      case 'enrollment_updated':
        result = await handleEnrollment(base44, data);
        break;

      case 'enrollment_concluded':
      case 'enrollment_deleted':
        result = await handleEnrollmentDeleted(base44, data);
        break;

      default:
        // Unknown event — acknowledge but take no action
        result = { event: eventType, skipped: true, reason: 'unhandled event type' };
    }

    return Response.json({ success: true, event: eventType, result }, { status: 200 });
  } catch (error) {
    console.error('[canvasWebhookReceiver] Error:', error.message);
    // Return 200 so Canvas doesn't endlessly retry — log the error internally
    return Response.json({ success: false, event: eventType, error: error.message }, { status: 200 });
  }
});
