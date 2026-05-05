/**
 * Canvas Enrollment Sync Script
 * Reads the term planning and only fixes what's wrong.
 * Safe to re-run — skips enrollments that already exist.
 */

require('dotenv').config();
const https = require('https');

const DOMAIN = 'savinggraceeducationgroup.instructure.com';
const TOKEN  = process.env.CANVAS_API_TOKEN;

// ── Source of truth from Term 2 Planning PDF ─────────────────────────────────
const TEACHERS = {
  caitlin:  { id: 957,  name: 'Caitlin'  },
  sisipho:  { id: 924,  name: 'Sisipho'  },
  jacira:   { id: 929,  name: 'Jacira'   },
  carlayne: { id: 961,  name: 'Carlayne' },
};

// Grade 11 split — Jaydon's work redistributed
const GRADE11_ADD = [
  // Caitlin: Afrikaans FAL, Math Lit, History, Accounting
  { teacher: 'caitlin',  courses: [380, 675, 750, 1157, 829, 910] },
  // Sisipho: English HL, Geography, Hospitality, CAT
  { teacher: 'sisipho',  courses: [381, 767, 896, 908, 837, 839] },
  // Carlayne: Life Orientation, Business Studies, Tourism, Afrikaans Huistaal
  { teacher: 'carlayne', courses: [382, 849, 867, 747, 751, 833, 1010] },
  // Jacira: Mathematics, Economics, Physical Sciences, English FAL
  { teacher: 'jacira',   courses: [564, 569, 917, 749, 752, 756, 835] },
];

// Sisipho Special Needs Gr 8 — REMOVE (unassigned, Jaydon's)
const SISIPHO_REMOVE_GR8 = [
  520,521,522,523,524,525,526,527,528,529,
  1063,1058,1055,1061,1060,1059,1054,1062,1057,1056,
];

// Sisipho Special Needs Gr 9 — REMOVE + ADD to Jacira
const GR9_SPECIAL_NEEDS = [
  530,531,532,533,534,535,536,629,538,539,
  999,1006,998,1005,1004,1000,1003,1002,1008,997,
];

// ── Canvas API helpers ────────────────────────────────────────────────────────
function canvasRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: DOMAIN,
      path: `/api/v1${path}`,
      method,
      headers: {
        'Authorization': `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      rejectUnauthorized: false,
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// Check if teacher is already enrolled as teacher in a course
async function isEnrolled(courseId, userId) {
  const r = await canvasRequest('GET', `/courses/${courseId}/enrollments?user_id=${userId}&type[]=TeacherEnrollment&per_page=1`);
  return Array.isArray(r.body) && r.body.length > 0 ? r.body[0].id : null;
}

// Add teacher enrollment
async function addEnrollment(courseId, userId, courseName, teacherName) {
  const enrolled = await isEnrolled(courseId, userId);
  if (enrolled) {
    console.log(`  ✓ SKIP  [${courseId}] ${courseName} — ${teacherName} already enrolled`);
    return 'skipped';
  }
  const r = await canvasRequest('POST', `/courses/${courseId}/enrollments`, {
    enrollment: { user_id: userId, type: 'TeacherEnrollment', enrollment_state: 'active' }
  });
  if (r.status === 200 || r.status === 201) {
    console.log(`  ✅ ADD   [${courseId}] ${courseName} — ${teacherName}`);
    return 'added';
  }
  console.log(`  ❌ FAIL  [${courseId}] ${courseName} — ${teacherName} (${r.status})`);
  return 'failed';
}

// Remove teacher enrollment
async function removeEnrollment(courseId, userId, courseName, teacherName) {
  const enrollmentId = await isEnrolled(courseId, userId);
  if (!enrollmentId) {
    console.log(`  ✓ SKIP  [${courseId}] ${courseName} — ${teacherName} not enrolled`);
    return 'skipped';
  }
  const r = await canvasRequest('DELETE', `/courses/${courseId}/enrollments/${enrollmentId}?task=delete`);
  if (r.status === 200 || r.status === 204) {
    console.log(`  🗑  REM  [${courseId}] ${courseName} — ${teacherName}`);
    return 'removed';
  }
  console.log(`  ❌ FAIL  [${courseId}] ${courseName} — remove ${teacherName} (${r.status})`);
  return 'failed';
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const stats = { added: 0, removed: 0, skipped: 0, failed: 0 };

  // 1. ADD Grade 11 enrollments
  console.log('\n═══ STEP 1: ADD Grade 11 (Jaydon split) ═══');
  for (const { teacher, courses } of GRADE11_ADD) {
    const t = TEACHERS[teacher];
    console.log(`\n── ${t.name} ──`);
    for (const courseId of courses) {
      const r = await canvasRequest('GET', `/courses/${courseId}`);
      const name = r.body?.name || `Course ${courseId}`;
      const result = await addEnrollment(courseId, t.id, name, t.name);
      stats[result]++;
      await sleep(300);
    }
  }

  // 2. REMOVE Sisipho from Special Needs Gr 8
  console.log('\n═══ STEP 2: REMOVE Sisipho from Special Needs Gr 8 ═══');
  const sisipho = TEACHERS.sisipho;
  for (const courseId of SISIPHO_REMOVE_GR8) {
    const r = await canvasRequest('GET', `/courses/${courseId}`);
    const name = r.body?.name || `Course ${courseId}`;
    const result = await removeEnrollment(courseId, sisipho.id, name, sisipho.name);
    stats[result]++;
    await sleep(300);
  }

  // 3. REMOVE Sisipho from Special Needs Gr 9 + ADD Jacira
  console.log('\n═══ STEP 3: Special Needs Gr 9 — Sisipho → Jacira ═══');
  const jacira = TEACHERS.jacira;
  for (const courseId of GR9_SPECIAL_NEEDS) {
    const r = await canvasRequest('GET', `/courses/${courseId}`);
    const name = r.body?.name || `Course ${courseId}`;
    const rem = await removeEnrollment(courseId, sisipho.id, name, sisipho.name);
    stats[rem]++;
    await sleep(200);
    const add = await addEnrollment(courseId, jacira.id, name, jacira.name);
    stats[add]++;
    await sleep(300);
  }

  // Summary
  console.log('\n═══════════════════════════════════════');
  console.log('DONE');
  console.log(`  ✅ Added:   ${stats.added}`);
  console.log(`  🗑  Removed: ${stats.removed}`);
  console.log(`  ✓  Skipped: ${stats.skipped} (already correct)`);
  console.log(`  ❌ Failed:  ${stats.failed}`);
  console.log('═══════════════════════════════════════');
  console.log('\nNOTE: Dee\'s courses (Gr R-3, Cambridge Yr 1-2, IGCSE, Grade 11 Visual Arts/Life Sci/Consumer Studies)');
  console.log('      will be applied once you provide Dee\'s Canvas user ID.');
}

main().catch(console.error);
