/**
 * Add Dee (Canvas user 211) to all her courses:
 * - Kayleigh's former courses: CAPS Gr R-3, Cambridge Yr 1-2, Special Needs Gr R-3 (all streams)
 * - Grade 11: Visual Arts, Life Sciences, Consumer Studies (CAPS + KABV)
 * Safe to re-run — skips courses where Dee is already enrolled.
 */

require('dotenv').config();
const https = require('https');

const DOMAIN  = 'savinggraceeducationgroup.instructure.com';
const TOKEN   = process.env.CANVAS_API_TOKEN;
const DEE_ID  = 211;

// Kayleigh's former courses (Gr R-3 all streams + Cambridge Yr 1-2 + IGCSE)
const KAYLEIGH_COURSES = [
  "1068","1107","1066",                          // Cambridge Year 2
  "373","374","375","376",                        // CAPS Grade 1
  "652","653","654","655",                        // CAPS Grade 2
  "386","387","388","389",                        // CAPS Grade 3
  "210","211","209",                              // CAPS Grade R
  "1197","1212","1203","1210","1217","1215",      // IGCSE set A
  "1195","1164","2086",                           // IGCSE set B
  "1126","1128","1127","1124",                    // KABV Graad 1
  "677","682","678","680",                        // KABV Graad 2
  "679","684","690","692",                        // KABV Graad 3
  "673","674","671",                              // KABV Graad R
  "445","446","447","448",                        // Remedial CAPS Grade 1
  "656","659","658","657",                        // Remedial CAPS Grade 2
  "820","821","822","823",                        // Remedial CAPS Grade 3
  "647","648","646",                              // Remedial CAPS Grade R
  "899","1129","1134","1131",                     // Remediërende KABV Graad 1
  "699","700","701","702",                        // Remediërende KABV Graad 3
  "635","638","637","636",                        // Special Needs CAPS Grade 1
  "481","482","483","1459",                       // Special Needs CAPS Grade 2
  "485","486","487","488",                        // Special Needs CAPS Grade 3
  "651","650","649",                              // Special Needs CAPS Grade R
  "601","602","600",                              // Special Needs Curriculum Grade 1
  "608","610","613",                              // Special Needs Curriculum Grade 2
  "622","781","621",                              // Special Needs Curriculum Grade 3
  "2094","2095","2097",                           // Special Needs Curriculum Grade R
  "640",                                          // Spesiale Behoeftes KABV Graad 1
  "1351","1358","1353","1355",                    // Spesiale Behoeftes KABV Graad 2
  "693","694","695","696",                        // Spesiale Behoeftes KABV Graad 3
  "1558","1559","1555","1557",                    // Spesiale Behoeftes Kurrikulum Graad 1
  "1026","1024","1025",                           // Spesiale Behoeftes Kurrikulum Graad 3
  "1078","1080","1079",                           // Spesiale Behoeftes Kurrikulum Graad R
].map(Number);

// Grade 11 — Visual Arts, Life Sciences, Consumer Studies (CAPS + KABV)
const GRADE11_COURSES = [573, 930, 938, 758, 757, 755];

const ALL_COURSES = [...KAYLEIGH_COURSES, ...GRADE11_COURSES];

// ── Canvas helpers ─────────────────────────────────────────────────────────
function canvasRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: DOMAIN,
      path: `/api/v1${path}`,
      method,
      headers: { 'Authorization': `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      rejectUnauthorized: false,
    };
    const req = https.request(opts, res => {
      let d = ''; res.on('data', c => d += c);
      res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(d) }); } catch { resolve({ status: res.statusCode, body: d }); } });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function isEnrolled(courseId, userId) {
  const r = await canvasRequest('GET', `/courses/${courseId}/enrollments?user_id=${userId}&type[]=TeacherEnrollment&per_page=1`);
  return Array.isArray(r.body) && r.body.length > 0;
}

async function addEnrollment(courseId, userId, courseName) {
  const enrolled = await isEnrolled(courseId, userId);
  if (enrolled) { console.log(`  ✓ SKIP  [${courseId}] ${courseName}`); return 'skipped'; }
  const r = await canvasRequest('POST', `/courses/${courseId}/enrollments`, {
    enrollment: { user_id: userId, type: 'TeacherEnrollment', enrollment_state: 'active' }
  });
  if (r.status === 200 || r.status === 201) { console.log(`  ✅ ADD   [${courseId}] ${courseName}`); return 'added'; }
  console.log(`  ❌ FAIL  [${courseId}] ${courseName} (${r.status})`); return 'failed';
}

// ── Main ──────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\nAdding Dee (user ${DEE_ID}) to ${ALL_COURSES.length} courses...\n`);
  const stats = { added: 0, skipped: 0, failed: 0 };

  console.log('═══ Kayleigh\'s former courses (Gr R-3, Cambridge Yr 1-2, IGCSE) ═══');
  for (const courseId of KAYLEIGH_COURSES) {
    const r = await canvasRequest('GET', `/courses/${courseId}`);
    const name = r.body?.name || `Course ${courseId}`;
    const result = await addEnrollment(courseId, DEE_ID, name);
    stats[result]++;
    await sleep(250);
  }

  console.log('\n═══ Grade 11 — Visual Arts, Life Sciences, Consumer Studies ═══');
  for (const courseId of GRADE11_COURSES) {
    const r = await canvasRequest('GET', `/courses/${courseId}`);
    const name = r.body?.name || `Course ${courseId}`;
    const result = await addEnrollment(courseId, DEE_ID, name);
    stats[result]++;
    await sleep(250);
  }

  console.log('\n═══════════════════════════════════════');
  console.log('DONE');
  console.log(`  ✅ Added:   ${stats.added}`);
  console.log(`  ✓  Skipped: ${stats.skipped} (already enrolled)`);
  console.log(`  ❌ Failed:  ${stats.failed}`);
  console.log('═══════════════════════════════════════');
}

main().catch(console.error);
