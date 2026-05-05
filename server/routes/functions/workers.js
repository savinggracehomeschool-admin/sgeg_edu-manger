import db from '../../db.js';
import { getCanvasCredentials, fetchAll, detectPhase, detectCurriculum } from './canvas.js';

// ── Step 1: Discover and classify all Canvas sub-accounts ────────────────────
export async function discoverSubAccountsWorker() {
  const canvas = getCanvasCredentials();
  const accounts = await fetchAll(
    `${canvas.baseUrl}/accounts/1/sub_accounts?recursive=true&per_page=100`,
    canvas.headers
  );
  const byId = new Map(accounts.map(a => [String(a.id), a]));

  for (const acc of accounts) {
    const curriculum = detectCurriculum(acc.name) || null;
    const phase = detectPhase(acc.name) || null;

    let depth = 1;
    let cur = byId.get(String(acc.parent_account_id));
    while (cur) { depth++; cur = byId.get(String(cur.parent_account_id)); }

    const pathParts = [acc.name];
    cur = byId.get(String(acc.parent_account_id));
    while (cur) { pathParts.unshift(cur.name); cur = byId.get(String(cur.parent_account_id)); }

    await db.query(`
      INSERT INTO canvas_sub_accounts (account_id, parent_account_id, name, curriculum, phase, depth, path)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (account_id) DO UPDATE SET
        name=EXCLUDED.name, parent_account_id=EXCLUDED.parent_account_id,
        curriculum=EXCLUDED.curriculum, phase=EXCLUDED.phase,
        depth=EXCLUDED.depth, path=EXCLUDED.path, updated_at=NOW()
    `, [String(acc.id), String(acc.parent_account_id || ''), acc.name || '',
        curriculum, phase, depth, pathParts.join(' > ')]);
  }
  return { discovered: accounts.length };
}

// ── Step 2: Populate canvas_active_courses with real course names ─────────────
export async function syncActiveCoursesWorker() {
  const canvas = getCanvasCredentials();
  const courses = await fetchAll(
    `${canvas.baseUrl}/accounts/1/courses?state[]=available&per_page=100`,
    canvas.headers
  );
  for (const course of courses) {
    await db.query(`
      INSERT INTO canvas_active_courses (course_id, course_name, term_id, sub_account_id, last_synced_at, sync_status)
      VALUES ($1,$2,$3,$4,NOW(),'synced')
      ON CONFLICT (course_id) DO UPDATE SET
        course_name=EXCLUDED.course_name, sub_account_id=EXCLUDED.sub_account_id,
        last_synced_at=NOW(), updated_at=NOW()
    `, [String(course.id), course.name || '',
        String(course.enrollment_term_id || ''), String(course.account_id || '')]);
  }
  return { synced: courses.length };
}

// ── Step 4: Sync teacher/TA enrollments with full course metadata ─────────────
export async function syncTeacherEnrollmentsWorker() {
  const canvas = getCanvasCredentials();
  const { rows: syncRows } = await db.query(
    `SELECT DISTINCT course_id, course_title, curriculum, phase, sub_account_id
     FROM canvas_staff_course_sync WHERE sync_status=$1`,
    ['synced']
  );
  let synced = 0;
  for (const row of syncRows) {
    const enrollments = await fetchAll(
      `${canvas.baseUrl}/courses/${row.course_id}/enrollments?type[]=TeacherEnrollment&type[]=TaEnrollment&per_page=100&include[]=user`,
      canvas.headers
    );
    for (const en of enrollments) {
      const key = `${en.user_id}-${row.course_id}`;
      await db.query(`
        INSERT INTO canvas_course_teachers
          (enrollment_key, course_id, course_name, sub_account_id, curriculum, phase,
           user_id, user_name, user_email, role, last_synced_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
        ON CONFLICT (enrollment_key) DO UPDATE SET
          user_name=EXCLUDED.user_name, user_email=EXCLUDED.user_email,
          course_name=EXCLUDED.course_name, curriculum=EXCLUDED.curriculum,
          phase=EXCLUDED.phase, last_synced_at=NOW(), updated_at=NOW()
      `, [key, String(row.course_id), row.course_title || '',
          String(row.sub_account_id || ''), row.curriculum || '', row.phase || '',
          String(en.user_id), en.user?.name || '', en.user?.login_id || '',
          en.type || 'TeacherEnrollment']);
      synced++;
    }
  }
  return { synced };
}

// ── Step 5: Sync all student submissions with student names ───────────────────
export async function syncSubmissionsWorker() {
  const canvas = getCanvasCredentials();
  const { rows: syncRows } = await db.query(
    `SELECT DISTINCT course_id, course_title, curriculum, phase
     FROM canvas_staff_course_sync WHERE sync_status=$1`,
    ['synced']
  );
  let synced = 0;
  for (const row of syncRows) {
    const submissions = await fetchAll(
      `${canvas.baseUrl}/courses/${row.course_id}/students/submissions?student_ids[]=all&include[]=assignment&include[]=user&per_page=100`,
      canvas.headers
    );
    for (const s of submissions) {
      if (!s.assignment) continue;
      const status = s.missing ? 'missing'
        : s.late ? 'late'
        : s.score != null ? 'graded'
        : s.submitted_at ? 'submitted'
        : 'ungraded';
      const studentName = s.user?.name || s.user?.display_name || s.user?.short_name || '';
      await db.query(`
        INSERT INTO canvas_submissions_cache
          (submission_id, course_id, student_id, student_name, assignment_id, assignment_title,
           course_name, curriculum, phase, status, due_date, submitted_at, score, points_possible, canvas_url)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        ON CONFLICT (submission_id) DO UPDATE SET
          student_name=EXCLUDED.student_name, status=EXCLUDED.status,
          score=EXCLUDED.score, submitted_at=EXCLUDED.submitted_at,
          course_name=EXCLUDED.course_name, updated_at=NOW()
      `, [
        String(s.id), String(row.course_id), String(s.user_id),
        studentName, String(s.assignment_id), s.assignment?.name || '',
        row.course_title || '', row.curriculum || '', row.phase || '',
        status,
        s.assignment?.due_at || null, s.submitted_at || null,
        s.score ?? null, s.assignment?.points_possible ?? null,
        s.preview_url || ''
      ]);
      synced++;
    }
  }
  return { synced, done: true };
}
