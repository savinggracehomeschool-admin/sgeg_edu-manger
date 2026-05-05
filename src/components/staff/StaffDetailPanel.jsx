import React, { useState, useMemo, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow } from 'date-fns';
import {
  ChevronRight, ChevronDown, HelpCircle, FileText, Link2, Video,
  ExternalLink, CheckCircle2, Loader2, Clock, AlertTriangle,
} from 'lucide-react';
import { api } from '@/api/apiClient';
import { getCurrentTeachingWeek, isModuleOverdue } from '@/lib/termConfig';

// ── Term constants ─────────────────────────────────────────────────────────────
const TERM_WEEKS  = { 1: 7, 2: 9, 3: 7, 4: 7 };
const TERM_LABELS = { 1: 'Term 1', 2: 'Term 2', 3: 'Term 3', 4: 'Term 4' };
const TERM_STYLE  = {
  1: { header: 'bg-violet-50 border-violet-200', text: 'text-violet-700',  pill: 'bg-violet-100 text-violet-700 border-violet-200'  },
  2: { header: 'bg-blue-50   border-blue-200',   text: 'text-blue-700',    pill: 'bg-blue-100   text-blue-700   border-blue-200'    },
  3: { header: 'bg-teal-50   border-teal-200',   text: 'text-teal-700',    pill: 'bg-teal-100   text-teal-700   border-teal-200'    },
  4: { header: 'bg-amber-50  border-amber-200',  text: 'text-amber-700',   pill: 'bg-amber-100  text-amber-700  border-amber-200'   },
};

// ── TermPills: shows T1/T2/T3/T4 badges with global completion state ───────────
function TermPills({ termProgress, small = false }) {
  const terms = [1, 2, 3, 4].filter(t => termProgress[t]);
  if (!terms.length) return null;
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {terms.map(t => {
        const tp  = termProgress[t];
        const sty = TERM_STYLE[t];
        const complete = tp.globalDone === tp.total && tp.total > 0;
        const partial  = tp.globalDone > 0 && !complete;
        return (
          <span key={t} className={`inline-flex items-center gap-1 font-bold rounded-lg border ${
            small ? 'text-[10px] px-1.5 py-0.5' : 'text-xs px-2 py-1'
          } ${complete ? 'bg-blue-500 text-white border-blue-500'
              : partial ? `${sty.pill}`
              : 'bg-gray-50 text-gray-400 border-gray-200'}`}>
            T{t}
            <span className="opacity-80 font-medium">
              {complete ? '✓' : `${tp.globalDone}/${tp.total}`}
            </span>
          </span>
        );
      })}
    </div>
  );
}

// ── Build term progress map from modules + global completion set ───────────────
function buildTermProgress(modules, globalModuleIds) {
  const result = {};
  for (const t of [1, 2, 3, 4]) {
    const termMods = (modules || []).filter(m => m.termNumber === t);
    if (!termMods.length) continue;
    const globalDone = termMods.filter(m => globalModuleIds.has(String(m.id))).length;
    result[t] = { total: termMods.length, globalDone };
  }
  return result;
}

export default function StaffDetailPanel({ staff, onBack }) {
  const [selectedCourseId, setSelectedCourseId]     = useState(null);
  const [selectedSubAccount, setSelectedSubAccount] = useState(null);
  const [expandedModules, setExpandedModules]       = useState({});
  const [selectedGrade, setSelectedGrade]           = useState('all');
  const [activeTab, setActiveTab]                   = useState('modules');

  const queryClient = useQueryClient();

  const [savingModuleId,       setSavingModuleId]       = useState(null);
  const [savingGlobalModuleId, setSavingGlobalModuleId] = useState(null);
  const [savingQuizId,         setSavingQuizId]         = useState(null);
  const [savingAssignmentId,   setSavingAssignmentId]   = useState(null);

  const courses        = staff?.courses || [];
  const selectedCourse = selectedCourseId ? courses.find(c => c.id === selectedCourseId) ?? null : null;

  // ── Read from the shared React Query cache (same keys as dashboard) ──────────
  // If the dashboard has already fetched these, the panel gets them instantly.
  const { data: allModuleCompletions = [],     isLoading: modulesLoading     } = useQuery({
    queryKey: ['module-completions-all'],
    queryFn:  () => api.entities.StaffModuleCompletion.list('', 5000),
    staleTime: 60_000,
  });
  const { data: allQuizCompletions = [],       isLoading: quizzesLoading     } = useQuery({
    queryKey: ['quiz-completions-all'],
    queryFn:  () => api.entities.StaffQuizCompletion.list('', 5000),
    staleTime: 60_000,
  });
  const { data: allAssignmentCompletions = [], isLoading: assignmentsLoading } = useQuery({
    queryKey: ['assignment-completions-all'],
    queryFn:  () => api.entities.StaffAssignmentCompletion.list('', 5000),
    staleTime: 60_000,
  });

  const completionsLoading       = modulesLoading || quizzesLoading || assignmentsLoading;
  const completionLoading        = completionsLoading;
  const quizCompletionLoading    = completionsLoading;
  const assignmentCompletionLoading = completionsLoading;

  const staffId   = String(staff?.id || '');
  const courseIds = useMemo(
    () => new Set((staff?.courses || []).map(c => String(c.id))),
    [staff?.courses]
  );

  // ── Derive per-staff, per-course maps — all in-memory, no API calls ──────────
  const allPersonalCompletions = useMemo(
    () => allModuleCompletions.filter(r => r.staff_id === staffId && courseIds.has(String(r.course_id))),
    [allModuleCompletions, staffId, courseIds]
  );
  const allGlobalCompletions = useMemo(
    () => allModuleCompletions.filter(r => r.staff_id === '__global__' && courseIds.has(String(r.course_id))),
    [allModuleCompletions, courseIds]
  );

  const completionMap = useMemo(() => {
    if (!selectedCourseId) return {};
    const map = {};
    allPersonalCompletions
      .filter(r => String(r.course_id) === String(selectedCourseId))
      .forEach(r => { map[String(r.module_id)] = r.id; });
    return map;
  }, [selectedCourseId, allPersonalCompletions]);

  const globalCompletionMap = useMemo(() => {
    if (!selectedCourseId) return {};
    const map = {};
    allGlobalCompletions
      .filter(r => String(r.course_id) === String(selectedCourseId))
      .forEach(r => { map[String(r.module_id)] = r.id; });
    return map;
  }, [selectedCourseId, allGlobalCompletions]);

  const quizCompletionMap = useMemo(() => {
    if (!selectedCourseId) return {};
    const map = {};
    allQuizCompletions
      .filter(r => r.staff_id === staffId && String(r.course_id) === String(selectedCourseId))
      .forEach(r => { map[String(r.quiz_id)] = r.id; });
    return map;
  }, [selectedCourseId, allQuizCompletions, staffId]);

  const assignmentCompletionMap = useMemo(() => {
    if (!selectedCourseId) return {};
    const map = {};
    allAssignmentCompletions
      .filter(r => r.staff_id === staffId && String(r.course_id) === String(selectedCourseId))
      .forEach(r => { map[String(r.assignment_id)] = r.id; });
    return map;
  }, [selectedCourseId, allAssignmentCompletions, staffId]);

  // ── Callbacks ─────────────────────────────────────────────────────────────
  const toggleGlobalModuleComplete = useCallback(async (module, e) => {
    e.stopPropagation();
    if (savingGlobalModuleId) return;
    const moduleId = String(module.id);
    const existing = globalCompletionMap[moduleId];
    setSavingGlobalModuleId(moduleId);
    try {
      if (existing) {
        await api.entities.StaffModuleCompletion.delete(existing);
        queryClient.setQueryData(['module-completions-all'], (old = []) => old.filter(r => r.id !== existing));
      } else {
        const record = await api.entities.StaffModuleCompletion.create({
          completion_key: `__global__-${selectedCourseId}-${moduleId}`,
          staff_id: '__global__', staff_name: 'School',
          course_id: String(selectedCourseId), course_title: selectedCourse?.title || '',
          module_id: moduleId, module_name: module.name || '',
          term_number: module.termNumber || null,
          completed_at: new Date().toISOString(),
        });
        queryClient.setQueryData(['module-completions-all'], (old = []) => [...old, record]);
      }
    } catch (err) { console.error(err); }
    finally { setSavingGlobalModuleId(null); }
  }, [selectedCourseId, selectedCourse, globalCompletionMap, savingGlobalModuleId, queryClient]);

  const toggleModuleConfirm = useCallback(async (module, e) => {
    e.stopPropagation();
    if (!staff?.id || savingModuleId) return;
    const moduleId = String(module.id);
    const existing = completionMap[moduleId];
    setSavingModuleId(moduleId);
    try {
      if (existing) {
        await api.entities.StaffModuleCompletion.delete(existing);
        queryClient.setQueryData(['module-completions-all'], (old = []) => old.filter(r => r.id !== existing));
      } else {
        const record = await api.entities.StaffModuleCompletion.create({
          completion_key: `${staff.id}-${selectedCourseId}-${moduleId}`,
          staff_id: String(staff.id), staff_name: staff.full_name || '',
          course_id: String(selectedCourseId), course_title: selectedCourse?.title || '',
          module_id: moduleId, module_name: module.name || '',
          term_number: module.termNumber || null,
          completed_at: new Date().toISOString(),
        });
        queryClient.setQueryData(['module-completions-all'], (old = []) => [...old, record]);
      }
    } catch (err) { console.error(err); }
    finally { setSavingModuleId(null); }
  }, [staff, selectedCourseId, selectedCourse, completionMap, savingModuleId, queryClient]);

  const toggleQuizComplete = useCallback(async (quiz, e) => {
    e.stopPropagation();
    if (!staff?.id || savingQuizId) return;
    const quizId = String(quiz.id);
    const existing = quizCompletionMap[quizId];
    setSavingQuizId(quizId);
    try {
      if (existing) {
        await api.entities.StaffQuizCompletion.delete(existing);
        queryClient.setQueryData(['quiz-completions-all'], (old = []) => old.filter(r => r.id !== existing));
      } else {
        const record = await api.entities.StaffQuizCompletion.create({
          completion_key: `${staff.id}-${selectedCourseId}-${quizId}`,
          staff_id: String(staff.id), staff_name: staff.full_name || '',
          course_id: String(selectedCourseId), course_title: selectedCourse?.title || '',
          quiz_id: quizId, quiz_title: quiz.title || '',
          completed_at: new Date().toISOString(),
        });
        queryClient.setQueryData(['quiz-completions-all'], (old = []) => [...old, record]);
      }
    } catch (err) { console.error(err); }
    finally { setSavingQuizId(null); }
  }, [staff, selectedCourseId, selectedCourse, quizCompletionMap, savingQuizId, queryClient]);

  const toggleAssignmentComplete = useCallback(async (assignment, e) => {
    e.stopPropagation();
    if (!staff?.id || savingAssignmentId) return;
    const assignmentId = String(assignment.id);
    const existing = assignmentCompletionMap[assignmentId];
    setSavingAssignmentId(assignmentId);
    try {
      if (existing) {
        await api.entities.StaffAssignmentCompletion.delete(existing);
        queryClient.setQueryData(['assignment-completions-all'], (old = []) => old.filter(r => r.id !== existing));
      } else {
        const record = await api.entities.StaffAssignmentCompletion.create({
          completion_key: `${staff.id}-${selectedCourseId}-${assignmentId}`,
          staff_id: String(staff.id), staff_name: staff.full_name || '',
          course_id: String(selectedCourseId), course_title: selectedCourse?.title || '',
          assignment_id: assignmentId, assignment_title: assignment.title || '',
          completed_at: new Date().toISOString(),
        });
        queryClient.setQueryData(['assignment-completions-all'], (old = []) => [...old, record]);
      }
    } catch (err) { console.error(err); }
    finally { setSavingAssignmentId(null); }
  }, [staff, selectedCourseId, selectedCourse, assignmentCompletionMap, savingAssignmentId, queryClient]);

  // Current teaching week — used for overdue detection
  const current = getCurrentTeachingWeek();

  if (!staff) return (
    <div className="flex items-center justify-center h-64 text-gray-400 text-sm">Select a staff member</div>
  );

  // ── Pure helpers ───────────────────────────────────────────────────────────
  const extractGrade = (course) => {
    const text = `${course.sub_account_name || ''} ${course.title || ''}`;
    const m = text.match(/gr(?:aad|ade)?\s*(\d+)/i) || text.match(/\bgr\.?\s*(\d+)\b/i);
    return m ? `Grade ${m[1]}` : null;
  };
  const accentColor = (name) => {
    if (!name) return '#94a3b8';
    const n = name.toLowerCase();
    if (n.includes('remedial'))  return '#f97316';
    if (n.includes('special'))   return '#f59e0b';
    if (n.includes('cambridge')) return '#8b5cf6';
    if (n.includes('afrikaans')) return '#22c55e';
    return '#007A87';
  };
  const normalizeKey = (name) => {
    if (!name) return 'Other';
    const n = name.toLowerCase();
    if (n.includes('caps') || n.includes('kabv')) return 'CAPS';
    return name;
  };
  const getItemIcon = (type) => {
    switch (type?.toLowerCase()) {
      case 'quiz':        return <HelpCircle className="w-3.5 h-3.5 text-blue-500" />;
      case 'page':        return <FileText   className="w-3.5 h-3.5 text-amber-500" />;
      case 'externalurl': return <Link2      className="w-3.5 h-3.5 text-teal-500" />;
      case 'externaltool':
      case 'video':       return <Video      className="w-3.5 h-3.5 text-purple-500" />;
      default:            return <FileText   className="w-3.5 h-3.5 text-gray-400" />;
    }
  };

  // ── Derived data ───────────────────────────────────────────────────────────
  const subAccountMap = courses.reduce((acc, course) => {
    const key = normalizeKey(course.sub_account_name || 'Other');
    if (!acc[key]) acc[key] = [];
    acc[key].push(course);
    return acc;
  }, {});

  const subAccountKeys = Object.keys(subAccountMap).sort((a, b) => {
    const aA = a.toLowerCase().includes('afrikaans');
    const bA = b.toLowerCase().includes('afrikaans');
    if (aA && !bA) return -1; if (!aA && bA) return 1;
    return a.localeCompare(b);
  });

  const subAccountCourses = selectedSubAccount ? (subAccountMap[selectedSubAccount] || []) : [];
  const grades = ['all', ...new Set(
    subAccountCourses.map(extractGrade).filter(Boolean)
      .sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)))
  )];
  const filteredCourses = selectedGrade === 'all'
    ? subAccountCourses
    : subAccountCourses.filter(c => extractGrade(c) === selectedGrade);

  // Global module ID sets (per course) for pill computation
  const globalIdsByCourse = courses.reduce((acc, c) => {
    acc[String(c.id)] = new Set(
      allGlobalCompletions
        .filter(r => String(r.course_id) === String(c.id))
        .map(r => String(r.module_id))
    );
    return acc;
  }, {});

  // Level 1 aggregate stats across all courses
  const totalModulesAll     = courses.reduce((s, c) => s + (c.modules?.length || 0), 0);
  const totalQuizzesAll     = courses.reduce((s, c) => s + (c.quizzes?.length || 0), 0);
  const totalAssignmentsAll = courses.reduce((s, c) => s + (c.assignments?.length || 0), 0);
  const globalDoneAll       = allGlobalCompletions.length;

  // ── Breadcrumb ─────────────────────────────────────────────────────────────
  const Breadcrumb = () => (
    <div className="flex items-center gap-1.5 text-xs text-blue-300 flex-wrap">
      <button onClick={onBack} className="hover:text-white transition-colors font-medium">Staff</button>
      <ChevronRight className="w-3 h-3 opacity-50" />
      <button
        onClick={() => { setSelectedSubAccount(null); setSelectedCourseId(null); setSelectedGrade('all'); }}
        className={`transition-colors font-medium ${selectedSubAccount ? 'hover:text-white' : 'text-white'}`}
      >{staff.full_name}</button>
      {selectedSubAccount && (<>
        <ChevronRight className="w-3 h-3 opacity-50" />
        <button
          onClick={() => { setSelectedCourseId(null); setSelectedGrade('all'); }}
          className={`transition-colors font-medium ${selectedCourseId ? 'hover:text-white' : 'text-white'}`}
        >{selectedSubAccount}</button>
      </>)}
      {selectedCourseId && (<>
        <ChevronRight className="w-3 h-3 opacity-50" />
        <span className="text-white font-medium truncate max-w-[180px]">{selectedCourse?.title}</span>
      </>)}
    </div>
  );

  // ── Module row (used in Level 3) ───────────────────────────────────────────
  const ModuleRow = ({ module }) => {
    const isGDone    = !!globalCompletionMap[String(module.id)];
    const isPDone    = !!completionMap[String(module.id)];
    const isExpanded = expandedModules[module.id];
    const isSavingG  = savingGlobalModuleId === String(module.id);
    const isSavingP  = savingModuleId === String(module.id);
    const isOverdue  = !isGDone && isModuleOverdue(module, current);
    return (
      <div className={`bg-white ${isOverdue ? 'border-l-4 border-red-400' : isGDone ? 'border-l-4 border-blue-400' : isPDone ? 'border-l-4 border-emerald-400' : ''}`}>
        <div className="flex items-center gap-2.5 px-3 py-3">
          {/* Blue = school-wide */}
          <button onClick={(e) => toggleGlobalModuleComplete(module, e)} disabled={isSavingG}
            title="School-wide completion"
            className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
              isSavingG ? 'border-gray-300 bg-gray-50'
              : isGDone  ? 'bg-blue-500 border-blue-500 hover:bg-blue-600'
                         : 'border-blue-300 bg-white hover:border-blue-400'}`}>
            {isSavingG ? <Loader2 className="w-2.5 h-2.5 text-gray-400 animate-spin" />
                       : isGDone ? <CheckCircle2 className="w-3 h-3 text-white" /> : null}
          </button>
          {/* Green = personal */}
          <button onClick={(e) => toggleModuleConfirm(module, e)} disabled={isSavingP || completionLoading}
            title="My personal completion"
            className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
              isSavingP ? 'border-gray-300 bg-gray-50'
              : isPDone  ? 'bg-emerald-500 border-emerald-500 hover:bg-emerald-600'
                         : 'border-gray-300 bg-white hover:border-emerald-400'}`}>
            {isSavingP ? <Loader2 className="w-2.5 h-2.5 text-gray-400 animate-spin" />
                       : isPDone ? <CheckCircle2 className="w-3 h-3 text-white" /> : null}
          </button>
          {/* Expand button with week label + name */}
          <button
            onClick={() => setExpandedModules(p => ({ ...p, [module.id]: !p[module.id] }))}
            className="flex-1 flex items-center gap-2 text-left min-w-0"
          >
            {module.weekInTerm != null && (
              <span className={`text-[10px] font-bold shrink-0 w-9 ${isOverdue ? 'text-red-500' : 'text-gray-400'}`}>
                Wk {module.weekInTerm}
                {isOverdue && ' ⚠'}
              </span>
            )}
            <span className={`text-sm font-medium truncate ${isGDone && isPDone ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
              {module.name || 'Untitled Module'}
            </span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${module.published ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>
              {module.published ? 'Live' : 'Draft'}
            </span>
            {module.items?.length > 0 && <span className="text-xs text-gray-400">{module.items.length}</span>}
            {module.items?.length > 0 && (
              <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                onClick={() => setExpandedModules(p => ({ ...p, [module.id]: !p[module.id] }))} />
            )}
          </div>
        </div>
        {isExpanded && module.items?.length > 0 && (
          <div className="border-t border-gray-50 bg-gray-50 px-4 py-2 space-y-1">
            {module.items.map((item, idx) => (
              <a key={idx} href={item.html_url || '#'} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-white border border-gray-100 hover:border-gray-200 transition-colors">
                {getItemIcon(item.type)}
                <span className="text-xs text-gray-700 flex-1 truncate">{item.title || 'Untitled'}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${item.published ? 'text-emerald-600' : 'text-gray-400'}`}>
                  {item.published ? 'Live' : 'Draft'}
                </span>
              </a>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col min-h-full">

      {/* ── Nav header ──────────────────────────────────────────────────────── */}
      <div style={{ backgroundColor: '#0A2240' }} className="px-6 pt-5 pb-6 shrink-0">
        <Breadcrumb />
        <div className="mt-4">
          <h2 className="text-white font-bold text-xl leading-tight">
            {selectedCourseId
              ? selectedCourse?.html_url
                ? <a href={selectedCourse.html_url} target="_blank" rel="noopener noreferrer"
                    className="hover:text-blue-200 transition-colors inline-flex items-center gap-2 group">
                    {selectedCourse?.title || 'Course'}
                    <ExternalLink className="w-4 h-4 opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
                  </a>
                : (selectedCourse?.title || 'Course')
              : selectedSubAccount ? selectedSubAccount : staff.full_name}
          </h2>
          {!selectedCourseId && !selectedSubAccount && (
            <p className="text-blue-300 text-sm mt-1">{staff.email} · {courses.length} course{courses.length !== 1 ? 's' : ''}</p>
          )}
          {selectedSubAccount && !selectedCourseId && (
            <p className="text-blue-300 text-sm mt-1">{subAccountCourses.length} course{subAccountCourses.length !== 1 ? 's' : ''}</p>
          )}
          {selectedCourseId && selectedCourse && (
            <p className="text-blue-300 text-sm mt-1">
              {selectedCourse.curriculum}{selectedCourse.phase ? ` · ${selectedCourse.phase}` : ''}
              {selectedCourse.course_code ? ` · ${selectedCourse.course_code}` : ''}
            </p>
          )}
          {/* Term pills in header (Level 3 only) */}
          {selectedCourseId && (() => {
            const tp = buildTermProgress(selectedCourse?.modules, new Set(Object.keys(globalCompletionMap)));
            return Object.keys(tp).length > 0 ? (
              <div className="mt-3"><TermPills termProgress={tp} /></div>
            ) : null;
          })()}
        </div>
      </div>

      {/* ── Page content ────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto bg-gray-50">

        {/* ══ LEVEL 3: Course detail ══════════════════════════════════════════ */}
        {selectedCourseId ? (
          <div>
            {/* Tab bar */}
            <div className="bg-white border-b border-gray-100 px-6">
              <div className="flex gap-1">
                {[
                  { key: 'modules',     label: 'Modules',    count: selectedCourse?.modules?.length ?? 0 },
                  { key: 'quizzes',     label: 'Quizzes',    count: selectedCourse?.quizzes?.length ?? 0 },
                  { key: 'assignments', label: 'Assignments', count: selectedCourse?.assignments?.length ?? 0 },
                ].map(tab => (
                  <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-2 px-4 py-3.5 text-sm font-semibold border-b-2 transition-all ${
                      activeTab === tab.key ? 'border-teal-500 text-teal-600' : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                    style={activeTab === tab.key ? { borderBottomColor: '#007A87', color: '#007A87' } : {}}>
                    {tab.label}
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${activeTab === tab.key ? 'bg-teal-50 text-teal-600' : 'bg-gray-100 text-gray-500'}`}>
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {selectedCourse?.last_synced_at && (
              <div className="px-6 py-2 bg-white border-b border-gray-50 flex items-center justify-end gap-1.5 text-xs text-gray-400">
                <Clock className="w-3 h-3" />
                Synced {formatDistanceToNow(new Date(selectedCourse.last_synced_at), { addSuffix: true })}
              </div>
            )}

            <div className="px-6 py-5 space-y-3">

              {/* ── MODULES tab: grouped by term ─────────────────────────── */}
              {activeTab === 'modules' && (() => {
                const mods = selectedCourse?.modules || [];
                const termGroups = { 1: [], 2: [], 3: [], 4: [] };
                const unassigned = [];
                for (const mod of mods) {
                  if (mod.termNumber >= 1 && mod.termNumber <= 4) termGroups[mod.termNumber].push(mod);
                  else unassigned.push(mod);
                }
                for (const t of [1, 2, 3, 4]) {
                  termGroups[t].sort((a, b) => (a.weekInTerm ?? a.position ?? 99) - (b.weekInTerm ?? b.position ?? 99));
                }
                const totalMods  = mods.length;
                const globalDone = Object.keys(globalCompletionMap).length;
                const persoDone  = Object.keys(completionMap).length;
                return (
                  <div className="space-y-4">
                    {/* Dual progress bars */}
                    {totalMods > 0 && (
                      <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 space-y-2.5">
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-semibold text-blue-600 flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-full bg-blue-500 inline-block" /> School Progress
                            </span>
                            <span className="text-xs font-bold text-blue-600">{globalDone}/{totalMods}</span>
                          </div>
                          <div className="w-full h-1.5 bg-gray-100 rounded-full">
                            <div className="h-full bg-blue-500 rounded-full transition-all duration-500"
                              style={{ width: `${totalMods ? Math.round(globalDone / totalMods * 100) : 0}%` }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> My Progress
                            </span>
                            <span className="text-xs font-bold text-emerald-600">{persoDone}/{totalMods}</span>
                          </div>
                          <div className="w-full h-1.5 bg-gray-100 rounded-full">
                            <div className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                              style={{ width: `${totalMods ? Math.round(persoDone / totalMods * 100) : 0}%` }} />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Terms 1–4 */}
                    {[1, 2, 3, 4].map(termNum => {
                      const termMods = termGroups[termNum];
                      if (!termMods.length) return null;
                      const sty     = TERM_STYLE[termNum];
                      const gDone   = termMods.filter(m => globalCompletionMap[String(m.id)]).length;
                      const pDone   = termMods.filter(m => completionMap[String(m.id)]).length;
                      const gAll    = gDone === termMods.length;
                      const overdue = termMods.filter(m => isModuleOverdue(m, current) && !globalCompletionMap[String(m.id)]).length;
                      return (
                        <div key={termNum} className={`rounded-xl overflow-hidden border shadow-sm ${overdue > 0 && !gAll ? 'border-red-300' : 'border-gray-200'}`}>
                          {/* Term header */}
                          <div className={`flex items-center justify-between px-4 py-2.5 border-b ${
                            gAll      ? 'bg-blue-500 border-blue-500'
                            : overdue > 0 ? 'bg-red-50 border-red-200'
                            : sty.header}`}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-sm font-bold ${gAll ? 'text-white' : overdue > 0 ? 'text-red-700' : sty.text}`}>
                                {TERM_LABELS[termNum]}
                              </span>
                              <span className={`text-[10px] font-medium ${gAll ? 'text-blue-100' : 'text-gray-400'}`}>
                                {TERM_WEEKS[termNum]} weeks
                              </span>
                              {gAll && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/25 text-white font-bold">
                                  Complete ✓
                                </span>
                              )}
                              {overdue > 0 && !gAll && (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold border border-red-200">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  {overdue} week{overdue !== 1 ? 's' : ''} overdue
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-xs font-semibold">
                              <span className={gAll ? 'text-blue-100' : overdue > 0 ? 'text-red-600' : 'text-blue-600'}>{gDone}/{termMods.length} school</span>
                              <span className={gAll ? 'text-blue-100' : 'text-emerald-600'}>{pDone}/{termMods.length} mine</span>
                            </div>
                          </div>
                          {/* Module rows */}
                          <div className="divide-y divide-gray-50">
                            {termMods.map(mod => <ModuleRow key={mod.id} module={mod} />)}
                          </div>
                        </div>
                      );
                    })}

                    {/* Unassigned modules */}
                    {unassigned.length > 0 && (
                      <div className="rounded-xl overflow-hidden border border-gray-200 shadow-sm">
                        <div className="px-4 py-2.5 bg-gray-100 border-b border-gray-200">
                          <span className="text-sm font-bold text-gray-600">Other Modules</span>
                          <span className="text-xs text-gray-400 ml-2">(no term detected)</span>
                        </div>
                        <div className="divide-y divide-gray-50">
                          {unassigned.map(mod => <ModuleRow key={mod.id} module={mod} />)}
                        </div>
                      </div>
                    )}

                    {mods.length === 0 && (
                      <p className="text-sm text-gray-400 text-center py-10">No modules in this course</p>
                    )}
                  </div>
                );
              })()}

              {/* ── QUIZZES tab ──────────────────────────────────────────── */}
              {activeTab === 'quizzes' && (
                <>
                  {selectedCourse?.quizzes?.length > 0 ? (
                    <div className="space-y-2">
                      <div className="bg-white rounded-xl border border-gray-100 px-4 py-3">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> My Progress
                          </span>
                          <span className="text-xs font-bold text-emerald-600">
                            {Object.keys(quizCompletionMap).length}/{selectedCourse.quizzes.length}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-gray-100 rounded-full">
                          <div className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${Math.round(Object.keys(quizCompletionMap).length / selectedCourse.quizzes.length * 100)}%` }} />
                        </div>
                      </div>
                      {selectedCourse.quizzes.map(quiz => {
                        const isDone   = !!quizCompletionMap[String(quiz.id)];
                        const isSaving = savingQuizId === String(quiz.id);
                        return (
                          <div key={quiz.id} className={`bg-white rounded-xl border flex items-center gap-3 px-4 py-3 ${isDone ? 'border-l-4 border-emerald-400' : 'border-gray-100'}`}>
                            <button onClick={(e) => toggleQuizComplete(quiz, e)} disabled={isSaving || quizCompletionLoading}
                              className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                                isSaving ? 'border-gray-300 bg-gray-50'
                                : isDone  ? 'bg-emerald-500 border-emerald-500 hover:bg-emerald-600'
                                          : 'border-gray-300 bg-white hover:border-emerald-400'}`}>
                              {isSaving ? <Loader2 className="w-2.5 h-2.5 text-gray-400 animate-spin" />
                                        : isDone ? <CheckCircle2 className="w-3 h-3 text-white" /> : null}
                            </button>
                            <div className="flex-1 min-w-0">
                              <p className={`text-sm font-medium truncate ${isDone ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
                                {quiz.title || 'Untitled Quiz'}
                              </p>
                              <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-2">
                                {quiz.points_possible > 0 && <span>{quiz.points_possible} pts</span>}
                                {quiz.question_count > 0 && <span>{quiz.question_count} questions</span>}
                                {quiz.time_limit && <span>{quiz.time_limit} min</span>}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${quiz.published ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>
                                {quiz.published ? 'Live' : 'Draft'}
                              </span>
                              {quiz.html_url && (
                                <a href={quiz.html_url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
                                  className="text-gray-300 hover:text-teal-500 transition-colors p-1">
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 text-center py-10">No quizzes in this course</p>
                  )}
                </>
              )}

              {/* ── ASSIGNMENTS tab ─────────────────────────────────────── */}
              {activeTab === 'assignments' && (
                <>
                  {selectedCourse?.assignments?.length > 0 ? (
                    <div className="space-y-2">
                      <div className="bg-white rounded-xl border border-gray-100 px-4 py-3">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> My Progress
                          </span>
                          <span className="text-xs font-bold text-emerald-600">
                            {Object.keys(assignmentCompletionMap).length}/{selectedCourse.assignments.length}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-gray-100 rounded-full">
                          <div className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${Math.round(Object.keys(assignmentCompletionMap).length / selectedCourse.assignments.length * 100)}%` }} />
                        </div>
                      </div>
                      {selectedCourse.assignments.map(assignment => {
                        const isDone   = !!assignmentCompletionMap[String(assignment.id)];
                        const isSaving = savingAssignmentId === String(assignment.id);
                        return (
                          <div key={assignment.id} className={`bg-white rounded-xl border flex items-center gap-3 px-4 py-3 ${isDone ? 'border-l-4 border-emerald-400' : 'border-gray-100'}`}>
                            <button onClick={(e) => toggleAssignmentComplete(assignment, e)} disabled={isSaving || assignmentCompletionLoading}
                              className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                                isSaving ? 'border-gray-300 bg-gray-50'
                                : isDone  ? 'bg-emerald-500 border-emerald-500 hover:bg-emerald-600'
                                          : 'border-gray-300 bg-white hover:border-emerald-400'}`}>
                              {isSaving ? <Loader2 className="w-2.5 h-2.5 text-gray-400 animate-spin" />
                                        : isDone ? <CheckCircle2 className="w-3 h-3 text-white" /> : null}
                            </button>
                            <div className="flex-1 min-w-0">
                              <p className={`text-sm font-medium truncate ${isDone ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
                                {assignment.title || 'Untitled Assignment'}
                              </p>
                              <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-2">
                                {assignment.points_possible > 0 && <span>{assignment.points_possible} pts</span>}
                                {assignment.due_date && <span>Due {format(new Date(assignment.due_date), 'MMM d')}</span>}
                                {assignment.grading_type && assignment.grading_type !== 'points' && (
                                  <span className="capitalize">{assignment.grading_type.replace(/_/g, ' ')}</span>
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${assignment.published ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>
                                {assignment.published ? 'Live' : 'Draft'}
                              </span>
                              {assignment.html_url && (
                                <a href={assignment.html_url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
                                  className="text-gray-300 hover:text-teal-500 transition-colors p-1">
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 text-center py-10">No assignments in this course</p>
                  )}
                </>
              )}
            </div>
          </div>

        /* ══ LEVEL 2: Course list ════════════════════════════════════════════ */
        ) : selectedSubAccount ? (
          <div>
            {/* Grade filter pills */}
            {grades.length > 1 && (
              <div className="bg-white border-b border-gray-100 px-6 py-3 flex gap-2 overflow-x-auto">
                {grades.map(grade => (
                  <button key={grade} onClick={() => setSelectedGrade(grade)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all"
                    style={selectedGrade === grade
                      ? { backgroundColor: '#007A87', color: 'white' }
                      : { backgroundColor: '#f1f5f9', color: '#475569' }}>
                    {grade === 'all' ? `All (${subAccountCourses.length})` : grade}
                    {grade !== 'all' && (
                      <span className="ml-1 opacity-60">
                        ({subAccountCourses.filter(c => extractGrade(c) === grade).length})
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {filteredCourses.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-10">No courses for this filter</p>
            ) : (
              <div className="divide-y divide-gray-50">
                {filteredCourses.map(course => {
                  const grade = extractGrade(course);
                  const color = accentColor(selectedSubAccount);
                  const globalIds = globalIdsByCourse[String(course.id)] || new Set();
                  const termProgress = buildTermProgress(course.modules || [], globalIds);
                  const overdueCount = current
                    ? (course.modules || []).filter(m => isModuleOverdue(m, current) && !globalIds.has(String(m.id))).length
                    : 0;
                  return (
                    <button key={course.id} onClick={() => setSelectedCourseId(course.id)}
                      className={`w-full flex items-start gap-4 px-6 py-4 bg-white hover:bg-gray-50 transition-colors text-left group ${overdueCount > 0 ? 'border-l-4 border-red-400' : ''}`}>
                      <div className="w-1 h-full min-h-[40px] rounded-full shrink-0 mt-1" style={{ backgroundColor: overdueCount > 0 ? '#ef4444' : color }} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-gray-900 group-hover:text-teal-700 transition-colors truncate">
                            {course.title || 'Untitled Course'}
                          </p>
                          {overdueCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 text-red-600 font-bold border border-red-200 shrink-0">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              {overdueCount} wk{overdueCount !== 1 ? 's' : ''} overdue
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap text-xs text-gray-400">
                          {course.course_code && <span>{course.course_code}</span>}
                          {grade && <span>{grade}</span>}
                          {(course.modules?.length || 0) > 0 && <span>{course.modules.length} mod</span>}
                          {(course.quizzes?.length || 0) > 0 && <span>{course.quizzes.length} quiz</span>}
                          {(course.assignments?.length || 0) > 0 && <span>{course.assignments.length} task</span>}
                        </div>
                        {/* Term pills — Level 2 */}
                        {Object.keys(termProgress).length > 0 && (
                          <div className="mt-2">
                            <TermPills termProgress={termProgress} small />
                          </div>
                        )}
                      </div>
                      {course.html_url && (
                        <a href={course.html_url} target="_blank" rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                          className="p-1.5 text-gray-300 hover:text-teal-500 transition-colors shrink-0 mt-1"
                          title="Open in Canvas">
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-teal-500 transition-colors shrink-0 mt-1" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

        /* ══ LEVEL 1: Curriculum list ════════════════════════════════════════ */
        ) : (
          <div>
            {/* Summary strip */}
            {courses.length > 0 && (
              <div className="bg-white border-b border-gray-100 px-6 py-4">
                <div className="grid grid-cols-3 divide-x divide-gray-100 mb-4">
                  {[
                    { label: 'Modules',     value: totalModulesAll },
                    { label: 'Quizzes',     value: totalQuizzesAll },
                    { label: 'Assignments', value: totalAssignmentsAll },
                  ].map(stat => (
                    <div key={stat.label} className="text-center px-4 first:pl-0 last:pr-0">
                      <p className="text-xl font-bold text-gray-900">{stat.value}</p>
                      <p className="text-xs text-gray-400 font-medium mt-0.5">{stat.label}</p>
                    </div>
                  ))}
                </div>
                {/* Overall term pills across ALL curricula */}
                {(() => {
                  const allGlobalIds = new Set(allGlobalCompletions.map(r => String(r.module_id)));
                  const tp = buildTermProgress(courses.flatMap(c => c.modules || []), allGlobalIds);
                  return Object.keys(tp).length > 0 ? (
                    <div>
                      <p className="text-xs text-gray-400 font-medium mb-1.5">School-wide term progress</p>
                      <TermPills termProgress={tp} />
                    </div>
                  ) : null;
                })()}
              </div>
            )}

            {/* Curriculum list */}
            <div className="divide-y divide-gray-50">
              {subAccountKeys.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-10">No courses assigned</p>
              ) : subAccountKeys.map(key => {
                const currCourses = subAccountMap[key];
                const count       = currCourses.length;
                const color       = accentColor(key);
                const synced      = currCourses.filter(c => c.modules?.length > 0).length;
                // Aggregate term progress across all courses in this curriculum
                const allMods     = currCourses.flatMap(c => c.modules || []);
                const allGIds     = new Set(
                  allGlobalCompletions
                    .filter(r => currCourses.some(c => String(c.id) === String(r.course_id)))
                    .map(r => String(r.module_id))
                );
                const termProgress  = buildTermProgress(allMods, allGIds);
                const overdueInCurr = current
                  ? allMods.filter(m => isModuleOverdue(m, current) && !allGIds.has(String(m.id))).length
                  : 0;
                return (
                  <button key={key}
                    onClick={() => { setSelectedSubAccount(key); setSelectedGrade('all'); }}
                    className="w-full flex items-start gap-4 px-6 py-4 bg-white hover:bg-gray-50 transition-colors text-left group">
                    <div className="w-1 min-h-[40px] rounded-full shrink-0 mt-1" style={{ backgroundColor: overdueInCurr > 0 ? '#ef4444' : color }} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-gray-900 group-hover:text-teal-700 transition-colors">{key}</p>
                        {overdueInCurr > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 text-red-600 font-bold border border-red-200">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            {overdueInCurr} wk{overdueInCurr !== 1 ? 's' : ''} overdue
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">{count} course{count !== 1 ? 's' : ''} · {synced} with content</p>
                      {/* Term pills — Level 1 */}
                      {Object.keys(termProgress).length > 0 && (
                        <div className="mt-2">
                          <TermPills termProgress={termProgress} small />
                        </div>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-teal-500 transition-colors shrink-0 mt-1" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
