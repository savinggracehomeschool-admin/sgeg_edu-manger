import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// ── Detection helpers ─────────────────────────────────────────────────────────
function detectPhase(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('foundation'))   return 'Foundation Phase';
  if (n.includes('intermediate')) return 'Intermediate Phase';
  if (n.includes('senior'))       return 'Senior Phase';
  if (n.includes('fet') || n.includes('further education')) return 'FET';
  return null;
}
function detectCurriculum(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('special needs caps')) return 'Special Needs CAPS';
  if (n.includes('special needs'))      return 'Special Needs';
  if (n.includes('remedial'))           return 'Remedial';
  if (n.includes('cambridge'))          return 'Cambridge';
  return 'CAPS';
}
function isLanguageCourse(title) {
  const t = (title || '').toLowerCase();
  return ['english','afrikaans','isizulu','isixhosa','setswana','sesotho',
          'sepedi','xitsonga','siswati','tshivenda','isindebele','home language',
          'first additional language','second additional language','language','literature']
    .some(x => t.includes(x));
}
// Cumulative week number → term (T1: wk 1-7, T2: 8-16, T3: 17-23, T4: 24+)
function weekToTerm(w) { return w <= 7 ? 1 : w <= 16 ? 2 : w <= 23 ? 3 : 4; }

// Cumulative week number → within-term week
function weekToWithin(w, term) {
  const offsets = { 1: 0, 2: 7, 3: 16, 4: 23 };
  const within = w - (offsets[term] || 0);
  return within >= 1 ? within : 1;
}

// Extract every number from a string, return as array
function allNumbers(n) {
  return (n.match(/\d+/g) || []).map(Number);
}

function detectTermFromModule(name) {
  const n = (name || '').toLowerCase();
  const nums = allNumbers(n);

  // ── PASS 1: Explicit "Term N" / "Quarter N" / Afrikaans "Kwartaal N" ───────
  const termWord = n.match(/(?:term|quarter|kwartaal|kw\.?)\s*[:\-–]?\s*(\d)/i);
  if (termWord) { const t = parseInt(termWord[1]); return t >= 1 && t <= 4 ? t : null; }

  // ── PASS 2: Short T-code — "T2", "T2W3", "T 2"  ──────────────────────────
  // Word boundary prevents false hits on "student2", "content3", "set2" etc.
  const tCode = n.match(/(?:^|\s|[_\-\/])t\s*([1-4])(?:\s|[_\-\/WwKk]|$)/);
  if (tCode) return parseInt(tCode[1]);

  // ── PASS 3: Explicit week keyword → infer term from cumulative number ──────
  // "Week 8", "Weeks 8–10", "Wk 8", "W8" (bare W only when directly before digits)
  const weekKw = n.match(/(?:weeks?|weke?|wk)\s*[:\-–]?\s*(\d+)/i)
              || n.match(/\bw(\d+)\b/i);
  if (weekKw) { const w = parseInt(weekKw[1]); return weekToTerm(w); }

  // ── PASS 4: Sequence-label number — "Module 8", "Unit 3", "Lesson 12" ─────
  // EN + Afrikaans sequence words
  const seqKw = n.match(/(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)/i);
  if (seqKw) { const w = parseInt(seqKw[1]); return weekToTerm(w); }

  // ── PASS 5: Bare ordinal number at start/end of name ─────────────────────
  // e.g. "3. Algebra" or "Algebra 3" — treat sole leading/trailing number as cumulative week
  const leadNum = n.match(/^\s*(\d+)\s*[.\-:)]/);
  if (leadNum) { const w = parseInt(leadNum[1]); if (w >= 1 && w <= 30) return weekToTerm(w); }
  const trailNum = n.match(/[.\-:\s](\d+)\s*$/);
  if (trailNum) { const w = parseInt(trailNum[1]); if (w >= 1 && w <= 30) return weekToTerm(w); }

  return null;
}

function detectWeekInTerm(name, termNumber) {
  if (!termNumber) return null;
  const n = (name || '').toLowerCase();
  const hasExplicitTerm = /(?:term|quarter|kwartaal|kw\.?)\s*\d/i.test(n)
                       || /(?:^|\s|[_\-\/])t\s*[1-4](?:\s|[_\-\/WwKk]|$)/.test(n);

  // ── Explicit week keyword ─────────────────────────────────────────────────
  const weekKw = n.match(/(?:weeks?|weke?|wk)\s*[:\-–]?\s*(\d+)/i)
              || n.match(/\bw(\d+)\b/i);
  if (weekKw) {
    const raw = parseInt(weekKw[1]);
    if (hasExplicitTerm || raw <= 10) return Math.max(1, raw);
    return weekToWithin(raw, termNumber);
  }

  // ── Sequence-label number ─────────────────────────────────────────────────
  const seqKw = n.match(/(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)/i);
  if (seqKw) return weekToWithin(parseInt(seqKw[1]), termNumber);

  // ── Bare leading/trailing ordinal ─────────────────────────────────────────
  const leadNum = n.match(/^\s*(\d+)\s*[.\-:)]/);
  if (leadNum) { const raw = parseInt(leadNum[1]); if (raw >= 1 && raw <= 30) return weekToWithin(raw, termNumber); }
  const trailNum = n.match(/[.\-:\s](\d+)\s*$/);
  if (trailNum) { const raw = parseInt(trailNum[1]); if (raw >= 1 && raw <= 30) return weekToWithin(raw, termNumber); }

  return null;
}
function parseWeekBlock(moduleName) {
  // Two-week range: "Week 3 & 4", "Wk 3-4", "W3 & W4"
  const twoWeek = moduleName.match(/(?:weeks?|wk|w)\s*(\d+)\s*(?:[&\-–]|and)\s*(?:weeks?|wk|w)?\s*(\d+)/i);
  if (twoWeek) return { weekStart: parseInt(twoWeek[1]), weekEnd: parseInt(twoWeek[2]) };
  // Single week: "Week 3", "Wk 3", "W3"
  const singleWeek = moduleName.match(/(?:weeks?|weke?|wk)\s*(\d+)/i) || moduleName.match(/\bw(\d+)\b/i);
  if (singleWeek) { const w = parseInt(singleWeek[1]); return { weekStart: w, weekEnd: w }; }
  return null;
}
function classifyItem(item) {
  const title = (item.title || '').toLowerCase();
  const type  = (item.type  || '').toLowerCase();
  const isVideo = type === 'externalurl' || type === 'externaltool' ||
    title.includes('video') || title.includes('watch') || title.includes('youtube') ||
    title.includes('vimeo') || title.includes('loom');
  const isPdf = type === 'file' || title.includes('.pdf') || title.includes('workbook') ||
    title.includes('pdf') || title.includes('activity sheet') || title.includes('worksheet');
  const isNovelComponent   = title.includes('novel') || title.includes('boek') || title.includes('reading');
  const isPoemComponent    = title.includes('poem')  || title.includes('gedig') || title.includes('poetry') || title.includes('verse');
  const isLanguageComponent = !isNovelComponent && !isPoemComponent &&
    (title.includes('language') || title.includes('grammar') || title.includes('taal') ||
     title.includes('comprehension') || title.includes('writing') || title.includes('oral'));
  return { isVideo, isPdf, isNovelComponent, isPoemComponent, isLanguageComponent };
}
function analyzeLanguageBlocks(modules, isFoundationPhase) {
  const blockMap = {};
  for (const mod of modules) {
    const block = parseWeekBlock(mod.name);
    if (!block) continue;
    const key = `${block.weekStart}-${block.weekEnd}`;
    if (!blockMap[key]) blockMap[key] = { weekStart: block.weekStart, weekEnd: block.weekEnd, key, items: [], moduleName: mod.name, termNumber: detectTermFromModule(mod.name) };
    blockMap[key].items.push(...(mod.items || []));
  }
  return Object.values(blockMap).sort((a, b) => a.weekStart - b.weekStart).map(block => {
    const classified = block.items.map(classifyItem);
    const hasLanguageVideo = classified.some(c => c.isVideo && (c.isLanguageComponent || (!c.isNovelComponent && !c.isPoemComponent)));
    const hasNovelVideo    = classified.some(c => c.isVideo && c.isNovelComponent);
    const hasPoemVideo     = classified.some(c => c.isVideo && c.isPoemComponent);
    const hasPdf           = classified.some(c => c.isPdf);
    const errors = [];
    if (!hasLanguageVideo) errors.push({ type: 'missing_video', component: 'Language',  label: 'Language video missing' });
    if (!hasNovelVideo)    errors.push({ type: 'missing_video', component: 'Novel',     label: 'Novel video missing' });
    if (!hasPoemVideo)     errors.push({ type: 'missing_video', component: 'Poems',     label: 'Poems video missing' });
    if (isFoundationPhase && !hasPdf) errors.push({ type: 'missing_pdf', component: 'Workbook', label: 'PDF Workbook missing (Foundation Phase)' });
    return {
      key: block.key,
      label: block.weekStart === block.weekEnd ? `Week ${block.weekStart}` : `Weeks ${block.weekStart} & ${block.weekEnd}`,
      weekStart: block.weekStart, weekEnd: block.weekEnd,
      moduleName: block.moduleName, termNumber: block.termNumber,
      totalItems: block.items.length,
      hasLanguageVideo, hasNovelVideo, hasPoemVideo, hasPdf,
      errors, complete: errors.length === 0,
    };
  });
}

// ── Fetch helpers ─────────────────────────────────────────────────────────────
async function fetchWithRetry(url, headers) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url, { headers });
    if (r.ok) return r;
    const isRateLimit = r.status === 403 || r.status === 429;
    if (!isRateLimit || attempt === 3) return r;
    await new Promise(res => setTimeout(res, 2000 * Math.pow(2, attempt)));
  }
}
async function fetchAll(url, headers) {
  let results = [], nextUrl = url, page = 0;
  while (nextUrl && page < 20) {
    const res = await fetchWithRetry(nextUrl, headers);
    if (!res || !res.ok) break;
    const data = await res.json();
    if (!Array.isArray(data)) break;
    results = results.concat(data);
    const link  = res.headers.get('Link');
    const match = link && link.match(/<([^>]+)>;\s*rel="next"/);
    nextUrl = match ? match[1] : null;
    page++;
  }
  return results;
}
async function withRetry(fn, maxRetries = 5) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try { return await fn(); }
    catch (err) {
      if (attempt === maxRetries) throw err;
      // Retry on any error — covers Base44 400/403/429/500 and Canvas rate limits
      const delay = Math.min(1000 * Math.pow(2, attempt), 16000);
      await new Promise(r => setTimeout(r, delay));
    }
  }
}

// ── Concurrency pool ──────────────────────────────────────────────────────────
async function pool(fns, concurrency) {
  const results = new Array(fns.length);
  const queue   = fns.map((fn, i) => ({ fn, i }));
  async function worker() {
    while (queue.length > 0) {
      const { fn, i } = queue.shift();
      results[i] = await fn();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, fns.length) }, worker));
  return results;
}

// ── Per-course sync ───────────────────────────────────────────────────────────
async function syncCourse(base44, row, domain, headers, smartSkip = false) {
  const courseId = row.course_id;
  const syncKey  = row.sync_key;
  try {
    // Fetch course metadata first — lightweight single call
    const courseRes = await fetchWithRetry(`https://${domain}/api/v1/courses/${courseId}?include[]=term&include[]=account`, headers);
    if (!courseRes || !courseRes.ok) throw new Error(`Course fetch ${courseRes?.status}`);
    const course = await courseRes.json();

    // Smart skip: if Canvas hasn't changed since our last sync, skip expensive fetches.
    // Do NOT skip if term_breakdown is all zeros — those courses need re-classification
    // (e.g. when detection logic improves or modules lacked recognisable name patterns).
    const parsedTb = row.term_breakdown ? (() => { try { return JSON.parse(row.term_breakdown); } catch { return null; } })() : null;
    const tbHasContent = parsedTb && Object.values(parsedTb).some((v: any) => (v as number) > 0);
    if (smartSkip && row.last_synced_at && course.updated_at && tbHasContent) {
      const canvasUpdated = new Date(course.updated_at);
      const lastSynced    = new Date(row.last_synced_at);
      if (canvasUpdated <= lastSynced) {
        await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.update(row.id, { sync_status: 'synced' }));
        return { ok: true, unchanged: true, title: course.name };
      }
    }

    // Course changed (or forced) — fetch full data
    const [rawModules, assignments, rawQuizzes] = await Promise.all([
      fetchAll(`https://${domain}/api/v1/courses/${courseId}/modules?include[]=items&include[]=content_details&per_page=100`, headers),
      fetchAll(`https://${domain}/api/v1/courses/${courseId}/assignments?per_page=100&order_by=due_at`, headers),
      fetchAll(`https://${domain}/api/v1/courses/${courseId}/quizzes?per_page=100`, headers),
    ]);

    let subAccount = null, parentAccount = null;
    if (course.account_id) {
      const sr = await fetchWithRetry(`https://${domain}/api/v1/accounts/${course.account_id}`, headers);
      if (sr && sr.ok) subAccount = await sr.json();
    }
    if (subAccount?.parent_account_id) {
      const pr = await fetchWithRetry(`https://${domain}/api/v1/accounts/${subAccount.parent_account_id}`, headers);
      if (pr && pr.ok) parentAccount = await pr.json();
    }

    const phase      = detectPhase(subAccount?.name || '') || detectPhase(course.name || '');
    const curriculum = detectCurriculum(parentAccount?.name || '') || detectCurriculum(subAccount?.name || '');
    const isFound    = phase === 'Foundation Phase';
    const isLang     = isLanguageCourse(course.name || '');

    const modulesWithItems = rawModules.map(mod => {
      const termNum = detectTermFromModule(mod.name);
      return {
      id: String(mod.id), name: mod.name || '', position: mod.position || 0,
      published: mod.published !== false,
      termNumber: termNum,
      weekInTerm: detectWeekInTerm(mod.name, termNum),
      items: (mod.items || []).map(item => ({
        id: String(item.id), title: item.title || '', type: item.type || '',
        position: item.position || 0, published: item.published !== false,
        html_url: item.html_url || '', external_url: item.external_url || '',
        updated_at: item.content_details?.updated_at || null,
      })),
      };
    });

    const quizzes = rawQuizzes.map(q => ({
      id: String(q.id), title: q.title || '', html_url: q.html_url || '',
      published: q.published !== false, quiz_type: q.quiz_type || '',
      points_possible: q.points_possible || 0, question_count: q.question_count || 0,
      time_limit: q.time_limit || null, due_at: q.due_at || null,
    }));

    const allAssignments = assignments.map(a => ({
      id: String(a.id), title: a.name || 'Untitled', html_url: a.html_url || '',
      due_date: a.due_at || null, points_possible: a.points_possible || 0,
      published: a.published !== false, grading_type: a.grading_type || '',
    }));

    const thirtyDaysAgo = new Date(); thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recentChanges = modulesWithItems.flatMap(mod =>
      mod.items.filter(item => item.updated_at && new Date(item.updated_at) >= thirtyDaysAgo)
        .map(item => ({ ...item, module_name: mod.name, module_id: mod.id, termNumber: mod.termNumber, change_type: 'module_item' }))
    ).sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));

    const languageBlocks = isLang ? analyzeLanguageBlocks(modulesWithItems, isFound) : [];
    const blockErrors    = languageBlocks.flatMap(b => b.errors);

    // Count modules per term — and per week within each term — for dashboard analytics
    const termBreakdown = {1: 0, 2: 0, 3: 0, 4: 0};
    const weekBreakdown = {}; // { [term]: { [week]: count } }
    for (const mod of modulesWithItems) {
      const t = mod.termNumber, w = mod.weekInTerm;
      if (t >= 1 && t <= 4) {
        termBreakdown[t]++;
        if (w >= 1) {
          if (!weekBreakdown[t]) weekBreakdown[t] = {};
          weekBreakdown[t][w] = (weekBreakdown[t][w] || 0) + 1;
        }
      }
    }

    const fullData = {
      modules: modulesWithItems, quizzes, assignments: allAssignments,
      recent_changes: recentChanges, language_blocks: languageBlocks,
      total_assignments: assignments.length, total_quizzes: quizzes.length,
    };

    // ── Content change check: skip expensive writes if nothing is new ──────────
    // Find the newest item upload across all modules
    const allItems = modulesWithItems.flatMap(m => m.items);
    const maxItemUpdatedAt = allItems.reduce((max, item) => {
      if (!item.updated_at) return max;
      const d = new Date(item.updated_at);
      return d > max ? d : max;
    }, new Date(0));
    const lastSynced = row.last_synced_at ? new Date(row.last_synced_at) : new Date(0);
    const nothingChanged =
      maxItemUpdatedAt <= lastSynced &&
      modulesWithItems.length === (row.total_modules || 0) &&
      assignments.length    === (row.total_assignments || 0) &&
      quizzes.length        === (row.total_quizzes || 0);

    if (nothingChanged && row.course_data_url) {
      await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.update(row.id, {
        sync_status: 'synced', last_synced_at: new Date().toISOString(),
        term_breakdown: JSON.stringify(termBreakdown),
        week_breakdown: JSON.stringify(weekBreakdown),
        total_modules: modulesWithItems.length,
      }));
      return { ok: true, unchanged: true, courseId: String(courseId), termBreakdown, weekBreakdown, title: course.name };
    }
    // ──────────────────────────────────────────────────────────────────────────

    const file    = new File([JSON.stringify(fullData)], `staff-${syncKey}.json`, { type: 'application/json' });
    const { file_url } = await withRetry(() => base44.asServiceRole.integrations.Core.UploadFile({ file }));
    await new Promise(r => setTimeout(r, 150)); // breathe between upload and entity write

    await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.update(row.id, {
      course_title: course.name || '', course_code: course.course_code || '',
      course_html_url: course.html_url || '',
      sub_account_id: String(course.account_id || ''), sub_account_name: subAccount?.name || '',
      parent_account_name: parentAccount?.name || '',
      phase: phase || '', curriculum: curriculum || '',
      is_language: isLang, is_foundation_phase: isFound,
      total_modules: modulesWithItems.length,
      modules_with_content: modulesWithItems.filter(m => m.items.length > 0).length,
      total_assignments: assignments.length,
      total_quizzes: quizzes.length,
      term_breakdown: JSON.stringify(termBreakdown),
      week_breakdown: JSON.stringify(weekBreakdown),
      block_error_count: blockErrors.length, has_errors: blockErrors.length > 0,
      course_data_url: file_url, sync_status: 'synced', last_sync_error: '',
      last_synced_at: new Date().toISOString(),
    }));

    return { ok: true, courseId: String(courseId), termBreakdown, weekBreakdown, title: course.name };
  } catch (err) {
    await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.update(row.id, {
      sync_status: 'failed',
      last_sync_error: String(err?.message || err || 'Unknown error').slice(0, 400),
      last_synced_at: new Date().toISOString(),
    })).catch(() => {});
    return { ok: false, courseId: String(courseId), error: err.message };
  }
}

// ── Entry point ───────────────────────────────────────────────────────────────
const BATCH_SIZE  = 30;
const CONCURRENCY = 8;

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    try {
      const user = await base44.auth.me();
      if (user && user.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });
    } catch { /* scheduled or service-role call */ }

    const body       = await req.json().catch(() => ({}));

    // Quick cache check: return CanvasCache term_analytics summary
    if (body.check_cache === true) {
      const cacheRows = await withRetry(() => base44.asServiceRole.entities.CanvasCache.list('', 5000));
      const record = cacheRows.find(r => r.cache_key === 'term_analytics');
      if (!record?.data_json) return Response.json({ check_cache: true, found: false });
      const analytics = JSON.parse(record.data_json);
      const ids = Object.keys(analytics);
      const withT2 = ids.filter(id => analytics[id]?.term_breakdown?.[2] > 0);
      const sample = ids.slice(0, 3).map(id => ({ id, breakdown: analytics[id]?.term_breakdown }));
      return Response.json({ check_cache: true, found: true, course_count: ids.length, with_t2_content: withT2.length, updated_at: record.updated_at, sample });
    }

    // Staff debug: return sync rows + sample module names for a given staff_id
    if (body.staff_debug) {
      const staffId = String(body.staff_debug);
      const allRows = await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.list('', 5000));
      const staffRows = allRows.filter(r => String(r.staff_id) === staffId);
      const details = await Promise.all(staffRows.slice(0, 10).map(async r => {
        let sampleModules = [];
        if (r.course_data_url) {
          try {
            const res = await fetch(r.course_data_url);
            if (res.ok) {
              const data = await res.json();
              sampleModules = (data.modules || []).slice(0, 8).map(m => ({
                name: m.name,
                termNumber: m.termNumber,
                weekInTerm: m.weekInTerm,
              }));
            }
          } catch {}
        }
        return {
          course_id: r.course_id,
          course_title: r.course_title,
          sync_status: r.sync_status,
          total_modules: r.total_modules,
          term_breakdown: r.term_breakdown,
          has_data_url: !!r.course_data_url,
          sample_modules: sampleModules,
        };
      }));
      return Response.json({ staff_id: staffId, total_rows: staffRows.length, courses: details });
    }

    // Debug mode: test write + read to confirm which fields Base44 actually persists
    if (body.debug === true) {
      const allRows = await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.list('', 10));
      // Test: write term_breakdown to first row, then read it back
      const testRow = allRows[0];
      const testValue = JSON.stringify({1:99,2:88,3:77,4:66});
      await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.update(testRow.id, {
        term_breakdown: testValue,
        week_breakdown: JSON.stringify({2:{1:5,2:4}}),
      }));
      const freshRows = await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.list('', 10));
      const fresh0 = freshRows.find(r => r.id === testRow.id);
      return Response.json({
        debug: true,
        test_write_value: testValue,
        test_read_back: fresh0?.term_breakdown,
        field_persisted: fresh0?.term_breakdown === testValue,
        total: allRows.length,
        with_term_breakdown: freshRows.filter(r => r.term_breakdown).length,
      });
    }

    const forceReset = body.reset === true;

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token  = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });
    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers     = { 'Authorization': `Bearer ${token}` };

    const allRows = await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.list('', 5000));

    // ── Force reset: discover staff-course pairs, only add missing ones ────────
    if (forceReset || allRows.length === 0) {
      const STAFF_IDS = ['929', '957', '1010', '924', '1019', '961'];
      const existingKeys = new Set(allRows.map(r => r.sync_key));
      const newPairs = [];
      for (const staffId of STAFF_IDS) {
        const profRes = await fetchWithRetry(`https://${cleanDomain}/api/v1/users/${staffId}/profile`, headers);
        const prof    = profRes && profRes.ok ? await profRes.json() : {};
        const staff   = { id: staffId, full_name: prof.name || `User ${staffId}`, email: prof.login_id || '', avatar_url: prof.avatar_url || '' };
        const states  = 'state[]=active&state[]=completed&state[]=creation_pending&per_page=100';
        const [teacherE, taE, designerE] = await Promise.all([
          fetchAll(`https://${cleanDomain}/api/v1/users/${staffId}/enrollments?type[]=TeacherEnrollment&${states}`, headers),
          fetchAll(`https://${cleanDomain}/api/v1/users/${staffId}/enrollments?type[]=TaEnrollment&${states}`, headers),
          fetchAll(`https://${cleanDomain}/api/v1/users/${staffId}/enrollments?type[]=DesignerEnrollment&${states}`, headers),
        ]);
        const map = {};
        for (const e of designerE) map[String(e.course_id)] = 'DesignerEnrollment';
        for (const e of taE)        map[String(e.course_id)] = 'TaEnrollment';
        for (const e of teacherE)   map[String(e.course_id)] = 'TeacherEnrollment';
        for (const courseId of Object.keys(map)) {
          const key = `${staffId}-${courseId}`;
          if (!existingKeys.has(key)) {
            newPairs.push({ sync_key: key, staff_id: staffId, staff_name: staff.full_name, staff_email: staff.email, staff_avatar_url: staff.avatar_url, course_id: courseId, enrollment_type: map[courseId], sync_status: 'pending' });
          }
        }
      }
      for (let i = 0; i < newPairs.length; i += 50) {
        await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.bulkCreate(newPairs.slice(i, i + 50)));
        await new Promise(res => setTimeout(res, 300));
      }
      return Response.json({ reset: true, existing: allRows.length, added: newPairs.length, message: newPairs.length > 0 ? 'New courses added — run again to sync them.' : 'No new courses found.' });
    }

    // ── Normal sync: pick next batch, process concurrently ──────────────────
    const forceAll  = body.force === true;
    const forcePage = typeof body.force_page === 'number' ? body.force_page : 0;
    const smartSkip = forceAll;
    const pending   = forceAll
      ? allRows.slice(forcePage * BATCH_SIZE, (forcePage + 1) * BATCH_SIZE)
      : allRows.filter(r => !r.sync_status || r.sync_status === 'pending' || r.sync_status === 'failed');
    const batch = forceAll ? pending : pending.slice(0, BATCH_SIZE);

    if (batch.length === 0) {
      return Response.json({
        done: true, total: allRows.length,
        synced: allRows.filter(r => r.sync_status === 'synced').length,
        failed: allRows.filter(r => r.sync_status === 'failed').length,
      });
    }

    // Process batch concurrently
    const results = await pool(
      batch.map(row => () => syncCourse(base44, row, cleanDomain, headers, smartSkip)),
      CONCURRENCY
    );

    const processed = results.filter(r => r.ok && !r.unchanged).length;
    const skipped   = results.filter(r => r.unchanged).length;
    const failed    = results.filter(r => !r.ok).length;

    // ── Persist term/week analytics via CanvasCache ───────────────────────────
    // Stored in a single CanvasCache record keyed 'term_analytics'.
    // data_json may be a file URL (large payload) or inline JSON (small payload).
    // After each batch, merge new results and re-save — uploading as file if needed.
    try {
      const cacheRows = await withRetry(() => base44.asServiceRole.entities.CanvasCache.list('', 5000));
      const existing  = cacheRows.find(r => r.cache_key === 'term_analytics');

      // Load existing analytics — handle URL or inline JSON
      let analytics: Record<string, any> = {};
      if (existing?.data_json) {
        if (existing.data_json.startsWith('http')) {
          try {
            const res = await fetch(existing.data_json);
            if (res.ok) analytics = await res.json();
          } catch {}
        } else {
          try { analytics = JSON.parse(existing.data_json); } catch {}
        }
      }

      for (const r of results) {
        if (r.ok && r.courseId && r.termBreakdown) {
          analytics[r.courseId] = { term_breakdown: r.termBreakdown, week_breakdown: r.weekBreakdown || {} };
        }
      }

      // Try inline first; fall back to file upload if too large
      let dataJson: string;
      const inlineJson = JSON.stringify(analytics);
      if (inlineJson.length <= 28000) {
        dataJson = inlineJson;
      } else {
        const file = new File([inlineJson], 'term_analytics.json', { type: 'application/json' });
        const { file_url } = await withRetry(() => base44.asServiceRole.integrations.Core.UploadFile({ file }));
        dataJson = file_url;
      }

      const payload = { cache_key: 'term_analytics', data_json: dataJson, updated_at: new Date().toISOString() };
      if (existing) await withRetry(() => base44.asServiceRole.entities.CanvasCache.update(existing.id, payload));
      else           await withRetry(() => base44.asServiceRole.entities.CanvasCache.create(payload));
    } catch (cacheErr) {
      console.error('[term_analytics cache]', cacheErr.message);
    }
    // ─────────────────────────────────────────────────────────────────────────

    const refreshed = await withRetry(() => base44.asServiceRole.entities.CanvasStaffCourseSync.list('', 5000));

    return Response.json({
      processed_this_run: processed, skipped_unchanged: skipped, failed_this_run: failed,
      total:   refreshed.length,
      synced:  refreshed.filter(r => r.sync_status === 'synced').length,
      pending: refreshed.filter(r => !r.sync_status || r.sync_status === 'pending').length,
      failed:  refreshed.filter(r => r.sync_status === 'failed').length,
      // for force-paged runs: is this the last page?
      force_done: forceAll && pending.length < BATCH_SIZE,
    });
  } catch (error) {
    console.error('[syncStaffCoursesWorker]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
