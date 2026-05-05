import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

async function fetchAll(url, headers) {
  let results = [];
  let nextUrl = url;
  while (nextUrl) {
    const res = await fetch(nextUrl, { headers });
    if (!res.ok) break;
    const data = await res.json();
    if (!Array.isArray(data)) break;
    results = results.concat(data);
    const link = res.headers.get('Link');
    const match = link && link.match(/<([^>]+)>;\s*rel="next"/);
    nextUrl = match ? match[1] : null;
  }
  return results;
}

// Detect if a course title is a language subject
function isLanguageCourse(title) {
  const t = title.toLowerCase();
  return (
    t.includes('english') ||
    t.includes('afrikaans') ||
    t.includes('isizulu') ||
    t.includes('isixhosa') ||
    t.includes('setswana') ||
    t.includes('sesotho') ||
    t.includes('sepedi') ||
    t.includes('xitsonga') ||
    t.includes('siswati') ||
    t.includes('tshivenda') ||
    t.includes('isindebele') ||
    t.includes('home language') ||
    t.includes('first additional language') ||
    t.includes('second additional language') ||
    t.includes('language') ||
    t.includes('literature')
  );
}

// Foundation Phase sub-account IDs (update these with real IDs if known)
const FOUNDATION_PHASE_SUBACCOUNT_IDS = new Set([
  // Add real Foundation Phase sub-account IDs here e.g. '123', '456'
  // For now we detect by course title keywords as fallback
]);

function isFoundationPhase(course) {
  if (course.account_id && FOUNDATION_PHASE_SUBACCOUNT_IDS.has(String(course.account_id))) return true;
  const t = (course.name || '').toLowerCase();
  return (
    t.includes('grade 1') ||
    t.includes('grade 2') ||
    t.includes('grade 3') ||
    t.includes('gr 1') ||
    t.includes('gr 2') ||
    t.includes('gr 3') ||
    t.includes('foundation phase') ||
    t.includes('graad 1') ||
    t.includes('graad 2') ||
    t.includes('graad 3')
  );
}

// Parse module name to extract week block info
// Returns { weekStart, weekEnd } or null if not a week block
function parseWeekBlock(moduleName) {
  const n = moduleName.toLowerCase();
  // "Weeks 1 & 2", "Week 1 & 2", "Weeks 1-2", "Week 1 and 2"
  const twoWeek = n.match(/weeks?\s*(\d+)\s*[&\-and]+\s*(\d+)/i);
  if (twoWeek) return { weekStart: parseInt(twoWeek[1]), weekEnd: parseInt(twoWeek[2]) };
  // Single week: "Week 1", "Week 1:"
  const singleWeek = n.match(/weeks?\s*(\d+)/i);
  if (singleWeek) {
    const w = parseInt(singleWeek[1]);
    return { weekStart: w, weekEnd: w };
  }
  return null;
}

// Classify a module item into component types
function classifyItem(item) {
  const title = (item.title || '').toLowerCase();
  const type = (item.type || '').toLowerCase();

  const isVideo = type === 'externalurl' || type === 'externaltool' ||
    title.includes('video') || title.includes('watch') || title.includes('youtube') ||
    title.includes('vimeo') || title.includes('loom');

  const isPdf = type === 'file' ||
    title.includes('.pdf') || title.includes('workbook') || title.includes('pdf') ||
    title.includes('activity sheet') || title.includes('worksheet');

  // Component categories for language courses
  const isNovelComponent = title.includes('novel') || title.includes('boek') || title.includes('reading');
  const isPoemComponent = title.includes('poem') || title.includes('gedig') || title.includes('poetry') || title.includes('verse');
  const isLanguageComponent = !isNovelComponent && !isPoemComponent &&
    (title.includes('language') || title.includes('grammar') || title.includes('taal') ||
     title.includes('comprehension') || title.includes('writing') || title.includes('oral'));

  return { isVideo, isPdf, isNovelComponent, isPoemComponent, isLanguageComponent };
}

// Analyze language course modules and produce 2-week block analysis
function analyzeLanguageBlocks(modules, foundationPhase) {
  // Group modules by week block
  const blockMap = {};
  for (const mod of modules) {
    const block = parseWeekBlock(mod.name);
    if (!block) continue;
    const key = `${block.weekStart}-${block.weekEnd}`;
    if (!blockMap[key]) {
      blockMap[key] = { weekStart: block.weekStart, weekEnd: block.weekEnd, key, items: [], moduleName: mod.name };
    }
    blockMap[key].items.push(...(mod.items || []));
  }

  // For each block, validate required components
  return Object.values(blockMap)
    .sort((a, b) => a.weekStart - b.weekStart)
    .map(block => {
      const classified = block.items.map(classifyItem);

      const hasLanguageVideo = classified.some(c => c.isVideo && (c.isLanguageComponent || (!c.isNovelComponent && !c.isPoemComponent)));
      const hasNovelVideo = classified.some(c => c.isVideo && c.isNovelComponent);
      const hasPoemVideo = classified.some(c => c.isVideo && c.isPoemComponent);
      const hasPdf = classified.some(c => c.isPdf);

      const errors = [];
      if (!hasLanguageVideo) errors.push({ type: 'missing_video', component: 'Language', label: 'Language video missing' });
      if (!hasNovelVideo) errors.push({ type: 'missing_video', component: 'Novel', label: 'Novel video missing' });
      if (!hasPoemVideo) errors.push({ type: 'missing_video', component: 'Poems', label: 'Poems video missing' });
      if (foundationPhase && !hasPdf) errors.push({ type: 'missing_pdf', component: 'Workbook', label: 'PDF Workbook missing (Foundation Phase)' });

      const totalItems = block.items.length;
      const complete = errors.length === 0;

      return {
        key: block.key,
        label: block.weekStart === block.weekEnd
          ? `Week ${block.weekStart}`
          : `Weeks ${block.weekStart} & ${block.weekEnd}`,
        weekStart: block.weekStart,
        weekEnd: block.weekEnd,
        moduleName: block.moduleName,
        totalItems,
        hasLanguageVideo,
        hasNovelVideo,
        hasPoemVideo,
        hasPdf,
        errors,
        complete,
      };
    });
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const domain = Deno.env.get('CANVAS_DOMAIN');
    const token = Deno.env.get('CANVAS_API_TOKEN');
    if (!domain || !token) return Response.json({ error: 'Canvas credentials not configured' }, { status: 500 });

    const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

    const STAFF_IDS = ['929', '957', '1010', '924', '1019', '961'];

    // Fetch user profiles
    const staffProfiles = await Promise.all(STAFF_IDS.map(async (id) => {
      const res = await fetch(`https://${cleanDomain}/api/v1/users/${id}/profile`, { headers });
      if (!res.ok) return { id, full_name: `User ${id}`, email: '', avatar_url: '' };
      const p = await res.json();
      return { id, full_name: p.name || p.sortable_name || `User ${id}`, email: p.login_id || p.primary_email || '', avatar_url: p.avatar_url || '' };
    }));

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // For each staff member, get their courses
    const staffData = await Promise.all(staffProfiles.map(async (staffMember) => {
      const enrollments = await fetchAll(
        `https://${cleanDomain}/api/v1/users/${staffMember.id}/enrollments?type[]=TeacherEnrollment&state[]=active&state[]=completed&state[]=creation_pending&state[]=inactive&per_page=100`,
        headers
      );

      const courseIds = [...new Set(enrollments.map(e => String(e.course_id)))].filter(Boolean);

      const courses = await Promise.all(courseIds.map(async (courseId) => {
        const courseRes = await fetch(
          `https://${cleanDomain}/api/v1/courses/${courseId}?include[]=term&include[]=teachers&include[]=account`,
          headers
        );
        if (!courseRes.ok) return null;
        const course = await courseRes.json();

        const isLang = isLanguageCourse(course.name || '');
        const foundationPhase = isFoundationPhase(course);

        // Fetch modules with items
        const modules = await fetchAll(
          `https://${cleanDomain}/api/v1/courses/${courseId}/modules?include[]=items&per_page=100`,
          headers
        );

        // Enrich modules with item details (type info)
        const modulesWithItems = modules.map(mod => ({
          ...mod,
          items: (mod.items || []).map(item => ({
            id: String(item.id),
            title: item.title || '',
            type: item.type || '',
            url: item.url || '',
            published: item.published !== false,
          })),
        }));

        // Recent assignment changes
        const assignments = await fetchAll(
          `https://${cleanDomain}/api/v1/courses/${courseId}/assignments?per_page=100&order_by=due_at`,
          headers
        );

        const recentAssignments = assignments
          .filter(a => {
            const createdAt = a.created_at ? new Date(a.created_at) : null;
            const updatedAt = a.updated_at ? new Date(a.updated_at) : null;
            return (createdAt && createdAt >= thirtyDaysAgo) || (updatedAt && updatedAt >= thirtyDaysAgo);
          })
          .map(a => ({
            id: String(a.id),
            title: a.name || 'Untitled',
            due_date: a.due_at || null,
            points_possible: a.points_possible ?? null,
            created_at: a.created_at || null,
            updated_at: a.updated_at || null,
            published: a.published !== false,
          }));

        // Language block analysis
        const languageBlocks = isLang ? analyzeLanguageBlocks(modulesWithItems, foundationPhase) : [];

        // Overall module progress: count modules that have at least 1 item
        const totalModules = modulesWithItems.length;
        const modulesWithContent = modulesWithItems.filter(m => (m.items || []).length > 0).length;

        return {
          id: String(course.id),
          title: course.name || '',
          course_code: course.course_code || '',
          account_id: String(course.account_id || ''),
          status: course.workflow_state === 'available' ? 'active' : course.workflow_state === 'completed' ? 'completed' : 'archived',
          term: course.term ? { id: String(course.term.id), name: course.term.name } : null,
          isLanguage: isLang,
          isFoundationPhase: foundationPhase,
          totalModules,
          modulesWithContent,
          totalAssignments: assignments.length,
          recent_changes: recentAssignments,
          languageBlocks,
          // Error summary (only flag missing video for all, missing PDF for foundation)
          blockErrors: languageBlocks.flatMap(b => b.errors),
          hasErrors: languageBlocks.some(b => b.errors.length > 0),
        };
      }));

      const validCourses = courses.filter(Boolean);

      return {
        id: staffMember.id,
        full_name: staffMember.full_name,
        email: staffMember.email,
        avatar_url: staffMember.avatar_url || '',
        courses: validCourses,
        total_courses: validCourses.length,
        total_recent_changes: validCourses.reduce((sum, c) => sum + c.recent_changes.length, 0),
      };
    }));

    // Collect all unique terms
    const termsMap = {};
    staffData.forEach(s => {
      s.courses.forEach(c => {
        if (c.term) termsMap[c.term.id] = c.term;
      });
    });
    const terms = Object.values(termsMap).sort((a, b) => a.name.localeCompare(b.name));

    return Response.json({ staff: staffData, terms });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});