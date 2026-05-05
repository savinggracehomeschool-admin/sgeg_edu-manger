import db from '../../db.js';
import { getCanvasCredentials, fetchAll, pool, detectPhase, detectCurriculum, detectTermAndWeek, aiDetectTermAndWeekBatch } from './canvas.js';
function isLanguageCourse(title) {
  const t = (title || '').toLowerCase();
  return ['english','afrikaans','isizulu','isixhosa','setswana','sesotho',
          'sepedi','xitsonga','siswati','tshivenda','isindebele','home language',
          'first additional language','second additional language','language','literature']
    .some(x => t.includes(x));
}

// ── Canvas data fetcher ───────────────────────────────────────────────────────
async function getCourseModules(canvas, courseId) {
  try {
    const modules = await fetchAll(
      `${canvas.baseUrl}/courses/${courseId}/modules?per_page=100&include[]=items`,
      canvas.headers
    );
    return modules;
  } catch {
    return [];
  }
}

// ── Main sync handler ─────────────────────────────────────────────────────────
export async function syncStaffCoursesWorker(req, res) {
  try {
    const canvas = getCanvasCredentials();

    // Get monitored staff from settings
    const settingsRes = await db.query('SELECT monitored_staff FROM sync_settings LIMIT 1');
    const settingsRow = settingsRes.rows[0];
    let STAFF_IDS = [];

    if (settingsRow?.monitored_staff) {
      try {
        const parsed = typeof settingsRow.monitored_staff === 'string'
          ? JSON.parse(settingsRow.monitored_staff)
          : settingsRow.monitored_staff;
        STAFF_IDS = parsed.map(s => String(s.canvasId || s.canvas_id || s.id)).filter(Boolean);
      } catch (e) {
        return res.status(400).json({ error: 'monitored_staff JSON is malformed — check Settings.' });
      }
    }

    if (STAFF_IDS.length === 0) {
      return res.status(400).json({ error: 'No staff configured. Add monitored staff in Settings before syncing.' });
    }

    let synced = 0;
    const errors = [];
    const termAnalytics = {};

    // Build sub-account map
    const subAccountsRes = await db.query('SELECT account_id, name, parent_account_id FROM canvas_sub_accounts');
    const subAccountMap = {};
    for (const row of subAccountsRes.rows) {
      subAccountMap[String(row.account_id)] = row;
    }

    // Pre-load course name cache from canvas_active_courses (populated by syncActiveCourses step)
    const courseNameRes = await db.query("SELECT course_id, course_name, sub_account_id FROM canvas_active_courses WHERE course_name != ''");
    const courseNameCache = new Map(courseNameRes.rows.map(r => [String(r.course_id), r]));

    await pool(STAFF_IDS, 3, async (staffId) => {
      try {
        // Fetch staff user info
        const userRes = await fetch(`${canvas.baseUrl}/users/${staffId}/profile`, { headers: canvas.headers });
        if (!userRes.ok) {
          errors.push(`Staff ${staffId}: ${userRes.status}`);
          return;
        }
        const userProfile = await userRes.json();

        // Fetch enrollments for this staff member
        const enrollments = await fetchAll(
          `${canvas.baseUrl}/users/${staffId}/enrollments?type[]=TeacherEnrollment&type[]=DesignerEnrollment&type[]=TaEnrollment&per_page=100&state[]=active`,
          canvas.headers
        );

        await pool(enrollments, 4, async (enrollment) => {
          try {
            const courseId = String(enrollment.course_id);
            const syncKey = `${staffId}-${courseId}`;

            // Fetch course details; fall back to canvas_active_courses cache if API fails
            const courseRes = await fetch(`${canvas.baseUrl}/courses/${courseId}?include[]=account`, { headers: canvas.headers });
            let course;
            if (courseRes.ok) {
              course = await courseRes.json();
            } else {
              const cached = courseNameCache.get(courseId);
              if (cached?.course_name) {
                course = { name: cached.course_name, account_id: cached.sub_account_id, course_code: '', html_url: '' };
              } else {
                errors.push(`Course ${courseId}: HTTP ${courseRes.status}`);
                return;
              }
            }

            const subAccountId = String(course.account_id || '');
            const subAccount = subAccountMap[subAccountId];
            const parentAccount = subAccount?.parent_account_id
              ? subAccountMap[String(subAccount.parent_account_id)]
              : null;

            const curriculum = detectCurriculum(subAccount?.name || course.name || '');
            const phase = detectPhase(subAccount?.name || course.name || '') || 'Other';

            // Fetch modules for term/week breakdown
            const modules = await getCourseModules(canvas, courseId);
            const termBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0 };
            const weekBreakdown = {};
            let modulesWithContent = 0;
            let total_assignments = 0;
            let total_quizzes = 0;

            // First pass: regex detection
            const regexResults = new Map();
            const needsAI = [];
            for (const mod of modules) {
              const result = detectTermAndWeek(mod.name);
              regexResults.set(mod.name, result);
              if (result.term === null && result.week === null) {
                needsAI.push(mod.name);
              }
            }

            // AI fallback for unmatched module names (batched, one API call)
            const aiResults = await aiDetectTermAndWeekBatch(needsAI);

            for (const mod of modules) {
              if (mod.items_count > 0 || (mod.items && mod.items.length > 0)) {
                modulesWithContent++;
              }
              if (Array.isArray(mod.items)) {
                for (const item of mod.items) {
                  if (item.type === 'Assignment') total_assignments++;
                  else if (item.type === 'Quiz') total_quizzes++;
                }
              }
              // Use AI result if regex returned nothing
              const detected = regexResults.get(mod.name);
              const { term, week: weekInTerm, weekEnd } =
                (detected.term === null && detected.week === null && aiResults.has(mod.name))
                  ? aiResults.get(mod.name)
                  : detected;

              if (term && term >= 1 && term <= 4) {
                termBreakdown[term] = (termBreakdown[term] || 0) + 1;
                if (weekInTerm) {
                  if (!weekBreakdown[term]) weekBreakdown[term] = {};
                  // For combined weeks (e.g. "Week 1 & 2"), count every week in range
                  const last = weekEnd || weekInTerm;
                  for (let w = weekInTerm; w <= last; w++) {
                    weekBreakdown[term][w] = (weekBreakdown[term][w] || 0) + 1;
                  }
                }
              }
            }

            // Store per-course analytics
            termAnalytics[courseId] = {
              term_breakdown: termBreakdown,
              week_breakdown: weekBreakdown,
            };

            const payload = {
              sync_key: syncKey,
              staff_id: String(staffId),
              staff_name: userProfile.name || '',
              staff_email: userProfile.primary_email || userProfile.login_id || '',
              staff_avatar_url: userProfile.avatar_url || '',
              course_id: courseId,
              course_title: course.name || '',
              course_code: course.course_code || '',
              course_html_url: course.html_url || '',
              sub_account_id: subAccountId,
              sub_account_name: subAccount?.name || '',
              parent_account_name: parentAccount?.name || '',
              enrollment_type: enrollment.type || 'TeacherEnrollment',
              phase,
              curriculum,
              is_language: isLanguageCourse(course.name || ''),
              is_foundation_phase: phase === 'Foundation Phase',
              total_modules: modules.length,
              modules_with_content: modulesWithContent,
              total_assignments,
              total_quizzes,
              term_breakdown: JSON.stringify(termBreakdown),
              week_breakdown: JSON.stringify(weekBreakdown),
              sync_status: 'synced',
              last_synced_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };

            await db.query(`
              INSERT INTO canvas_staff_course_sync (
                sync_key, staff_id, staff_name, staff_email, staff_avatar_url,
                course_id, course_title, course_code, course_html_url,
                sub_account_id, sub_account_name, parent_account_name,
                enrollment_type, phase, curriculum, is_language, is_foundation_phase,
                total_modules, modules_with_content, total_assignments, total_quizzes,
                term_breakdown, week_breakdown,
                sync_status, last_synced_at, updated_at
              ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26
              )
              ON CONFLICT (sync_key) DO UPDATE SET
                staff_name=EXCLUDED.staff_name, staff_email=EXCLUDED.staff_email,
                staff_avatar_url=EXCLUDED.staff_avatar_url,
                course_title=EXCLUDED.course_title, course_code=EXCLUDED.course_code,
                sub_account_name=EXCLUDED.sub_account_name,
                parent_account_name=EXCLUDED.parent_account_name,
                phase=EXCLUDED.phase, curriculum=EXCLUDED.curriculum,
                is_language=EXCLUDED.is_language, is_foundation_phase=EXCLUDED.is_foundation_phase,
                total_modules=EXCLUDED.total_modules, modules_with_content=EXCLUDED.modules_with_content,
                total_assignments=EXCLUDED.total_assignments, total_quizzes=EXCLUDED.total_quizzes,
                term_breakdown=EXCLUDED.term_breakdown, week_breakdown=EXCLUDED.week_breakdown,
                sync_status=EXCLUDED.sync_status, last_synced_at=EXCLUDED.last_synced_at,
                updated_at=EXCLUDED.updated_at
            `, [
              payload.sync_key, payload.staff_id, payload.staff_name, payload.staff_email,
              payload.staff_avatar_url, payload.course_id, payload.course_title, payload.course_code,
              payload.course_html_url, payload.sub_account_id, payload.sub_account_name,
              payload.parent_account_name, payload.enrollment_type, payload.phase, payload.curriculum,
              payload.is_language, payload.is_foundation_phase, payload.total_modules,
              payload.modules_with_content, payload.total_assignments, payload.total_quizzes,
              payload.term_breakdown, payload.week_breakdown,
              payload.sync_status, payload.last_synced_at, payload.updated_at
            ]);

            synced++;
          } catch (err) {
            errors.push(`Course ${enrollment.course_id}: ${err.message}`);
          }
        });
      } catch (err) {
        errors.push(`Staff ${staffId}: ${err.message}`);
      }
    });

    // Save term analytics to cache
    if (Object.keys(termAnalytics).length > 0) {
      await db.query(`
        INSERT INTO canvas_cache (cache_key, data_json, updated_at)
        VALUES ('term_analytics', $1, NOW())
        ON CONFLICT (cache_key) DO UPDATE SET data_json=EXCLUDED.data_json, updated_at=NOW()
      `, [JSON.stringify(termAnalytics)]);
    }

    // Record server-side last sync timestamp
    await db.query(`
      INSERT INTO canvas_cache (cache_key, data_json, updated_at)
      VALUES ('last_full_sync', $1, NOW())
      ON CONFLICT (cache_key) DO UPDATE SET data_json=EXCLUDED.data_json, updated_at=NOW()
    `, [JSON.stringify({ at: new Date().toISOString(), synced })]);

    // Update last_run_at in sync_settings
    await db.query(`
      UPDATE sync_settings SET last_run_at = NOW() WHERE id = (SELECT id FROM sync_settings LIMIT 1)
    `);

    res.json({ done: true, synced, errors: errors.slice(0, 10), pending: 0 });
  } catch (err) {
    console.error('[syncStaffCourses]', err);
    res.status(500).json({ error: err.message });
  }
}
