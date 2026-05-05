// ── Grade / Year order (shared across Courses + Staff pages) ─────────────────
export const CAPS_GRADES = [
  'Grade R',
  'Grade 1', 'Grade 2', 'Grade 3',
  'Grade 4', 'Grade 5', 'Grade 6',
  'Grade 7', 'Grade 8', 'Grade 9',
  'Grade 10', 'Grade 11', 'Grade 12',
];
export const CAMBRIDGE_GRADES = [
  'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6',
  'Year 7', 'Year 8', 'Year 9',
  'Year 10', 'Year 11', 'Year 12', 'Year 13',
  'IGCSE',
];
export const GRADE_ORDER = [...CAPS_GRADES, ...CAMBRIDGE_GRADES];

/**
 * Detect grade/year from a text string (sub-account name, path, or course title).
 * Handles English (Grade/Gr/G), Afrikaans (Graad/Gr/G), and Cambridge Year groups.
 */
export function detectGradeFromText(text) {
  if (!text) return null;
  if (/igcse/i.test(text)) return 'IGCSE';
  const ym = text.match(/\byear\s*(1[0-3]|[1-9])\b/i);
  if (ym) return `Year ${parseInt(ym[1], 10)}`;
  if (/\b(?:grade|graad|gr\.?)\s*r\b/i.test(text)) return 'Grade R';
  const gm = text.match(
    /\b(?:grade|graad)\s*(1[0-2]|[1-9])\b|\bgr\.?\s*(1[0-2]|[1-9])\b|\bg(1[0-2]|[1-9])\b/i
  );
  if (gm) return `Grade ${parseInt(gm[1] || gm[2] || gm[3], 10)}`;
  return null;
}

// ── School term configuration ─────────────────────────────────────────────────
// SA CAPS 2026 official term dates. startDate = Monday of the first teaching week.
// Teaching weeks (7/9/7/7) count from startDate; remaining weeks in term are exams/admin.
export const TERM_CONFIG = [
  { term: 1, weeks: 7, startDate: '2026-01-12' }, // official start Wed Jan 14
  { term: 2, weeks: 9, startDate: '2026-04-06' }, // official start Wed Apr 8
  { term: 3, weeks: 7, startDate: '2026-07-20' }, // official start Tue Jul 21
  { term: 4, weeks: 7, startDate: '2026-10-05' }, // official start Tue Oct 6
];

/**
 * Returns the current teaching week based on today's date.
 * Returns { term, week, totalWeeks } or null if school is not in session.
 */
export function getCurrentTeachingWeek() {
  const today = new Date();
  for (const { term, weeks, startDate } of TERM_CONFIG) {
    const start = new Date(startDate + 'T00:00:00');
    const end   = new Date(start.getTime() + weeks * 7 * 86_400_000);
    if (today >= start && today < end) {
      const daysSince = Math.floor((today - start) / 86_400_000);
      const week      = Math.min(Math.floor(daysSince / 7) + 1, weeks);
      return { term, week, totalWeeks: weeks };
    }
  }
  return null; // school is between terms or year hasn't started
}

// ── Shared helpers (mirror of sync worker) ────────────────────────────────────
function weekToTerm(w) { return w <= 7 ? 1 : w <= 16 ? 2 : w <= 23 ? 3 : 4; }
function weekToWithin(w, term) {
  const offsets = { 1: 0, 2: 7, 3: 16, 4: 23 };
  const within = w - (offsets[term] || 0);
  return within >= 1 ? within : 1;
}

/**
 * Infers which term (1-4) a module belongs to from its name.
 * Multi-pass: explicit term → T-code → week keyword → sequence label → ordinal.
 * Mirrors detectTermFromModule in the sync worker exactly.
 */
export function detectTermFromName(name) {
  const n = (name || '').toLowerCase();

  // Pass 1 — explicit "Term N" / "Quarter N" / Afrikaans "Kwartaal N"
  const termWord = n.match(/(?:term|quarter|kwartaal|kw\.?)\s*[:\-–]?\s*(\d)/i);
  if (termWord) { const t = parseInt(termWord[1]); return t >= 1 && t <= 4 ? t : null; }

  // Pass 2 — short T-code: "T2", "T2W3" (word-boundary avoids "student2" etc.)
  const tCode = n.match(/(?:^|\s|[_\-\/])t\s*([1-4])(?:\s|[_\-\/WwKk]|$)/);
  if (tCode) return parseInt(tCode[1]);

  // Pass 3 — week keyword → cumulative: "Week 8", "Wk 8", "W8"
  const weekKw = n.match(/(?:weke?|weeks?|wk)\s*[:\-–]?\s*(\d+)/i)
              || n.match(/\bw(\d+)\b/i);
  if (weekKw) return weekToTerm(parseInt(weekKw[1]));

  // Pass 4 — sequence label: "Module 8", "Unit 3", "Lesson 12", "Les 3"
  const seqKw = n.match(/(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)/i);
  if (seqKw) return weekToTerm(parseInt(seqKw[1]));

  // Pass 5 — bare leading/trailing ordinal: "3. Algebra", "Algebra 3"
  const leadNum = n.match(/^\s*(\d+)\s*[.\-:)]/);
  if (leadNum) { const w = parseInt(leadNum[1]); if (w >= 1 && w <= 30) return weekToTerm(w); }
  const trailNum = n.match(/[.\-:\s](\d+)\s*$/);
  if (trailNum) { const w = parseInt(trailNum[1]); if (w >= 1 && w <= 30) return weekToTerm(w); }

  return null;
}

/**
 * Infers the within-term week number from a module name.
 * Mirrors detectWeekInTerm in the sync worker exactly.
 */
export function detectWeekInTermFromName(name) {
  const n = (name || '').toLowerCase();
  const termNum = detectTermFromName(name);
  if (!termNum) return null;

  const hasExplicitTerm = /(?:term|quarter|kwartaal|kw\.?)\s*\d/i.test(n)
                       || /(?:^|\s|[_\-\/])t\s*[1-4](?:\s|[_\-\/WwKk]|$)/.test(n);

  // Week keyword
  const wm = n.match(/(?:weke?|weeks?|wk)\s*[:\-–]?\s*(\d+)/i)
           || n.match(/\bw(\d+)\b/i);
  if (wm) {
    const raw = parseInt(wm[1]);
    if (hasExplicitTerm || raw <= 9) return Math.max(1, raw);
    return weekToWithin(raw, termNum);
  }

  // Sequence label
  const seqKw = n.match(/(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)/i);
  if (seqKw) return weekToWithin(parseInt(seqKw[1]), termNum);

  // Bare ordinal
  const leadNum = n.match(/^\s*(\d+)\s*[.\-:)]/);
  if (leadNum) { const raw = parseInt(leadNum[1]); if (raw >= 1 && raw <= 30) return weekToWithin(raw, termNum); }
  const trailNum = n.match(/[.\-:\s](\d+)\s*$/);
  if (trailNum) { const raw = parseInt(trailNum[1]); if (raw >= 1 && raw <= 30) return weekToWithin(raw, termNum); }

  return null;
}

/**
 * Returns true if the module should have been globally completed by now
 * but hasn't been marked yet.
 */
export function isModuleOverdue(module, current) {
  if (!current || !module.termNumber || !module.weekInTerm) return false;
  if (module.termNumber < current.term) return true;
  if (module.termNumber === current.term && module.weekInTerm <= current.week) return true;
  return false;
}
