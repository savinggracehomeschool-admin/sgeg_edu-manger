import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// ─── Paginated fetcher ────────────────────────────────────────────────────────
async function fetchAll(url, headers) {
  let results = [];
  let nextUrl = url;
  let page = 0;
  while (nextUrl && page < 20) {
    const res = await fetch(nextUrl, { headers });
    if (!res.ok) break;
    const data = await res.json();
    if (!Array.isArray(data)) break;
    results = results.concat(data);
    const link = res.headers.get('Link');
    const match = link && link.match(/<([^>]+)>;\s*rel="next"/);
    nextUrl = match ? match[1] : null;
    page++;
  }
  return results;
}

// ─── Cache upsert ─────────────────────────────────────────────────────────────
async function upsertCache(base44, key, records) {
  const jsonStr = JSON.stringify(records);
  const file = new File([jsonStr], `${key}.json`, { type: 'application/json' });
  const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file });
  const existing = await base44.asServiceRole.entities.CanvasCache.filter({ cache_key: key });
  const payload = { cache_key: key, data_json: file_url, updated_at: new Date().toISOString() };
  if (existing && existing.length > 0) {
    await base44.asServiceRole.entities.CanvasCache.update(existing[0].id, payload);
  } else {
    await base44.asServiceRole.entities.CanvasCache.create(payload);
  }
}

// ─── Classifiers ──────────────────────────────────────────────────────────────
function detectPhase(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('foundation')) return 'Foundation Phase';
  if (n.includes('intermediate')) return 'Intermediate Phase';
  if (n.includes('senior')) return 'Senior Phase';
  if (n.includes('fet') || n.includes('further education')) return 'FET';
  return null;
}

function detectCurriculum(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('special needs caps')) return 'Special Needs CAPS';
  if (n.includes('special needs')) return 'Special Needs';
  if (n.includes('remedial')) return 'Remedial';
  if (n.includes('cambridge')) return 'Cambridge';
  return 'CAPS';
}

function isLanguageCourse(title) {
  const t = (title || '').toLowerCase();
  return t.includes('english') || t.includes('afrikaans') || t.includes('isizulu') ||
    t.includes('isixhosa') || t.includes('setswana') || t.includes('sesotho') ||
    t.includes('sepedi') || t.includes('xitsonga') || t.includes('siswati') ||
    t.includes('tshivenda') || t.includes('isindebele') || t.includes('home language') ||
    t.includes('first additional language') || t.includes('second additional language') ||
    t.includes('language') || t.includes('literature');
}

function detectTermFromModule(name) {
  const n = (name || '').toLowerCase();
  const explicit = n.match(/(?:term|quarter|t)\s*(\d)/i);
  if (explicit) return parseInt(explicit[1]);
  const weekMatch = n.match(/weeks?\s*(\d+)/i);
  if (weekMatch) {
    const w = parseInt(weekMatch[1]);
    if (w <= 10) return 1;
    if (w <= 20) return 2;
    if (w <= 30) return 3;
    return 4;
  }
  return null;
}

function parseWeekBlock(moduleName) {
  const twoWeek = moduleName.match(/weeks?\s*(\d+)\s*[&\-and]+\s*(\d+)/i);
  if (twoWeek) return { weekStart: parseInt(twoWeek[1]), weekEnd: parseInt(twoWeek[2]) };
  const singleWeek = moduleName.match(/weeks?\s*(\d+)/i);
  if (singleWeek) { const w = parseInt(singleWeek[1]); return { weekStart: w, weekEnd: w }; }
  return null;
}

function classifyItem(item) {
  const title = (item.title || '').toLowerCase();
  const type = (item.type || '').toLowerCase();
  const isVideo = type === 'externalurl' || type === 'externaltool' ||
    title.includes('video') || title.includes('watch') || title.includes('youtube') ||
    title.includes('vimeo') || title.includes('loom');
  const isPdf = type === 'file' || title.includes('.pdf') || title.includes('workbook') ||
    title.includes('pdf') || title.includes('activity sheet') || title.includes('worksheet');
  const isNovelComponent = title.includes('novel') || title.includes('boek') || title.includes('reading');
  const isPoemComponent = title.includes('poem') || title.includes('gedig') || title.includes('poetry') || title.includes('verse');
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
    if (!blockMap[key]) {
      blockMap[key] = { weekStart: block.weekStart, weekEnd: block.weekEnd, key, items: [], moduleName: mod.name, termNumber: detectTermFromModule(mod.name) };
    }
    blockMap[key].items.push(...(mod.items || []));
  }
  return Object.values(blockMap).sort((a, b) => a.weekStart - b.weekStart).map(block => {
    const classified = block.items.map(classifyItem);
    const hasLanguageVideo = classified.some(c => c.isVideo && (c.isLanguageComponent || (!c.isNovelComponent && !c.isPoemComponent)));
    const hasNovelVideo = classified.some(c => c.isVideo && c.isNovelComponent);
    const hasPoemVideo = classified.some(c => c.isVideo && c.isPoemComponent);
    const hasPdf = classified.some(c => c.isPdf);
    const errors = [];
    if (!hasLanguageVideo) errors.push({ type: 'missing_video', component: 'Language', label: 'Language video missing' });
    if (!hasNovelVideo) errors.push({ type: 'missing_video', component: 'Novel', label: 'Novel video missing' });
    if (!hasPoemVideo) errors.push({ type: 'missing_video', component: 'Poems', label: 'Poems video missing' });
    if (isFoundationPhase && !hasPdf) errors.push({ type: 'missing_pdf', component: 'Workbook', label: 'PDF Workbook missing (Foundation Phase)' });
    return {
      key: block.key,
      label: block.weekStart === block.weekEnd ? `Week ${block.weekStart}` : `Weeks ${block.weekStart} & ${block.weekEnd}`,
      weekStart: block.weekStart, weekEnd: block.weekEnd,
      moduleName: block.moduleName, termNumber: block.termNumber,
      totalItems: block.items.length, items: block.items,
      hasLanguageVideo, hasNovelVideo, hasPoemVideo, hasPdf,
      errors, complete: errors.length === 0,
    };
  });
}

// ─── Account cache ────────────────────────────────────────────────────────────
const accountCache = {};
async function fetchAccount(accountId, headers, domain) {
  if (!accountId) return null;
  if (accountCache[accountId]) return accountCache[accountId];
  try {
    const res = await fetch(`https://${domain}/api/v1/accounts/${accountId}`, { headers });
    if (!res.ok) return null;
    const data = await res.json();
    accountCache[accountId] = data;
    return data;
  } catch { return null; }
}

// ─── Main handler ─────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    try {
      const user = await base44.auth.me();
      if (user && user.role !== 'admin') {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }
    } catch { /* scheduled invocation */ }

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    // ── Staff IDs (Teachers / Designers) ──────────────────────────────────────
    const STAFF_IDS = ['929', '957', '1010', '924', '1019', '961'];
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // ── Step 1: Fetch staff profiles ──────────────────────────────────────────
    const staffProfiles = await Promise.all(STAFF_IDS.map(async (id) => {
      const res = await fetch(`https://${cleanDomain}/api/v1/users/${id}/profile`, { headers });
      if (!res.ok) return { id, sis_user_id: null, full_name: `User ${id}`, email: '', avatar_url: '' };
      const p = await res.json();
      return {
        id,
        sis_user_id: p.sis_user_id || null,
        full_name: p.name || p.sortable_name || `User ${id}`,
        email: p.login_id || p.primary_email || '',
        avatar_url: p.avatar_url || '',
      };
    }));

    // ── Step 2: For each staff member, pull enrollments (Teacher + Designer) ──
    const staffData = await Promise.all(staffProfiles.map(async (staffMember) => {

      // Pull both TeacherEnrollment and DesignerEnrollment
      const [teacherEnrollments, designerEnrollments] = await Promise.all([
        fetchAll(
          `https://${cleanDomain}/api/v1/users/${staffMember.id}/enrollments?type[]=TeacherEnrollment&state[]=active&state[]=completed&state[]=creation_pending&per_page=100`,
          headers
        ),
        fetchAll(
          `https://${cleanDomain}/api/v1/users/${staffMember.id}/enrollments?type[]=DesignerEnrollment&state[]=active&state[]=completed&state[]=creation_pending&per_page=100`,
          headers
        ),
      ]);

      // Build a map: course_id → enrollment_type (Teacher takes precedence)
      const courseEnrollmentMap = {};
      for (const e of designerEnrollments) {
        courseEnrollmentMap[String(e.course_id)] = { enrollment_id: String(e.id), enrollment_type: 'DesignerEnrollment' };
      }
      for (const e of teacherEnrollments) {
        courseEnrollmentMap[String(e.course_id)] = { enrollment_id: String(e.id), enrollment_type: 'TeacherEnrollment' };
      }

      const courseIds = Object.keys(courseEnrollmentMap);

      // ── Step 3: For each course, fetch course details + modules (with items in one call) ──
      const courses = await Promise.all(courseIds.map(async (courseId) => {
        const enrollment = courseEnrollmentMap[courseId];

        const courseRes = await fetch(
          `https://${cleanDomain}/api/v1/courses/${courseId}?include[]=term&include[]=account`,
          { headers }
        );
        if (!courseRes.ok) return null;
        const course = await courseRes.json();

        // Account hierarchy for phase + curriculum
        const subAccount = course.account_id ? await fetchAccount(course.account_id, headers, cleanDomain) : null;
        const parentAccount = subAccount?.parent_account_id ? await fetchAccount(subAccount.parent_account_id, headers, cleanDomain) : null;

        const phase = detectPhase(subAccount?.name || '') || detectPhase(course.name || '');
        const curriculum = detectCurriculum(parentAccount?.name || '') || detectCurriculum(subAccount?.name || '');
        const isFoundation = phase === 'Foundation Phase';
        const isLang = isLanguageCourse(course.name || '');

        // ── Step 4: Fetch modules + items in ONE call (include[]=items&include[]=content_details) ──
        // This avoids N+1 per-item detail fetches
        const rawModules = await fetchAll(
          `https://${cleanDomain}/api/v1/courses/${courseId}/modules?include[]=items&include[]=content_details&per_page=100`,
          headers
        );

        const modulesWithItems = rawModules.map(mod => {
          const rawItems = (mod.items || []).map(item => ({
            // Canvas Module Item schema fields
            id: String(item.id),
            title: item.title || '',
            type: item.type || '',           // Page, File, Assignment, Quiz, ExternalUrl, ExternalTool, etc.
            position: item.position || 0,
            indent: item.indent || 0,
            published: item.published !== false,

            // ── Live Canvas link — the key field for "Open in Canvas" ──
            html_url: item.html_url || '',   // Direct link to view this item in Canvas

            // External/file URLs where applicable
            external_url: item.external_url || '',
            content_id: item.content_id ? String(item.content_id) : '',

            // content_details (populated by include[]=content_details)
            created_at: item.content_details?.updated_at || null,
            updated_at: item.content_details?.updated_at || null,
          }));

          const termNumber = detectTermFromModule(mod.name);

          return {
            id: String(mod.id),
            name: mod.name || '',
            position: mod.position || 0,
            published: mod.published !== false,
            items_count: rawItems.length,
            termNumber,
            items: rawItems,
          };
        });

        // ── Recent changes (based on content_details.updated_at) ──
        const recentModuleChanges = [];
        for (const mod of modulesWithItems) {
          for (const item of mod.items) {
            const updatedAt = item.updated_at ? new Date(item.updated_at) : null;
            const createdAt = item.created_at ? new Date(item.created_at) : null;
            if ((updatedAt && updatedAt >= thirtyDaysAgo) || (createdAt && createdAt >= thirtyDaysAgo)) {
              recentModuleChanges.push({
                ...item,
                module_name: mod.name,
                module_id: mod.id,
                termNumber: mod.termNumber,
                change_type: 'module_item',
              });
            }
          }
        }

        const [assignments, rawQuizzes] = await Promise.all([
          fetchAll(`https://${cleanDomain}/api/v1/courses/${courseId}/assignments?per_page=100&order_by=due_at`, headers),
          fetchAll(`https://${cleanDomain}/api/v1/courses/${courseId}/quizzes?per_page=100`, headers),
        ]);

        const quizzes = rawQuizzes.map(q => ({
          id: String(q.id),
          title: q.title || '',
          html_url: q.html_url || '',
          published: q.published !== false,
          quiz_type: q.quiz_type || '',
          points_possible: q.points_possible || 0,
          question_count: q.question_count || 0,
          time_limit: q.time_limit || null,
          due_at: q.due_at || null,
        }));

        const allAssignments = assignments.map(a => ({
          id: String(a.id),
          title: a.name || 'Untitled',
          html_url: a.html_url || '',
          due_date: a.due_at || null,
          points_possible: a.points_possible || 0,
          published: a.published !== false,
          grading_type: a.grading_type || '',
        }));

        const recentAssignments = assignments
          .filter(a => {
            const updatedAt = a.updated_at ? new Date(a.updated_at) : null;
            const createdAt = a.created_at ? new Date(a.created_at) : null;
            return (updatedAt && updatedAt >= thirtyDaysAgo) || (createdAt && createdAt >= thirtyDaysAgo);
          })
          .map(a => ({
            id: String(a.id),
            title: a.name || 'Untitled',
            type: 'Assignment',
            html_url: a.html_url || '',
            external_url: '',
            due_date: a.due_at || null,
            created_at: a.created_at || null,
            updated_at: a.updated_at || null,
            published: a.published !== false,
            change_type: 'assignment',
            termNumber: null,
          }));

        const allRecentChanges = [...recentModuleChanges, ...recentAssignments]
          .sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));

        const languageBlocks = isLang ? analyzeLanguageBlocks(modulesWithItems, isFoundation) : [];

        return {
          // Canvas Course schema fields
          id: String(course.id),
          title: course.name || '',
          course_code: course.course_code || '',
          html_url: course.html_url || '',
          account_id: String(course.account_id || ''),
          sub_account_name: subAccount?.name || '',
          parent_account_name: parentAccount?.name || '',

          // Enrollment info for this staff member
          enrollment_id: enrollment.enrollment_id,
          enrollment_type: enrollment.enrollment_type,   // TeacherEnrollment | DesignerEnrollment

          // Derived metadata
          phase,
          curriculum,
          status: course.workflow_state === 'available' ? 'active' : course.workflow_state === 'completed' ? 'completed' : 'archived',
          term: course.term ? { id: String(course.term.id), name: course.term.name } : null,
          isLanguage: isLang,
          isFoundationPhase: isFoundation,

          // Module / item counts
          totalModules: modulesWithItems.length,
          modulesWithContent: modulesWithItems.filter(m => m.items.length > 0).length,
          totalAssignments: assignments.length,

          // Full content tree (Staff → Course → Module → Item, each item has html_url)
          modules: modulesWithItems,
          quizzes,
          assignments: allAssignments,
          totalQuizzes: quizzes.length,
          recent_changes: allRecentChanges,
          languageBlocks,
          blockErrors: languageBlocks.flatMap(b => b.errors),
          hasErrors: languageBlocks.some(b => b.errors.length > 0),
        };
      }));

      const validCourses = courses.filter(Boolean);
      return {
        // Canvas User / Staff schema fields
        id: staffMember.id,
        sis_user_id: staffMember.sis_user_id,
        full_name: staffMember.full_name,
        email: staffMember.email,
        avatar_url: staffMember.avatar_url,
        courses: validCourses,
        total_courses: validCourses.length,
        total_recent_changes: validCourses.reduce((sum, c) => sum + c.recent_changes.length, 0),
      };
    }));

    const termsMap = {};
    staffData.forEach(s => s.courses.forEach(c => { if (c.term) termsMap[c.term.id] = c.term; }));
    const terms = Object.values(termsMap).sort((a, b) => a.name.localeCompare(b.name));

    const academicTerms = [
      { number: 1, label: 'Term 1' },
      { number: 2, label: 'Term 2' },
      { number: 3, label: 'Term 3' },
      { number: 4, label: 'Term 4' },
    ];

    await upsertCache(base44, 'staff_courses', {
      staff: staffData,
      terms,
      academicTerms,
      synced_at: new Date().toISOString(),
    });

    return Response.json({
      success: true,
      staffCount: staffData.length,
      totalCourses: staffData.reduce((s, m) => s + m.total_courses, 0),
      synced_at: new Date().toISOString(),
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});