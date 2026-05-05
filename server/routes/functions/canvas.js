// Shared Canvas API utilities for all function handlers
import Anthropic from '@anthropic-ai/sdk';

export function getCanvasCredentials() {
  const domain = process.env.CANVAS_DOMAIN;
  const token = process.env.CANVAS_API_TOKEN;
  if (!domain || !token) throw new Error('Canvas credentials not configured');
  const host = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return {
    host,
    baseUrl: `https://${host}/api/v1`,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  };
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function canvasFetch(url, headers, retries = 4) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, { headers });
    if (res.status !== 429 && res.status !== 503) return res;
    if (i === retries) return res;
    await sleep(2000 * Math.pow(2, i));
  }
}

function parseNext(link) {
  if (!link) return null;
  const m = link.match(/<([^>]+)>;\s*rel="next"/);
  return m ? m[1] : null;
}

export async function fetchAll(url, headers, maxPages = 50) {
  const out = [];
  let next = url;
  let page = 0;
  while (next && page < maxPages) {
    const res = await canvasFetch(next, headers);
    if (!res.ok) { console.warn(`[canvas] ${res.status} — ${next}`); break; }
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) break;
    out.push(...data);
    next = parseNext(res.headers.get('Link'));
    page++;
  }
  return out;
}

function weekToTerm(w) { return w <= 7 ? 1 : w <= 16 ? 2 : w <= 23 ? 3 : 4; }
function weekToWithin(w, term) {
  const offsets = { 1: 0, 2: 7, 3: 16, 4: 23 };
  return Math.max(1, w - (offsets[term] || 0));
}
/**
 * Parse a full Canvas module name string and return { term, week, weekEnd }.
 * weekEnd is set when weeks are combined (e.g. "Week 1 & 2" → week=1, weekEnd=2).
 * Callers should iterate week..weekEnd to count all covered weeks.
 *
 * Priority (most → least specific):
 *  0. Combined/range week ("Week 1 & 2", "Week 4-5", "Week 3 en 4") — checked first
 *  1. Explicit term keyword + explicit week keyword in same string
 *  2. Explicit term keyword only  → week from any number ≤ 9 in string
 *  3. Explicit week keyword only  → N≤9 = within-term; N>9 = cumulative
 *  4. T-code shorthand "T2" / "T2W3"
 *  5. Sequence label (Module/Unit/Lesson N) → cumulative mapping
 *  6. Bare leading/trailing ordinal → cumulative mapping
 *
 * Both term and week can be null if nothing is found.
 */
export function detectTermAndWeek(name) {
  const n = (name || '').toLowerCase();

  const TERM_RE  = /(?:term|quarter|kwartaal|kw\.?)\s*[:\-–]?\s*([1-4])/i;
  // Combined weeks: "Week 1 & 2", "Week 4 and 5", "Week 3 en 4" (Afrikaans),
  //                 "Week 1-2", "Week 1 – 2", "Week 4 tot 5" (Afrikaans "tot"=to)
  const RANGE_RE = /(?:weke?|weeks?|wk\.?)\s*[:\-–]?\s*(\d{1,2})\s*(?:&|and\b|en\b|tot\b|\-|–|,)\s*(\d{1,2})/i;
  const WEEK_RE  = /(?:weke?|weeks?|wk\.?)\s*[:\-–]?\s*(\d{1,2})/i;
  const TCODE_RE = /(?:^|\s|[_\-\/])t([1-4])(?:w(\d{1,2}))?(?:\s|[_\-\/]|$)/i;
  const SEQ_RE   = /(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)/i;

  const termM  = n.match(TERM_RE);
  const rangeM = n.match(RANGE_RE);  // check range BEFORE single-week
  const weekM  = rangeM ? null : n.match(WEEK_RE); // skip single if range matched

  // Pass 0 — combined/range weeks (language courses: "Week 1 & 2")
  if (rangeM) {
    const w1 = parseInt(rangeM[1]);
    const w2 = parseInt(rangeM[2]);
    const week    = Math.min(w1, w2, 9);
    const weekEnd = Math.min(Math.max(w1, w2), 9);
    const term = termM ? parseInt(termM[1]) : null;
    return { term, week, weekEnd };
  }

  // Pass 1 — explicit term + explicit week together (most reliable)
  if (termM && weekM) {
    const term = parseInt(termM[1]);
    const w    = parseInt(weekM[1]);
    return { term, week: Math.min(w, 9), weekEnd: null };
  }

  // Pass 2 — explicit term keyword only.
  // Only assign a week if a number is directly adjacent to the term keyword
  // (e.g. "Kwartaal 2: 3", "Term 2-3"). Stray numbers like the "4" in
  // "Grade 4 Maths Term 2 Planner" must NOT become a week number.
  if (termM) {
    const term = parseInt(termM[1]);
    const adjacent = n.match(
      /(?:term|quarter|kwartaal|kw\.?)\s*[:\-–]?\s*[1-4]\s*[:\-–,]\s*([1-9])\b/i
    );
    return { term, week: adjacent ? parseInt(adjacent[1]) : null, weekEnd: null };
  }

  // Pass 3 — explicit week keyword only
  if (weekM) {
    const w = parseInt(weekM[1]);
    if (w <= 9) return { term: null, week: w, weekEnd: null };
    const term = weekToTerm(w);
    return { term, week: weekToWithin(w, term), weekEnd: null };
  }

  // Pass 4 — T-code shorthand "T2", "T2W3"
  const tc = n.match(TCODE_RE);
  if (tc) {
    return { term: parseInt(tc[1]), week: tc[2] ? parseInt(tc[2]) : null, weekEnd: null };
  }

  // Pass 5 — sequence label (Module 8, Lesson 12 …) → cumulative mapping
  const seqM = n.match(SEQ_RE);
  if (seqM) {
    const w = parseInt(seqM[1]);
    const term = weekToTerm(w);
    return { term, week: weekToWithin(w, term), weekEnd: null };
  }

  // Pass 6 — bare leading ordinal "3. Algebra"
  const leadM = n.match(/^\s*(\d+)\s*[.\-:)]/);
  if (leadM) {
    const w = parseInt(leadM[1]);
    if (w >= 1 && w <= 30) { const term = weekToTerm(w); return { term, week: weekToWithin(w, term), weekEnd: null }; }
  }

  // Pass 7 — bare trailing ordinal "Algebra 3"
  const trailM = n.match(/[.\-:\s](\d+)\s*$/);
  if (trailM) {
    const w = parseInt(trailM[1]);
    if (w >= 1 && w <= 30) { const term = weekToTerm(w); return { term, week: weekToWithin(w, term), weekEnd: null }; }
  }

  return { term: null, week: null, weekEnd: null };
}

/**
 * AI fallback: batches module names that regex could not classify and asks
 * Claude to extract { term, week, weekEnd } from the raw string.
 * Only called for names where detectTermAndWeek returns term=null AND week=null.
 * Handles any language (English/Afrikaans/mixed) or unusual formatting.
 *
 * Returns a Map<name, {term,week,weekEnd}> for the batch.
 */
export async function aiDetectTermAndWeekBatch(names) {
  if (!process.env.ANTHROPIC_API_KEY || !names.length) return new Map();
  const client = new Anthropic();

  const prompt = `You are parsing Canvas LMS module names for a South African school.
Extract term (1-4) and week (1-9 within that term) from each module name.
School has 4 terms per year; each term has at most 9 weeks.
Some names are in English, Afrikaans, or mixed. "Kwartaal"=Term, "Week"=Week, "Weke"=Weeks.
Combined weeks like "Week 1 & 2" → weekEnd=2.
Planner/overview modules with no specific week → week=null.

Return ONLY a JSON array matching the input order, each element: {"term":N or null,"week":N or null,"weekEnd":N or null}

Module names:
${names.map((n, i) => `${i + 1}. ${n}`).join('\n')}`;

  try {
    const msg = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 512,
      messages: [{ role: 'user', content: prompt }],
    });
    const text = msg.content[0]?.text || '[]';
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return new Map();
    const parsed = JSON.parse(jsonMatch[0]);
    const result = new Map();
    names.forEach((name, i) => {
      const r = parsed[i] || {};
      result.set(name, {
        term:    r.term    ? Number(r.term)    : null,
        week:    r.week    ? Number(r.week)    : null,
        weekEnd: r.weekEnd ? Number(r.weekEnd) : null,
      });
    });
    return result;
  } catch (err) {
    console.warn('[ai-detect] fallback failed:', err.message);
    return new Map();
  }
}

// Legacy wrappers kept for backwards compat (index.js uses these for live course fetch)
export function detectTermFromModule(name)       { return detectTermAndWeek(name).term; }
export function detectWeekInTermFromModule(name) { return detectTermAndWeek(name).week; }

export function detectPhase(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('foundation'))   return 'Foundation Phase';
  if (n.includes('intermediate')) return 'Intermediate Phase';
  if (n.includes('senior'))       return 'Senior Phase';
  if (n.includes('fet') || n.includes('further education')) return 'FET';
  return null;
}

export function detectCurriculum(name) {
  const n = (name || '').toLowerCase();
  // Match SGEG sub-account abbreviations: SNC = Special Needs CAPS, REM = Remedial, CAM = Cambridge.
  // Word-boundary check to avoid false positives like "remembered" → Remedial.
  const has = (re) => re.test(n);
  if (has(/\bspecial needs caps\b/) || has(/\b-\s*snc\b/) || has(/\bsnc\s*-\b/) || /\bsnc\b/.test(n)) return 'Special Needs CAPS';
  if (has(/\bspecial needs\b/))                                                                       return 'Special Needs';
  if (has(/\bremedial\b/) || /\b-\s*rem\b/.test(n) || /\brem\s*-\b/.test(n))                          return 'Remedial';
  if (has(/\bcambridge\b/) || /\b-\s*cam\b/.test(n) || /\bcam\s*-\b/.test(n))                         return 'Cambridge';
  return 'CAPS';
}

// Run at most `concurrency` async tasks in parallel
export async function pool(items, concurrency, fn) {
  const results = [];
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, worker);
  await Promise.all(workers);
  return results;
}
