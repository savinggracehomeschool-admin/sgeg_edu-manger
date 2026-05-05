import { Router } from 'express';
import pool from '../db.js';

const router = Router();

// Maps Base44 PascalCase entity names to Postgres table names
const TABLE_MAP = {
  Student:                  'students',
  Staff:                    'staff',
  Course:                   'courses',
  Enrollment:               'enrollments',
  Assignment:               'assignments',
  Quiz:                     'quizzes',
  Notification:             'notifications',
  CanvasSubAccount:         'canvas_sub_accounts',
  CanvasActiveCourses:      'canvas_active_courses',
  CanvasCache:              'canvas_cache',
  CanvasCourseTeacher:      'canvas_course_teachers',
  CanvasStaffCourseSync:    'canvas_staff_course_sync',
  CanvasSubmissionsCache:   'canvas_submissions_cache',
  PageVisibilitySettings:   'page_visibility_settings',
  StaffAssignmentCompletion:'staff_assignment_completions',
  StaffModuleCompletion:    'staff_module_completions',
  StaffQuizCompletion:      'staff_quiz_completions',
  StudentReport:            'student_reports',
  SubjectMark:              'subject_marks',
  SyncSettings:             'sync_settings',
};

function resolveTable(entityName) {
  // Accept both PascalCase entity names and direct table names
  return TABLE_MAP[entityName] || entityName.toLowerCase();
}

// Safely quoted column — only allow word chars
function safeCol(col) {
  if (!/^\w+$/.test(col)) throw new Error(`Invalid column: ${col}`);
  return `"${col}"`;
}

// GET /api/entities/:entity  — list (with optional limit)
router.get('/:entity', async (req, res) => {
  try {
    const table = resolveTable(req.params.entity);
    const limit = Math.min(parseInt(req.query.limit) || 1000, 10000);
    const { rows } = await pool.query(`SELECT * FROM ${table} ORDER BY created_at DESC LIMIT $1`, [limit]);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/entities/:entity/:id  — get one by id
router.get('/:entity/:id', async (req, res) => {
  try {
    const table = resolveTable(req.params.entity);
    const { rows } = await pool.query(`SELECT * FROM ${table} WHERE id = $1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/entities/:entity/filter  — filter by field values
router.post('/:entity/filter', async (req, res) => {
  try {
    const table = resolveTable(req.params.entity);
    const fields = req.body || {};
    const keys = Object.keys(fields);
    if (keys.length === 0) {
      const { rows } = await pool.query(`SELECT * FROM ${table} ORDER BY created_at DESC LIMIT 1000`);
      return res.json(rows);
    }
    const conditions = keys.map((k, i) => `${safeCol(k)} = $${i + 1}`).join(' AND ');
    const values = keys.map(k => fields[k]);
    const { rows } = await pool.query(`SELECT * FROM ${table} WHERE ${conditions} ORDER BY created_at DESC`, values);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/entities/:entity  — create
router.post('/:entity', async (req, res) => {
  try {
    const table = resolveTable(req.params.entity);
    const data = req.body || {};
    // Remove id if provided (let DB generate it)
    delete data.id;
    data.updated_at = new Date().toISOString();

    const keys = Object.keys(data);
    if (keys.length === 0) return res.status(400).json({ error: 'No data provided' });

    const cols = keys.map(k => safeCol(k)).join(', ');
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
    const values = keys.map(k => {
      const v = data[k];
      return (typeof v === 'object' && v !== null) ? JSON.stringify(v) : v;
    });

    const { rows } = await pool.query(
      `INSERT INTO ${table} (${cols}) VALUES (${placeholders}) RETURNING *`,
      values
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/entities/:entity/:id  — update
router.put('/:entity/:id', async (req, res) => {
  try {
    const table = resolveTable(req.params.entity);
    const data = { ...req.body };
    delete data.id;
    data.updated_at = new Date().toISOString();

    const keys = Object.keys(data);
    if (keys.length === 0) return res.status(400).json({ error: 'No data provided' });

    const sets = keys.map((k, i) => `${safeCol(k)} = $${i + 1}`).join(', ');
    const values = keys.map(k => {
      const v = data[k];
      return (typeof v === 'object' && v !== null) ? JSON.stringify(v) : v;
    });
    values.push(req.params.id);

    const { rows } = await pool.query(
      `UPDATE ${table} SET ${sets} WHERE id = $${keys.length + 1} RETURNING *`,
      values
    );
    if (!rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/entities/:entity/:id  — delete
router.delete('/:entity/:id', async (req, res) => {
  try {
    const table = resolveTable(req.params.entity);
    await pool.query(`DELETE FROM ${table} WHERE id = $1`, [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
