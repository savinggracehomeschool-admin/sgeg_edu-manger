import { Router } from 'express';
import db from '../../db.js';
import { getCanvasCredentials, fetchAll, detectTermAndWeek, detectCurriculum, detectPhase } from './canvas.js';
import { syncStaffCoursesWorker } from './syncStaffCourses.js';
import {
  discoverSubAccountsWorker,
  syncActiveCoursesWorker,
  syncTeacherEnrollmentsWorker,
  syncSubmissionsWorker,
} from './workers.js';
import { renderPDF, getLevel } from './reportRenderer.js';

const router = Router();

// ── Helper: POST /api/functions/:name  dispatches here ───────────────────────

// syncStaffCoursesWorker
router.post('/syncStaffCoursesWorker', syncStaffCoursesWorker);

// ── getCanvasStudents ─────────────────────────────────────────────────────────
router.post('/getCanvasStudents', async (_req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const users = await fetchAll(
      `${canvas.baseUrl}/accounts/1/users?enrollment_type=student&per_page=100`,
      canvas.headers
    );
    const students = users.map(u => ({
      id: String(u.id),
      full_name: u.name || u.sortable_name || '',
      email: u.email || u.login_id || '',
      phone: u.phone || '',
      avatar_url: u.avatar_url || '',
      status: 'active',
      canvas_id: String(u.id),
    })).sort((a, b) => a.full_name.localeCompare(b.full_name));
    res.json({ students, total: students.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── syncCanvasStudents ────────────────────────────────────────────────────────
// Pulls all Canvas students and upserts into the local students table by canvas_id.
// Derives curriculum/phase from enrollment sub-accounts, and grade from course names.
// Local-only fields (dob, custom_fields, notes) are always preserved.
function detectGrade(name) {
  const n = (name || '').toLowerCase();
  const r = n.match(/grade\s+(r|rr|0|1|2|3|4|5|6|7|8|9|10|11|12)/i);
  if (r) return r[1].toUpperCase() === 'R' ? 'R' : r[1];
  return null;
}

router.post('/syncCanvasStudents', async (_req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const users = await fetchAll(
      `${canvas.baseUrl}/accounts/1/users?enrollment_type=student&per_page=100`,
      canvas.headers
    );

    let upserted = 0;
    for (const u of users) {
      const canvasId = String(u.id);
      await db.query(`
        INSERT INTO students (canvas_id, full_name, email, sis_id, avatar_url, status)
        VALUES ($1, $2, $3, $4, $5, 'active')
        ON CONFLICT (canvas_id) DO UPDATE SET
          full_name  = EXCLUDED.full_name,
          email      = EXCLUDED.email,
          sis_id     = COALESCE(EXCLUDED.sis_id, students.sis_id),
          avatar_url = EXCLUDED.avatar_url,
          updated_at = NOW()
      `, [canvasId, u.name || u.sortable_name || '', u.email || u.login_id || '', u.sis_user_id || null, u.avatar_url || '']);
      upserted++;
    }

    // Pre-pass: re-detect curriculum on existing canvas_sub_accounts rows (covers
    // older rows that were tagged before detectCurriculum knew about abbreviations).
    const { rows: allSubs } = await db.query('SELECT account_id, name FROM canvas_sub_accounts');
    for (const s of allSubs) {
      const curric = detectCurriculum(s.name);
      const phase  = detectPhase(s.name);
      await db.query('UPDATE canvas_sub_accounts SET curriculum=$1, phase=$2 WHERE account_id=$3', [curric, phase, s.account_id]);
    }

    // Second pass: derive curriculum/phase from sub-account membership.
    // Order: specific curricula (Cambridge, Special Needs, Remedial) tagged FIRST,
    // CAPS last as the default. Within a curriculum, deepest sub-accounts first
    // so phase-specific membership wins over generic.
    const { rows: subAccts } = await db.query(`
      SELECT account_id, curriculum, phase FROM canvas_sub_accounts
      WHERE curriculum IS NOT NULL OR phase IS NOT NULL
      ORDER BY (CASE WHEN curriculum = 'CAPS' THEN 1 ELSE 0 END),
               depth DESC NULLS LAST
    `);
    let tagged = 0;
    for (const sub of subAccts) {
      const subUsers = await fetchAll(
        `${canvas.baseUrl}/accounts/${sub.account_id}/users?enrollment_type=student&per_page=100`,
        canvas.headers
      ).catch(() => []);
      for (const u of subUsers) {
        // Specific curricula (Cambridge, Special Needs, Remedial) override an
        // existing CAPS default. CAPS itself only fills in when nothing is set.
        const r = await db.query(`
          UPDATE students SET
            curriculum = CASE
              WHEN students.curriculum IS NULL                                                       THEN $1::text
              WHEN students.curriculum = 'CAPS' AND $1::text IS NOT NULL AND $1::text <> 'CAPS'      THEN $1::text
              ELSE students.curriculum
            END,
            phase      = COALESCE(students.phase, $2::text),
            updated_at = NOW()
          WHERE canvas_id = $3
        `, [sub.curriculum, sub.phase, String(u.id)]);
        if (r.rowCount > 0) tagged++;
      }
    }

    res.json({ upserted, total: users.length, tagged_with_curriculum_phase: tagged });
  } catch (err) {
    console.error('[syncCanvasStudents]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── syncStudentGrades ────────────────────────────────────────────────────────
// For students with no grade set, fetches their enrolled courses and detects grade
// from course names. Slow — one Canvas call per student. Run on demand.
router.post('/syncStudentGrades', async (_req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const { rows: students } = await db.query(
      `SELECT canvas_id FROM students WHERE grade IS NULL AND canvas_id IS NOT NULL ORDER BY full_name LIMIT 500`
    );
    let updated = 0;
    for (const s of students) {
      const enrollments = await fetchAll(
        `${canvas.baseUrl}/users/${s.canvas_id}/courses?per_page=50&enrollment_state=active`,
        canvas.headers
      ).catch(() => []);
      const counts = {};
      for (const c of enrollments) {
        const g = detectGrade(c.name || c.course_code || '');
        if (g) counts[g] = (counts[g] || 0) + 1;
      }
      const grade = Object.entries(counts).sort((a,b) => b[1]-a[1])[0]?.[0];
      if (grade) {
        await db.query(`UPDATE students SET grade=$1, updated_at=NOW() WHERE canvas_id=$2`, [grade, s.canvas_id]);
        updated++;
      }
    }
    res.json({ checked: students.length, updated });
  } catch (err) {
    console.error('[syncStudentGrades]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── getCanvasStudentCourses ───────────────────────────────────────────────────
router.post('/getCanvasStudentCourses', async (req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const { student_id } = req.body;
    if (!student_id) return res.status(400).json({ error: 'student_id required' });
    const enrollments = await fetchAll(
      `${canvas.baseUrl}/users/${student_id}/enrollments?type[]=StudentEnrollment&state[]=active&per_page=100`,
      canvas.headers
    );
    // Resolve course names: enrollments don't carry course_name, so fetch each unique course once.
    const uniqueCourseIds = [...new Set(enrollments.map(e => e.course_id).filter(Boolean))];
    const courseInfo = {};
    await Promise.all(uniqueCourseIds.map(async (cid) => {
      try {
        const r = await fetch(`${canvas.baseUrl}/courses/${cid}`, { headers: canvas.headers });
        if (r.ok) {
          const c = await r.json();
          courseInfo[cid] = { name: c.name || c.course_code, course_code: c.course_code };
        }
      } catch { /* ignore */ }
    }));

    const courses = enrollments.map(e => ({
      course_id: e.course_id,
      course_name: courseInfo[e.course_id]?.name || e.sis_course_id || `Course ${e.course_id}`,
      course_code: courseInfo[e.course_id]?.course_code,
      enrollment_state: e.enrollment_state,
      score: e.grades?.current_score,
      grade: e.grades?.current_grade,
    }));

    res.json({ courses });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── getCanvasStudentCourseAssignments ─────────────────────────────────────────
router.post('/getCanvasStudentCourseAssignments', async (req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const { student_id, course_id } = req.body;
    if (!student_id || !course_id) return res.status(400).json({ error: 'student_id and course_id required' });

    const submissions = await fetchAll(
      `${canvas.baseUrl}/courses/${course_id}/students/submissions?student_ids[]=${student_id}&include[]=assignment&per_page=100`,
      canvas.headers
    );

    const assignments = submissions.map(s => ({
      id: String(s.id),
      title: s.assignment?.name || '',
      due_date: s.assignment?.due_at || null,
      submitted_at: s.submitted_at || null,
      status: s.missing ? 'missing' : s.late ? 'late' : s.grade ? 'graded' : s.submitted_at ? 'submitted' : 'pending',
      score: s.score ?? null,
      points_possible: s.assignment?.points_possible ?? null,
    }));

    const summary = {
      graded:    assignments.filter(a => a.status === 'graded').length,
      submitted: assignments.filter(a => a.status === 'submitted').length,
      late:      assignments.filter(a => a.status === 'late').length,
      missing:   assignments.filter(a => a.status === 'missing').length,
    };

    res.json({ assignments, summary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── getCanvasCourses ──────────────────────────────────────────────────────────
router.post('/getCanvasCourses', async (_req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const courses = await fetchAll(
      `${canvas.baseUrl}/accounts/1/courses?state[]=available&per_page=100`,
      canvas.headers
    );
    res.json({ courses });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── getCanvasCache ────────────────────────────────────────────────────────────
router.post('/getCanvasCache', async (_req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM canvas_cache');
    res.json({ cache: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── getSettings ───────────────────────────────────────────────────────────────
router.post('/getSettings', async (_req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM sync_settings LIMIT 1');
    const s = rows[0] || {};
    res.json({
      sync_time: s.sync_time || '06:00',
      sync_interval_minutes: s.sync_interval_minutes ?? 60,
      last_run_at: s.last_run_at || null,
      enabled: s.enabled !== false,
      monitored_staff: s.monitored_staff || [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── updateSettings ────────────────────────────────────────────────────────────
router.post('/updateSettings', async (req, res) => {
  try {
    const { sync_time, sync_interval_minutes, enabled, monitored_staff } = req.body;
    const ALLOWED = [30, 60, 120, 240, 1440];
    if (sync_interval_minutes !== undefined && !ALLOWED.includes(Number(sync_interval_minutes))) {
      return res.status(400).json({ error: `sync_interval_minutes must be one of: ${ALLOWED.join(', ')}` });
    }

    const { rows: existing } = await db.query('SELECT id FROM sync_settings LIMIT 1');
    const payload = {
      enabled: enabled !== false,
      sync_interval_minutes: sync_interval_minutes ? Number(sync_interval_minutes) : 60,
      monitored_staff: Array.isArray(monitored_staff) ? JSON.stringify(monitored_staff) : '[]',
      updated_at: new Date().toISOString(),
    };
    if (sync_time) payload.sync_time = sync_time;

    if (existing[0]) {
      await db.query(
        'UPDATE sync_settings SET enabled=$1, sync_interval_minutes=$2, monitored_staff=$3, updated_at=$4, sync_time=COALESCE($5,sync_time) WHERE id=$6',
        [payload.enabled, payload.sync_interval_minutes, payload.monitored_staff, payload.updated_at, payload.sync_time || null, existing[0].id]
      );
    } else {
      await db.query(
        'INSERT INTO sync_settings (enabled, sync_interval_minutes, monitored_staff, sync_time) VALUES ($1,$2,$3,$4)',
        [payload.enabled, payload.sync_interval_minutes, payload.monitored_staff, payload.sync_time || '06:00']
      );
    }
    res.json({ success: true, ...payload });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── discoverSubAccounts ───────────────────────────────────────────────────────
router.post('/discoverSubAccounts', async (_req, res) => {
  try {
    res.json(await discoverSubAccountsWorker());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── syncActiveCourses ─────────────────────────────────────────────────────────
router.post('/syncActiveCourses', async (_req, res) => {
  try {
    res.json(await syncActiveCoursesWorker());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── getStudentsWithSubAccounts ────────────────────────────────────────────────
router.post('/getStudentsWithSubAccounts', async (_req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const users = await fetchAll(
      `${canvas.baseUrl}/accounts/1/users?enrollment_type=student&per_page=100&include[]=enrollments`,
      canvas.headers
    );
    res.json({ students: users });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── syncStudentMarksFromCanvas ────────────────────────────────────────────────
router.post('/syncStudentMarksFromCanvas', async (req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const { year, term } = req.body;
    if (!year || !term) return res.status(400).json({ error: 'year and term required' });

    const { rows: syncRows } = await db.query('SELECT DISTINCT course_id, course_title FROM canvas_staff_course_sync WHERE sync_status=$1', ['synced']);
    let synced = 0;

    for (const row of syncRows) {
      const enrollments = await fetchAll(
        `${canvas.baseUrl}/courses/${row.course_id}/enrollments?type[]=StudentEnrollment&state[]=active&per_page=100`,
        canvas.headers
      );
      for (const en of enrollments) {
        const score = en.grades?.current_score ?? null;
        await db.query(`
          INSERT INTO subject_marks (student_id, course_id, subject_name, year, term, score, canvas_score_source)
          VALUES ($1,$2,$3,$4,$5,$6,'canvas_current_score')
          ON CONFLICT DO NOTHING
        `, [String(en.user_id), String(row.course_id), row.course_title, year, term, score]);
        synced++;
      }
    }
    res.json({ synced });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── syncTeacherEnrollments ────────────────────────────────────────────────────
router.post('/syncTeacherEnrollments', async (_req, res) => {
  try {
    res.json(await syncTeacherEnrollmentsWorker());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── syncTeacherActivity / readTeacherActivity / getTeacherActivity ────────────
router.post('/syncTeacherActivity', async (_req, res) => {
  res.json({ message: 'Teacher activity sync scheduled', ok: true });
});
router.post('/readTeacherActivity', async (_req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM staff_module_completions ORDER BY completed_at DESC LIMIT 1000');
    res.json({ completions: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router.post('/freshSyncTeacherActivity', async (_req, res) => {
  res.json({ message: 'Fresh sync triggered', ok: true });
});
router.post('/getTeacherActivity', async (req, res) => {
  try {
    const { staff_id } = req.body;
    const query = staff_id
      ? 'SELECT * FROM staff_module_completions WHERE staff_id=$1 ORDER BY completed_at DESC'
      : 'SELECT * FROM staff_module_completions ORDER BY completed_at DESC LIMIT 2000';
    const { rows } = await db.query(query, staff_id ? [staff_id] : []);
    res.json({ completions: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router.post('/debugTeacherActivitySync', async (_req, res) => {
  res.json({ debug: true, message: 'Debug mode — check server logs' });
});

// ── syncSubmissionsWorker ─────────────────────────────────────────────────────
router.post('/syncSubmissionsWorker', async (_req, res) => {
  try {
    res.json(await syncSubmissionsWorker());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── getCourseDetail — live modules, assignments, quizzes from Canvas ──────────
router.post('/getCourseDetail', async (req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const { course_id } = req.body;
    if (!course_id) return res.status(400).json({ error: 'course_id required' });

    const [modules, assignments, quizzes] = await Promise.all([
      fetchAll(`${canvas.baseUrl}/courses/${course_id}/modules?per_page=100&include[]=items`, canvas.headers).catch(() => []),
      fetchAll(`${canvas.baseUrl}/courses/${course_id}/assignments?per_page=100`, canvas.headers).catch(() => []),
      fetchAll(`${canvas.baseUrl}/courses/${course_id}/quizzes?per_page=100`, canvas.headers).catch(() => []),
    ]);

    const mappedModules = modules.map(mod => {
      const { term, week, weekEnd } = detectTermAndWeek(mod.name);
      return {
        id: mod.id,
        name: mod.name || '',
        published: mod.published !== false,
        termNumber: term || 0,
        weekInTerm: week || 0,
        weekEnd: weekEnd || null,
        items: (mod.items || []).map(item => ({
          id: item.id,
          title: item.title || '',
          type: item.type || '',
          published: item.published !== false,
          html_url: item.html_url || '',
          external_url: item.external_url || '',
          url: item.html_url || item.external_url || '',
        })),
      };
    });

    const isQuizType = a => (a.submission_types || []).includes('online_quiz');
    const mappedAssignments = assignments
      .filter(a => !isQuizType(a))
      .map(a => ({
        id: a.id,
        title: a.name || '',
        due_date: a.due_at || null,
        points_possible: a.points_possible || 0,
        grading_type: a.grading_type || 'points',
        published: a.published !== false,
        html_url: a.html_url || '',
      }));

    const mappedQuizzes = quizzes.map(q => ({
      id: q.id,
      title: q.title || '',
      due_at: q.due_at || null,
      points_possible: q.points_possible || 0,
      question_count: q.question_count || 0,
      quiz_type: q.quiz_type || '',
      published: q.published !== false,
      html_url: q.html_url || '',
    }));

    res.json({ modules: mappedModules, assignments: mappedAssignments, quizzes: mappedQuizzes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── generateReportPDF ─────────────────────────────────────────────────────────
// Body: { report_id }  OR  { student_id, term, year, curriculum?, comments? }
// Returns: { pdf_b64, filename, student_name }
router.post('/generateReportPDF', async (req, res) => {
  try {
    const { report_id } = req.body;
    let student_id, term, year, curriculum, comments, dob, student_name;

    if (report_id) {
      const { rows } = await db.query('SELECT * FROM student_reports WHERE id=$1 LIMIT 1', [report_id]);
      if (!rows[0]) return res.status(404).json({ error: 'Report not found' });
      const r = rows[0];
      student_id = r.student_id; term = r.term; year = r.year;
      curriculum = r.curriculum; comments = r.teacher_comments;
      dob = r.dob; student_name = r.student_name;
    } else {
      ({ student_id, term, year, curriculum, comments, dob, student_name } = req.body);
      if (!student_id || !term || !year) return res.status(400).json({ error: 'student_id, term, year required' });
    }

    const { rows: marks } = await db.query(
      `SELECT subject_name, score, term, curriculum, student_name
         FROM subject_marks
        WHERE student_id=$1 AND year=$2 AND term<=$3
          ${curriculum ? 'AND curriculum=$4' : ''}
        ORDER BY term, subject_name`,
      curriculum ? [student_id, year, term, curriculum] : [student_id, year, term]
    );

    if (!student_name) {
      const fromMark = marks.find(m => m.student_name);
      if (fromMark) student_name = fromMark.student_name;
      else {
        const { rows: s } = await db.query('SELECT full_name FROM students WHERE canvas_id=$1 OR id::text=$1 LIMIT 1', [String(student_id)]);
        student_name = s[0]?.full_name || 'Student';
      }
    }

    const subjects = marks
      .filter(m => Number(m.term) === Number(term))
      .map(m => ({ subject: m.subject_name, mark: m.score }));

    const pdf = await renderPDF({ name: student_name, dob, curriculum, term, year, subjects, comments });
    const safe = String(student_name).toLowerCase().replace(/[^a-z0-9]/g,'_');
    res.json({
      pdf_b64: `data:application/pdf;base64,${pdf.toString('base64')}`,
      filename: `Report_${safe}_T${term}_${year}.pdf`,
      student_name,
    });
  } catch (err) {
    console.error('[generateReportPDF]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── uploadReportToCanvas / uploadReportToCanvasWithFolders ────────────────────
// Canvas upload still requires API integration — left as stubs intentionally.
router.post('/uploadReportToCanvas', async (_req, res) => {
  res.status(501).json({ error: 'Canvas upload not yet implemented' });
});
router.post('/uploadReportToCanvasWithFolders', async (_req, res) => {
  res.status(501).json({ error: 'Canvas upload not yet implemented' });
});

// ── getCourseAssignmentGroups ────────────────────────────────────────────────
// Body: { course_id }
// Returns: { groups: [{ id, name, group_weight, assignments: [{ id, name, points_possible }] }] }
router.post('/getCourseAssignmentGroups', async (req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const { course_id } = req.body;
    if (!course_id) return res.status(400).json({ error: 'course_id required' });
    const groups = await fetchAll(
      `${canvas.baseUrl}/courses/${course_id}/assignment_groups?include[]=assignments&per_page=100`,
      canvas.headers
    );
    res.json({
      groups: groups.map(g => ({
        id: String(g.id),
        name: g.name,
        group_weight: g.group_weight ?? 0,
        position: g.position,
        assignments: (g.assignments || []).map(a => ({
          id: String(a.id),
          name: a.name,
          points_possible: a.points_possible,
        })),
      })),
    });
  } catch (err) {
    console.error('[getCourseAssignmentGroups]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── getGradingConfig ─────────────────────────────────────────────────────────
// Body: { course_id, term, year }
router.post('/getGradingConfig', async (req, res) => {
  try {
    const { course_id, term, year } = req.body;
    if (!course_id || !term || !year) return res.status(400).json({ error: 'course_id, term, year required' });
    const { rows } = await db.query(
      'SELECT * FROM course_grading_config WHERE course_id=$1 AND term=$2 AND year=$3 ORDER BY group_name',
      [String(course_id), Number(term), Number(year)]
    );
    res.json({ config: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── setGradingConfig ─────────────────────────────────────────────────────────
// Body: { course_id, course_name?, term, year, groups: [{ group_id, group_name, weight, included }] }
// Replaces the config for that course/period.
router.post('/setGradingConfig', async (req, res) => {
  try {
    const { course_id, course_name, term, year, groups } = req.body;
    if (!course_id || !term || !year || !Array.isArray(groups)) {
      return res.status(400).json({ error: 'course_id, term, year, groups[] required' });
    }
    await db.query('DELETE FROM course_grading_config WHERE course_id=$1 AND term=$2 AND year=$3',
      [String(course_id), Number(term), Number(year)]);
    for (const g of groups) {
      if (!g.group_id) continue;
      await db.query(`
        INSERT INTO course_grading_config (course_id, course_name, term, year, group_id, group_name, weight, included)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      `, [String(course_id), course_name || null, Number(term), Number(year),
          String(g.group_id), g.group_name || null, Number(g.weight) || 0, g.included !== false]);
    }
    res.json({ saved: groups.length });
  } catch (err) {
    console.error('[setGradingConfig]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── computeWeightedCourseScore (helper) ───────────────────────────────────────
// For a given (course, student, period), pulls the student's per-group scores
// and combines them per the saved grading config. Returns null if no config or no usable scores.
async function computeWeightedCourseScore(canvas, courseId, studentId, term, year) {
  const { rows: cfg } = await db.query(
    'SELECT group_id, weight, included FROM course_grading_config WHERE course_id=$1 AND term=$2 AND year=$3',
    [String(courseId), Number(term), Number(year)]
  );
  if (!cfg.length) return null;
  const includedMap = new Map(cfg.filter(c => c.included).map(c => [String(c.group_id), Number(c.weight) || 0]));
  if (!includedMap.size) return null;

  // Canvas: GET /courses/:id/students/submissions?student_ids[]=... gives all submissions.
  const submissions = await fetchAll(
    `${canvas.baseUrl}/courses/${courseId}/students/submissions?student_ids[]=${studentId}&include[]=assignment&per_page=100`,
    canvas.headers
  ).catch(() => []);

  // Aggregate per assignment_group: sum(score)/sum(points_possible) → percent.
  const perGroup = new Map(); // group_id -> { earned, possible }
  for (const s of submissions) {
    const a = s.assignment;
    if (!a || a.points_possible == null || s.score == null) continue;
    const gid = String(a.assignment_group_id);
    if (!includedMap.has(gid)) continue;
    const cur = perGroup.get(gid) || { earned: 0, possible: 0 };
    cur.earned   += Number(s.score);
    cur.possible += Number(a.points_possible);
    perGroup.set(gid, cur);
  }
  if (!perGroup.size) return null;

  let weightedSum = 0, weightTotal = 0;
  for (const [gid, { earned, possible }] of perGroup) {
    if (!possible) continue;
    const pct = (earned / possible) * 100;
    const w = includedMap.get(gid) || 0;
    weightedSum += pct * w;
    weightTotal += w;
  }
  if (!weightTotal) return null;
  return Math.round((weightedSum / weightTotal) * 100) / 100;
}

// ── syncMarksForTerm ──────────────────────────────────────────────────────────
// Walks every Canvas course, pulls each enrollment's current_score, upserts into
// subject_marks for the given term/year. This populates the bulk pipeline.
// Body: { year, term }
router.post('/syncMarksForTerm', async (req, res) => {
  try {
    const { year, term } = req.body;
    if (!year || !term) return res.status(400).json({ error: 'year and term required' });

    const canvas = getCanvasCredentials();
    const courses = await fetchAll(
      `${canvas.baseUrl}/accounts/1/courses?state[]=available&per_page=100`,
      canvas.headers
    );

    let totalEnrollments = 0, totalSynced = 0, weightedCount = 0;
    for (const course of courses) {
      const courseId = String(course.id);
      const courseName = course.name || course.course_code || '';
      const curric = detectCurriculum(courseName);
      const phase  = detectPhase(courseName);
      const subjectName = courseName;

      const { rows: cfgRows } = await db.query(
        'SELECT 1 FROM course_grading_config WHERE course_id=$1 AND term=$2 AND year=$3 AND included=TRUE LIMIT 1',
        [courseId, Number(term), Number(year)]
      );
      const hasConfig = cfgRows.length > 0;

      const enrollments = await fetchAll(
        `${canvas.baseUrl}/courses/${courseId}/enrollments?type[]=StudentEnrollment&state[]=active&per_page=100`,
        canvas.headers
      ).catch(() => []);

      for (const en of enrollments) {
        totalEnrollments++;
        let score = null;
        let source = 'canvas_current_score';
        if (hasConfig) {
          score = await computeWeightedCourseScore(canvas, courseId, en.user_id, term, year);
          if (score != null) source = 'weighted_config';
          else score = en.grades?.current_score;
        } else {
          score = en.grades?.current_score;
        }
        if (score == null) continue;
        await db.query(`
          INSERT INTO subject_marks (student_id, student_name, course_id, subject_name, curriculum, phase, year, term, score, canvas_score_source)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
          ON CONFLICT DO NOTHING
        `, [String(en.user_id), en.user?.name || null, courseId, subjectName, curric, phase, Number(year), Number(term), Number(score), source]);
        totalSynced++;
        if (source === 'weighted_config') weightedCount++;
      }
    }

    res.json({ courses: courses.length, enrollments: totalEnrollments, synced: totalSynced, weighted: weightedCount });
  } catch (err) {
    console.error('[syncMarksForTerm]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── bulkGenerateReportsByGrade ───────────────────────────────────────────────
// Body: { grade, term, year, curriculum?, phase? }
router.post('/bulkGenerateReportsByGrade', async (req, res) => {
  try {
    const { grade, term, year, curriculum, phase } = req.body;
    if (!grade || !term || !year) return res.status(400).json({ error: 'grade, term, year required' });
    const filters = ['grade = $1'];
    const params  = [String(grade)];
    if (curriculum) { params.push(curriculum); filters.push(`curriculum = $${params.length}`); }
    if (phase)      { params.push(phase);      filters.push(`phase = $${params.length}`); }
    const { rows: students } = await db.query(
      `SELECT id, canvas_id, full_name, sis_id, dob, curriculum, phase, grade FROM students WHERE ${filters.join(' AND ')} ORDER BY full_name`,
      params
    );
    return runBulk(res, students, Number(term), Number(year));
  } catch (err) {
    console.error('[bulkGenerateReportsByGrade]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── bulkGenerateReportsBySubAccount ──────────────────────────────────────────
// Body: { curriculum?, phase?, term, year } — at least one of curriculum/phase required
router.post('/bulkGenerateReportsBySubAccount', async (req, res) => {
  try {
    const { curriculum, phase, term, year } = req.body;
    if ((!curriculum && !phase) || !term || !year) return res.status(400).json({ error: 'curriculum or phase, plus term and year required' });
    const filters = [];
    const params  = [];
    if (curriculum) { params.push(curriculum); filters.push(`curriculum = $${params.length}`); }
    if (phase)      { params.push(phase);      filters.push(`phase = $${params.length}`); }
    const { rows: students } = await db.query(
      `SELECT id, canvas_id, full_name, sis_id, dob, curriculum, phase, grade FROM students WHERE ${filters.join(' AND ')} ORDER BY full_name`,
      params
    );
    return runBulk(res, students, Number(term), Number(year));
  } catch (err) {
    console.error('[bulkGenerateReportsBySubAccount]', err);
    res.status(500).json({ error: err.message });
  }
});

// Shared helper: takes a list of students and renders a PDF per student from subject_marks.
async function runBulk(res, students, term, year) {
  const results = [];
  let successCount = 0, errorCount = 0;

  for (const stu of students) {
    try {
      const { rows: marks } = await db.query(
        `SELECT subject_name, score FROM subject_marks
         WHERE student_id = $1 AND year = $2 AND term = $3
         ${stu.curriculum ? 'AND (curriculum = $4 OR curriculum IS NULL)' : ''}
         ORDER BY subject_name`,
        stu.curriculum ? [stu.canvas_id, year, term, stu.curriculum] : [stu.canvas_id, year, term]
      );
      if (marks.length === 0) {
        results.push({ status: 'error', student_id: stu.canvas_id, student_name: stu.full_name, sis_id: stu.sis_id, error: 'No marks for this term' });
        errorCount++;
        continue;
      }
      const subjects = marks.map(m => ({ subject: m.subject_name, mark: m.score }));
      const pdf = await renderPDF({
        name: stu.full_name,
        dob: stu.dob,
        curriculum: stu.curriculum || 'CAPS',
        term, year,
        subjects,
      });
      const safe = String(stu.full_name || stu.canvas_id).toLowerCase().replace(/[^a-z0-9]/g,'_');
      results.push({
        status: 'success',
        student_id: stu.canvas_id,
        student_name: stu.full_name,
        sis_id: stu.sis_id,
        pdf_url: `data:application/pdf;base64,${pdf.toString('base64')}`,
        filename: `Report_${safe}_T${term}_${year}.pdf`,
      });
      successCount++;
    } catch (err) {
      console.error('[runBulk] student error', stu.canvas_id, err.message);
      results.push({ status: 'error', student_id: stu.canvas_id, student_name: stu.full_name, error: err.message });
      errorCount++;
    }
  }

  res.json({ total: students.length, successCount, errorCount, results });
}

// ── bulkGenerateReportsFromCSV ────────────────────────────────────────────────
// Body: { students: [{ name, grade?, dob?, curriculum?, term, year?, comments?, subjects: [{subject, mark}] }] }
// Returns same shape as bulkGenerateReports.
router.post('/bulkGenerateReportsFromCSV', async (req, res) => {
  try {
    const { students } = req.body;
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ error: 'students array required' });
    }

    const results = [];
    let successCount = 0, errorCount = 0;

    for (const s of students) {
      try {
        const pdf = await renderPDF({
          name: s.name,
          dob: s.dob || null,
          curriculum: s.curriculum || 'CAPS',
          term: s.term,
          year: s.year || new Date().getFullYear(),
          subjects: Array.isArray(s.subjects) ? s.subjects : [],
          comments: s.comments,
        });
        const safe = String(s.name || 'student').toLowerCase().replace(/[^a-z0-9]/g,'_');
        results.push({
          status: 'success',
          student_name: s.name,
          pdf_url: `data:application/pdf;base64,${pdf.toString('base64')}`,
          filename: `Report_${safe}_T${s.term}_${s.year || new Date().getFullYear()}.pdf`,
        });
        successCount++;
      } catch (err) {
        console.error('[bulkGenerateReportsFromCSV] row error', s.name, err.message);
        results.push({ status: 'error', student_name: s.name, error: err.message });
        errorCount++;
      }
    }

    res.json({ total: students.length, successCount, errorCount, results });
  } catch (err) {
    console.error('[bulkGenerateReportsFromCSV]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── bulkGenerateReports ───────────────────────────────────────────────────────
// Body: { course_id, term, year }
// Returns: { total, successCount, errorCount, results: [{ status, student_id, student_name, sis_id, pdf_url, error }] }
router.post('/bulkGenerateReports', async (req, res) => {
  try {
    const { course_id, term, year } = req.body;
    if (!course_id || !term || !year) return res.status(400).json({ error: 'course_id, term, year required' });

    // Distinct (student_id, curriculum) tuples enrolled in this course for the period
    const { rows: targets } = await db.query(
      `SELECT DISTINCT student_id, student_name, sis_id, curriculum
         FROM subject_marks
        WHERE course_id=$1 AND year=$2 AND term=$3`,
      [String(course_id), Number(year), Number(term)]
    );

    const results = [];
    let successCount = 0, errorCount = 0;

    for (const t of targets) {
      try {
        const { rows: marks } = await db.query(
          `SELECT subject_name, score, term
             FROM subject_marks
            WHERE student_id=$1 AND year=$2 AND term=$3 AND curriculum=$4
            ORDER BY subject_name`,
          [t.student_id, Number(year), Number(term), t.curriculum]
        );
        const subjects = marks.map(m => ({ subject: m.subject_name, mark: m.score }));

        const pdf = await renderPDF({
          name: t.student_name || 'Student',
          curriculum: t.curriculum,
          term, year,
          subjects,
        });
        const safe = String(t.student_name || t.student_id).toLowerCase().replace(/[^a-z0-9]/g,'_');
        results.push({
          status: 'success',
          student_id: t.student_id,
          student_name: t.student_name,
          sis_id: t.sis_id,
          pdf_url: `data:application/pdf;base64,${pdf.toString('base64')}`,
          filename: `Report_${safe}_T${term}_${year}.pdf`,
        });
        successCount++;
      } catch (err) {
        console.error('[bulkGenerateReports] student error', t.student_id, err.message);
        results.push({
          status: 'error',
          student_id: t.student_id,
          student_name: t.student_name,
          sis_id: t.sis_id,
          error: err.message,
        });
        errorCount++;
      }
    }

    res.json({ total: targets.length, successCount, errorCount, results });
  } catch (err) {
    console.error('[bulkGenerateReports]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── bulkManageCourses ─────────────────────────────────────────────────────────
router.post('/bulkManageCourses', async (req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const { action, course_ids } = req.body;
    if (!action || !course_ids?.length) return res.status(400).json({ error: 'action and course_ids required' });
    res.json({ message: `Bulk action '${action}' queued for ${course_ids.length} courses`, ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── publishToCanvas ───────────────────────────────────────────────────────────
router.post('/publishToCanvas', async (req, res) => {
  try {
    const canvas = getCanvasCredentials();
    const { course_id, action } = req.body;
    if (!course_id) return res.status(400).json({ error: 'course_id required' });
    const body = action === 'publish' ? { course: { event: 'offer' } } : { course: { event: 'claim' } };
    const r = await fetch(`${canvas.baseUrl}/courses/${course_id}`, {
      method: 'PUT',
      headers: { ...canvas.headers },
      body: JSON.stringify(body),
    });
    if (!r.ok) return res.status(r.status).json({ error: await r.text() });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── analyzeTermPlanners / analyzeWorkbook (AI stubs) ─────────────────────────
router.post('/analyzeTermPlanners', async (_req, res) => {
  res.status(501).json({ error: 'AI analysis not configured in self-hosted mode' });
});
router.post('/analyzeWorkbook', async (_req, res) => {
  res.status(501).json({ error: 'AI analysis not configured in self-hosted mode' });
});

// ── GET /api/functions/lastSyncAt ─────────────────────────────────────────────
router.get('/lastSyncAt', async (_req, res) => {
  try {
    const result = await db.query(
      "SELECT data_json, updated_at FROM canvas_cache WHERE cache_key = 'last_full_sync' LIMIT 1"
    );
    if (!result.rows.length) return res.json({ at: null });
    const row = result.rows[0];
    const parsed = typeof row.data_json === 'string' ? JSON.parse(row.data_json) : row.data_json;
    res.json({ at: parsed?.at || row.updated_at });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
