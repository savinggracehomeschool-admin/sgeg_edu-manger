/**
 * Repairs the term_analytics CanvasCache entry.
 * For every CanvasStaffCourseSync record missing from term_analytics,
 * fetches the course_data_url JSON, detects term numbers, and updates the cache.
 * Uploads the full analytics as a file (large payload), stores the URL in data_json.
 *
 * Run via: cat scripts/repair_term_analytics.ts | npx base44 exec
 */

// ── Term detection (mirrors sync worker) ─────────────────────────────────────
function weekToTerm(w: number) {
  return w <= 7 ? 1 : w <= 16 ? 2 : w <= 23 ? 3 : 4;
}

function detectTermFromModule(name: string): number | null {
  if (!name) return null;
  const n = name.toLowerCase();
  const m1 = n.match(/(?:term|quarter|kwartaal|kw\.?)\s*[:\-–]?\s*(\d)/i);
  if (m1) { const t = parseInt(m1[1]); return t >= 1 && t <= 4 ? t : null; }
  const m2 = n.match(/(?:^|\s|[_\-\/])t\s*([1-4])(?:\s|[_\-\/WwKk]|$)/);
  if (m2) return parseInt(m2[1]);
  const m3 = n.match(/(?:weeks?|weke?|wk)\s*[:\-–]?\s*(\d+)/i) || n.match(/\bw(\d+)\b/i);
  if (m3) return weekToTerm(parseInt(m3[1]));
  const m4 = n.match(/(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)/i);
  if (m4) return weekToTerm(parseInt(m4[1]));
  const m5a = n.match(/^\s*(\d+)\s*[.\-:)]/);
  if (m5a) { const w = parseInt(m5a[1]); if (w >= 1 && w <= 30) return weekToTerm(w); }
  const m5b = n.match(/[.\-:\s](\d+)\s*$/);
  if (m5b) { const w = parseInt(m5b[1]); if (w >= 1 && w <= 30) return weekToTerm(w); }
  return null;
}

function detectWeekInTerm(name: string, termNum: number | null): number {
  if (!termNum || !name) return 0;
  const n = name.toLowerCase();
  const offsets: Record<number, number> = { 1: 0, 2: 7, 3: 16, 4: 23 };
  const hasExplicitTerm = /(?:term|quarter|kwartaal|kw\.?)\s*\d/i.test(n)
                       || /(?:^|\s|[_\-\/])t\s*[1-4](?:\s|[_\-\/WwKk]|$)/.test(n);
  const wm = n.match(/(?:weeks?|weke?|wk)\s*[:\-–]?\s*(\d+)/i) || n.match(/\bw(\d+)\b/i);
  if (wm) {
    const raw = parseInt(wm[1]);
    if (hasExplicitTerm || raw <= 10) return Math.max(1, raw);
    return raw - (offsets[termNum] || 0);
  }
  const seqKw = n.match(/(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)/i);
  if (seqKw) return parseInt(seqKw[1]) - (offsets[termNum] || 0);
  const leadNum = n.match(/^\s*(\d+)\s*[.\-:)]/);
  if (leadNum) { const raw = parseInt(leadNum[1]); if (raw >= 1 && raw <= 30) return raw - (offsets[termNum] || 0); }
  const trailNum = n.match(/[.\-:\s](\d+)\s*$/);
  if (trailNum) { const raw = parseInt(trailNum[1]); if (raw >= 1 && raw <= 30) return raw - (offsets[termNum] || 0); }
  return 0;
}

// ── Main ──────────────────────────────────────────────────────────────────────
const [allRows, cacheRows] = await Promise.all([
  base44.entities.CanvasStaffCourseSync.list('', 5000),
  base44.entities.CanvasCache.list('', 5000),
]);

const existing = cacheRows.find((r: any) => r.cache_key === 'term_analytics');

// Load existing analytics — handle URL or inline JSON
let analytics: Record<string, any> = {};
if (existing?.data_json) {
  if (existing.data_json.startsWith('http')) {
    const res = await fetch(existing.data_json);
    if (res.ok) analytics = await res.json();
  } else {
    try { analytics = JSON.parse(existing.data_json); } catch {}
  }
}

console.log('Existing analytics courses:', Object.keys(analytics).length);
console.log('Total sync rows:', allRows.length);

// Deduplicate: find unique courses missing from analytics
const seen = new Set<string>();
const toProcess: any[] = [];
for (const r of allRows) {
  const cid = String(r.course_id);
  if (seen.has(cid)) continue;
  seen.add(cid);
  if (!analytics[cid] && r.course_data_url) toProcess.push(r);
}
console.log('Courses missing from analytics:', toProcess.length);

let fixed = 0, failed = 0;
const CHUNK = 20;
for (let i = 0; i < toProcess.length; i += CHUNK) {
  const chunk = toProcess.slice(i, i + CHUNK);
  await Promise.all(chunk.map(async (r: any) => {
    try {
      const res = await fetch(r.course_data_url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const termBreakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      const weekBreakdown: Record<number, Record<number, number>> = {};
      for (const mod of data.modules || []) {
        const t = detectTermFromModule(mod.name);
        if (t && t >= 1 && t <= 4) {
          termBreakdown[t]++;
          const w = detectWeekInTerm(mod.name, t);
          if (w >= 1) {
            if (!weekBreakdown[t]) weekBreakdown[t] = {};
            weekBreakdown[t][w] = (weekBreakdown[t][w] || 0) + 1;
          }
        }
      }
      analytics[String(r.course_id)] = { term_breakdown: termBreakdown, week_breakdown: weekBreakdown };
      fixed++;
    } catch (err: any) {
      console.error(`Failed course ${r.course_id}:`, err.message);
      failed++;
    }
  }));
  console.log(`Progress: ${Math.min(i + CHUNK, toProcess.length)}/${toProcess.length}`);
  await new Promise(res => setTimeout(res, 200));
}

console.log(`\nProcessing complete. Fixed: ${fixed}, Failed: ${failed}`);
console.log('Total analytics courses:', Object.keys(analytics).length);

// Upload analytics JSON as file (too large for data_json direct storage)
const jsonStr = JSON.stringify(analytics);
console.log('Analytics JSON size:', jsonStr.length, 'bytes');

const file = new File([jsonStr], 'term_analytics.json', { type: 'application/json' });
const { file_url } = await base44.integrations.Core.UploadFile({ file });
console.log('Uploaded to:', file_url.substring(0, 80));

// Store URL in data_json — frontend detects "http" prefix and fetches
const payload = { cache_key: 'term_analytics', data_json: file_url, updated_at: new Date().toISOString() };
if (existing) {
  await base44.entities.CanvasCache.update(existing.id, payload);
} else {
  await base44.entities.CanvasCache.create(payload);
}
console.log('Cache updated.');

// Spot-check Jacira
const jaciraIds = allRows
  .filter((r: any) => String(r.staff_id) === '929')
  .map((r: any) => String(r.course_id));
const jaciraInAnalytics = jaciraIds.filter((id: string) => analytics[id]);
console.log(`\nJacira: ${jaciraInAnalytics.length}/${jaciraIds.length} courses now in analytics`);
jaciraInAnalytics.slice(0, 3).forEach((id: string) => {
  const a = analytics[id];
  const course = allRows.find((r: any) => String(r.course_id) === id);
  const tb = a.term_breakdown;
  console.log(`  ${course?.course_title?.substring(0, 40)}: T1=${tb[1]} T2=${tb[2]} T3=${tb[3]} T4=${tb[4]}`);
});
