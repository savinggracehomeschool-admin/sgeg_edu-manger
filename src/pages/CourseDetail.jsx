import React, { useState, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { ArrowLeft, BookOpen, CheckCircle, CheckCircle2, ChevronDown, ChevronRight, Layers, ExternalLink, ClipboardList, HelpCircle, FileText, Video, Link as LinkIcon, File } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const TERMS = [1, 2, 3, 4];
const WEEKS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function ClassifyDropdown({ mod, onSave, onClear }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [week, setWeek] = useState('');

  const handleSave = () => {
    if (!term || !week) return;
    onSave(mod.id, term, week);
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        onClick={e => { e.stopPropagation(); setOpen(true); }}
        className="text-[10px] text-blue-500 hover:text-blue-700 font-medium px-2 py-1 rounded-lg border border-blue-100 hover:border-blue-300 bg-blue-50 hover:bg-blue-100 transition-colors shrink-0"
      >
        Classify
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
      <select
        value={term}
        onChange={e => setTerm(e.target.value)}
        className="text-[10px] border border-gray-200 rounded px-1 py-0.5 bg-white"
      >
        <option value="">Term</option>
        {TERMS.map(t => <option key={t} value={t}>T{t}</option>)}
      </select>
      <select
        value={week}
        onChange={e => setWeek(e.target.value)}
        className="text-[10px] border border-gray-200 rounded px-1 py-0.5 bg-white"
      >
        <option value="">Wk</option>
        {WEEKS.map(w => <option key={w} value={w}>W{w}</option>)}
      </select>
      <button
        onClick={handleSave}
        disabled={!term || !week}
        className="text-[10px] bg-blue-600 text-white px-2 py-0.5 rounded font-medium disabled:opacity-40 hover:bg-blue-700 transition-colors"
      >
        Save
      </button>
      <button
        onClick={() => setOpen(false)}
        className="text-[10px] text-gray-400 hover:text-gray-600 px-1"
      >
        ✕
      </button>
    </div>
  );
}

const statusColors = {
  active: 'bg-emerald-100 text-emerald-700',
  completed: 'bg-slate-100 text-slate-600',
  archived: 'bg-amber-100 text-amber-700',
};

const TERM_COLORS = {
  1: { bg: 'bg-violet-50', border: 'border-violet-200', text: 'text-violet-700', pill: 'bg-violet-100 text-violet-700' },
  2: { bg: 'bg-blue-50',   border: 'border-blue-200',   text: 'text-blue-700',   pill: 'bg-blue-100 text-blue-700'   },
  3: { bg: 'bg-teal-50',   border: 'border-teal-200',   text: 'text-teal-700',   pill: 'bg-teal-100 text-teal-700'   },
  4: { bg: 'bg-amber-50',  border: 'border-amber-200',  text: 'text-amber-700',  pill: 'bg-amber-100 text-amber-700'  },
};

export default function CourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'modules');
  const [activeTerm, setActiveTerm] = useState(null);
  const [expandedModules, setExpandedModules] = useState(new Set());
  // Manual week overrides: { [moduleId]: { term, week } } — persisted in localStorage
  const [overrides, setOverrides] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`moduleOverrides_${id}`) || '{}'); }
    catch { return {}; }
  });

  const saveOverride = (moduleId, term, week) => {
    setOverrides(prev => {
      const next = { ...prev, [moduleId]: { term: Number(term), week: Number(week) } };
      localStorage.setItem(`moduleOverrides_${id}`, JSON.stringify(next));
      return next;
    });
  };

  const clearOverride = (moduleId) => {
    setOverrides(prev => {
      const next = { ...prev };
      delete next[moduleId];
      localStorage.setItem(`moduleOverrides_${id}`, JSON.stringify(next));
      return next;
    });
  };
  const fromStaff = searchParams.get('from') === 'staff';
  const staffId   = searchParams.get('staff') || null;

  const queryClient = useQueryClient();

  // ── Staff sync rows for this course ──────────────────────────────────────
  const { data: syncRows = [], isLoading: syncLoading } = useQuery({
    queryKey: ['staff-course-sync'],
    queryFn: () => api.entities.CanvasStaffCourseSync.list('', 5000),
    staleTime: 30000,
  });

  const courseRow = useMemo(
    () => syncRows.find(r => String(r.course_id) === String(id)),
    [syncRows, id]
  );

  // ── Live module/assignment/quiz data from Canvas ───────────────────────────
  const { data: courseData = {}, isLoading: moduleLoading } = useQuery({
    queryKey: ['course-detail', id],
    queryFn: async () => {
      const res = await api.functions.invoke('getCourseDetail', { course_id: id });
      return res.data || {};
    },
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });

  // ── Global completions for this course ────────────────────────────────────
  const { data: completions = [] } = useQuery({
    queryKey: ['module-completions-course', id],
    queryFn: () => api.entities.StaffModuleCompletion.filter({ course_id: id }),
    staleTime: 30000,
    enabled: activeTab === 'modules' || !!staffId,
  });
  const completedModuleIds = useMemo(
    () => new Set(completions.map(c => String(c.module_id))),
    [completions]
  );
  const staffConfirmedIds = useMemo(
    () => new Set(completions.filter(c => String(c.staff_id) === String(staffId)).map(c => String(c.module_id))),
    [completions, staffId]
  );

  // ── Assignment completions ────────────────────────────────────────────────
  const { data: assignmentCompletions = [] } = useQuery({
    queryKey: ['assignment-completions-course', id],
    queryFn: () => api.entities.StaffAssignmentCompletion.filter({ course_id: id }),
    staleTime: 30000,
    enabled: activeTab === 'assignments' || !!staffId,
  });
  const staffConfirmedAssignmentIds = useMemo(
    () => new Set(assignmentCompletions.filter(c => String(c.staff_id) === String(staffId)).map(c => String(c.assignment_id))),
    [assignmentCompletions, staffId]
  );

  // ── Quiz completions ──────────────────────────────────────────────────────
  const { data: quizCompletions = [] } = useQuery({
    queryKey: ['quiz-completions-course', id],
    queryFn: () => api.entities.StaffQuizCompletion.filter({ course_id: id }),
    staleTime: 30000,
    enabled: activeTab === 'quizzes' || !!staffId,
  });
  const staffConfirmedQuizIds = useMemo(
    () => new Set(quizCompletions.filter(c => String(c.staff_id) === String(staffId)).map(c => String(c.quiz_id))),
    [quizCompletions, staffId]
  );

  const [savingModuleId, setSavingModuleId] = useState(null);
  const [savingAssignmentId, setSavingAssignmentId] = useState(null);
  const [savingQuizId, setSavingQuizId] = useState(null);

  const toggleConfirm = async (mod, termNum) => {
    if (!staffId || savingModuleId) return;
    const moduleId = String(mod.id);
    setSavingModuleId(moduleId);
    try {
      const existing = completions.find(
        c => String(c.staff_id) === String(staffId) && String(c.module_id) === moduleId
      );
      if (existing) {
        await api.entities.StaffModuleCompletion.delete(existing.id);
        queryClient.setQueryData(['module-completions-all'], (old = []) => old.filter(r => r.id !== existing.id));
        queryClient.setQueryData(['module-completions-course', id], (old = []) => old.filter(r => r.id !== existing.id));
      } else {
        const staffRow = syncRows.find(r => String(r.staff_id) === String(staffId) && String(r.course_id) === String(id));
        const record = await api.entities.StaffModuleCompletion.create({
          completion_key: `${staffId}-${id}-${moduleId}`,
          staff_id: String(staffId),
          staff_name: staffRow?.staff_name || '',
          course_id: String(id),
          course_title: courseRow?.course_title || '',
          module_id: moduleId,
          module_name: mod.name || '',
          term_number: termNum || null,
          completed_at: new Date().toISOString(),
        });
        queryClient.setQueryData(['module-completions-all'], (old = []) => [...old, record]);
        queryClient.setQueryData(['module-completions-course', id], (old = []) => [...old, record]);
      }
    } catch (e) { console.error(e); }
    finally { setSavingModuleId(null); }
  };

  const toggleAssignmentConfirm = async (assignment) => {
    if (!staffId || savingAssignmentId) return;
    const assignmentId = String(assignment.id);
    setSavingAssignmentId(assignmentId);
    try {
      const existing = assignmentCompletions.find(
        c => String(c.staff_id) === String(staffId) && String(c.assignment_id) === assignmentId
      );
      if (existing) {
        await api.entities.StaffAssignmentCompletion.delete(existing.id);
        queryClient.setQueryData(['assignment-completions-course', id], (old = []) => old.filter(r => r.id !== existing.id));
        queryClient.setQueryData(['assignment-completions-all'], (old = []) => old.filter(r => r.id !== existing.id));
      } else {
        const staffRow = syncRows.find(r => String(r.staff_id) === String(staffId) && String(r.course_id) === String(id));
        const record = await api.entities.StaffAssignmentCompletion.create({
          completion_key: `${staffId}-${id}-assign-${assignmentId}`,
          staff_id: String(staffId),
          staff_name: staffRow?.staff_name || '',
          course_id: String(id),
          course_title: courseRow?.course_title || '',
          assignment_id: assignmentId,
          assignment_title: assignment.title || '',
          completed_at: new Date().toISOString(),
        });
        queryClient.setQueryData(['assignment-completions-course', id], (old = []) => [...old, record]);
        queryClient.setQueryData(['assignment-completions-all'], (old = []) => [...old, record]);
      }
    } catch (e) { console.error(e); }
    finally { setSavingAssignmentId(null); }
  };

  const toggleQuizConfirm = async (quiz) => {
    if (!staffId || savingQuizId) return;
    const quizId = String(quiz.id);
    setSavingQuizId(quizId);
    try {
      const existing = quizCompletions.find(
        c => String(c.staff_id) === String(staffId) && String(c.quiz_id) === quizId
      );
      if (existing) {
        await api.entities.StaffQuizCompletion.delete(existing.id);
        queryClient.setQueryData(['quiz-completions-course', id], (old = []) => old.filter(r => r.id !== existing.id));
        queryClient.setQueryData(['quiz-completions-all'], (old = []) => old.filter(r => r.id !== existing.id));
      } else {
        const staffRow = syncRows.find(r => String(r.staff_id) === String(staffId) && String(r.course_id) === String(id));
        const record = await api.entities.StaffQuizCompletion.create({
          completion_key: `${staffId}-${id}-quiz-${quizId}`,
          staff_id: String(staffId),
          staff_name: staffRow?.staff_name || '',
          course_id: String(id),
          course_title: courseRow?.course_title || '',
          quiz_id: quizId,
          quiz_title: quiz.title || '',
          completed_at: new Date().toISOString(),
        });
        queryClient.setQueryData(['quiz-completions-course', id], (old = []) => [...old, record]);
        queryClient.setQueryData(['quiz-completions-all'], (old = []) => [...old, record]);
      }
    } catch (e) { console.error(e); }
    finally { setSavingQuizId(null); }
  };

  // ── Group modules by term → week ─────────────────────────────────────────
  const modulesByTermWeek = useMemo(() => {
    const mods = courseData?.modules || [];
    const grouped = {};
    for (const mod of mods) {
      // Apply manual override if user classified this module
      const ov = overrides[String(mod.id)];
      const t      = ov ? ov.term  : (mod.termNumber || 0);
      const wStart = ov ? ov.week  : (mod.weekInTerm || 0);
      const wEnd   = ov ? ov.week  : (mod.weekEnd    || wStart);
      if (!grouped[t]) grouped[t] = {};
      for (let w = wStart; w <= wEnd; w++) {
        if (!grouped[t][w]) grouped[t][w] = [];
        grouped[t][w].push({
          ...mod,
          _weekLabel:    (!ov && wEnd > wStart) ? `Week ${wStart} & ${wEnd}` : null,
          _manualOverride: !!ov,
        });
      }
    }
    return grouped;
  }, [courseData, overrides]);

  const termNumbers = useMemo(
    () => Object.keys(modulesByTermWeek).map(Number).filter(t => t > 0).sort((a, b) => a - b),
    [modulesByTermWeek]
  );

  const unclassified = modulesByTermWeek[0];

  const assignments = courseData?.assignments || [];
  const quizzes     = courseData?.quizzes     || [];
  const totalModules = courseData?.modules?.length || 0;
  const doneModules  = completedModuleIds.size;

  return (
    <div>
      {/* Back button */}
      <Button
        variant="ghost"
        onClick={() => navigate(fromStaff ? (staffId ? `/staff-dashboard/${staffId}` : '/staff-dashboard') : '/courses')}
        className="mb-4 -ml-2 text-muted-foreground"
      >
        <ArrowLeft className="w-4 h-4 mr-2" />
        {fromStaff ? 'Back to Staff' : 'Back to Courses'}
      </Button>

      {/* Course header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
            {courseRow?.course_title || `Course ${id}`}
          </h1>
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            {courseRow?.staff_name && (
              <span className="text-sm text-muted-foreground">
                Teacher: <span className="font-medium text-foreground">{courseRow.staff_name}</span>
              </span>
            )}
            {courseRow?.sub_account_name && (
              <span className="text-sm text-muted-foreground">{courseRow.sub_account_name}</span>
            )}
            {courseRow?.curriculum && (
              <Badge variant="secondary" className="text-xs">{courseRow.curriculum}</Badge>
            )}
          </div>
        </div>

        {/* Summary chips + Canvas link */}
        <div className="flex gap-2 flex-wrap shrink-0 items-center">
          {totalModules > 0 && (
            <div className="flex items-center gap-1.5 bg-blue-50 text-blue-700 rounded-xl px-3 py-1.5 text-sm font-semibold">
              <Layers className="w-4 h-4" />
              {totalModules} modules
            </div>
          )}
          {doneModules > 0 && (
            <div className="flex items-center gap-1.5 bg-green-50 text-green-700 rounded-xl px-3 py-1.5 text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              {doneModules} done
            </div>
          )}
          {courseRow?.course_html_url && (
            <a
              href={courseRow.course_html_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 bg-[#0A2240] text-white rounded-xl px-3 py-1.5 text-sm font-semibold hover:bg-[#0d2d57] transition-colors"
              onClick={e => e.stopPropagation()}
            >
              <ExternalLink className="w-4 h-4" />
              Open in Canvas
            </a>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white rounded-xl border border-gray-200 p-1 w-fit shadow-sm mb-6">
        {[
          { id: 'modules',     label: 'Modules',     icon: BookOpen      },
          { id: 'assignments', label: 'Assignments', icon: ClipboardList },
          { id: 'quizzes',     label: 'Quizzes',     icon: HelpCircle    },
        ].map(({ id: tid, label, icon: Icon }) => (
          <button
            key={tid}
            onClick={() => setActiveTab(tid)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === tid
                ? 'bg-[#0A2240] text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* ── MODULE BREAKDOWN TAB ─────────────────────────────────────────── */}
      {activeTab === 'modules' && (() => {
        if (syncLoading || moduleLoading) return (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
          </div>
        );

        const allTermNums = termNumbers; // terms that have content
        const unclassifiedMods = unclassified ? Object.values(unclassified).flat() : [];
        const hasAnyContent = allTermNums.length > 0 || unclassifiedMods.length > 0;

        if (!hasAnyContent) return (
          <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center">
            <BookOpen className="w-10 h-10 text-gray-200 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No module data found</p>
            <p className="text-gray-400 text-sm mt-1">Run a sync to populate module breakdowns for this course.</p>
          </div>
        );

        function itemTypeIcon(item) {
          const t = (item.type || '').toLowerCase();
          const title = (item.title || '').toLowerCase();
          if (t === 'externalurl' || t === 'externaltool' || title.includes('video') || title.includes('watch') || title.includes('youtube'))
            return <Video className="w-3 h-3 text-red-400 shrink-0" />;
          if (t === 'file' || title.includes('.pdf') || title.includes('pdf') || title.includes('workbook'))
            return <File className="w-3 h-3 text-orange-400 shrink-0" />;
          if (t === 'assignment')
            return <ClipboardList className="w-3 h-3 text-violet-400 shrink-0" />;
          if (t === 'quiz')
            return <HelpCircle className="w-3 h-3 text-blue-400 shrink-0" />;
          if (t === 'page')
            return <FileText className="w-3 h-3 text-teal-400 shrink-0" />;
          return <LinkIcon className="w-3 h-3 text-gray-400 shrink-0" />;
        }

        // Cambridge: flat list — no term sub-tabs, just confirm modules
        if (courseRow?.curriculum === 'Cambridge') {
          const allMods = courseData?.modules || [];
          return (
            <div className="space-y-2">
              <p className="text-xs text-violet-600 font-semibold uppercase tracking-wide mb-3">
                Cambridge — {allMods.length} module{allMods.length !== 1 ? 's' : ''}
              </p>
              {allMods.map(mod => {
                const isConfirmed = staffConfirmedIds.has(String(mod.id));
                const isOpen = expandedModules.has(String(mod.id));
                return (
                  <div key={mod.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <div
                      className={`flex items-center gap-3 px-4 py-3 cursor-pointer select-none transition-colors ${isConfirmed ? 'bg-violet-50/40' : 'hover:bg-gray-50'}`}
                      onClick={() => setExpandedModules(prev => {
                        const next = new Set(prev);
                        next.has(String(mod.id)) ? next.delete(String(mod.id)) : next.add(String(mod.id));
                        return next;
                      })}
                    >
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${isConfirmed ? 'bg-violet-500 border-violet-500' : 'border-gray-200'}`}>
                        {isConfirmed && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold truncate ${isConfirmed ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{mod.name}</p>
                        {mod.items?.length > 0 && (
                          <p className="text-[10px] text-gray-400 mt-0.5">{mod.items.length} item{mod.items.length !== 1 ? 's' : ''} — click to {isOpen ? 'hide' : 'view'}</p>
                        )}
                      </div>
                      {!mod.published && (
                        <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">Unpublished</span>
                      )}
                      {staffId && (
                        <button
                          onClick={e => { e.stopPropagation(); toggleConfirm(mod, null); }}
                          disabled={savingModuleId === String(mod.id)}
                          className={`shrink-0 flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full transition-all ${
                            isConfirmed ? 'bg-violet-100 text-violet-700' : 'bg-gray-100 text-gray-400 hover:bg-violet-50 hover:text-violet-600'
                          }`}
                        >
                          <CheckCircle className="w-3 h-3" />
                          {isConfirmed ? 'Confirmed' : 'Confirm'}
                        </button>
                      )}
                      {mod.items?.length > 0 && (isOpen ? <ChevronDown className="w-4 h-4 text-gray-300 shrink-0" /> : <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />)}
                    </div>
                    {isOpen && mod.items?.length > 0 && (
                      <div className="border-t border-gray-50 divide-y divide-gray-50 bg-gray-50/30">
                        {mod.items.map(item => (
                          <div key={item.id} className="flex items-center gap-2 px-6 py-2">
                            {itemTypeIcon(item)}
                            <span className="text-xs text-gray-600 truncate flex-1">{item.title}</span>
                            {item.url && (
                              <a href={item.url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
                                className="text-gray-300 hover:text-violet-500 shrink-0">
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        }

        // Auto-pick first available term tab if none selected
        const termTabs = [
          ...allTermNums.map(t => ({ key: `term-${t}`, label: `Term ${t}`, term: t })),
          ...(unclassifiedMods.length > 0 ? [{ key: 'unclassified', label: 'Unclassified', term: null }] : []),
        ];
        const selectedTermKey = activeTerm && termTabs.find(t => t.key === activeTerm)
          ? activeTerm
          : termTabs[0]?.key;
        const selectedTab = termTabs.find(t => t.key === selectedTermKey);

        return (
          <div>
            {/* Term sub-tabs */}
            <div className="flex gap-1 flex-wrap mb-4">
              {termTabs.map(({ key, label, term: tNum }) => {
                const col = tNum ? TERM_COLORS[tNum] : null;
                const isActive = key === selectedTermKey;
                if (isActive && tNum) {
                  return (
                    <button key={key} onClick={() => setActiveTerm(key)}
                      className={`px-4 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${col.bg} ${col.text} ${col.border} shadow-sm`}>
                      {label}
                    </button>
                  );
                }
                return (
                  <button key={key} onClick={() => setActiveTerm(key)}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                      isActive
                        ? 'bg-gray-200 text-gray-700 border-gray-300 shadow-sm'
                        : 'bg-white text-gray-400 border-gray-200 hover:border-gray-300 hover:text-gray-600'
                    }`}>
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Selected term content */}
            {selectedTab?.term !== null && selectedTab?.term !== undefined ? (() => {
              const term = selectedTab.term;
              const col  = TERM_COLORS[term] || TERM_COLORS[1];
              const weeks = modulesByTermWeek[term] || {};
              const weekNums = Object.keys(weeks).map(Number).filter(w => w > 0).sort((a, b) => a - b);

              return (
                <div className="space-y-3">
                  {weekNums.map(week => {
                    const mods = weeks[week];
                    const weekDone = mods.filter(m => completedModuleIds.has(String(m.id))).length;
                    const allDone  = weekDone === mods.length && mods.length > 0;
                    // If any module in this week has a combined-week label, show it
                    const combinedLabel = mods.find(m => m._weekLabel)?._weekLabel;
                    return (
                      <div key={week} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                        {/* Week header */}
                        <div className={`px-4 py-2.5 ${col.bg} flex items-center gap-2`}>
                          <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${col.pill}`}>
                            {combinedLabel || `Week ${week}`}
                          </span>
                          {combinedLabel && (
                            <span className="text-[10px] text-gray-400 bg-white/60 px-1.5 py-0.5 rounded-full">combined</span>
                          )}
                          <span className="text-xs text-gray-500">{mods.length} module{mods.length !== 1 ? 's' : ''}</span>
                          {allDone && (
                            <span className="ml-auto text-xs font-bold text-green-600 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Complete
                            </span>
                          )}
                          {!allDone && weekDone > 0 && (
                            <span className="ml-auto text-xs text-gray-400">{weekDone}/{mods.length} done</span>
                          )}
                        </div>

                        {/* Modules */}
                        <div className="divide-y divide-gray-50">
                          {mods.map(mod => {
                            const isDone     = completedModuleIds.has(String(mod.id));
                            const isConfirmed = staffConfirmedIds.has(String(mod.id));
                            const isOpen     = expandedModules.has(String(mod.id));
                            return (
                              <div key={mod.id}>
                                {/* Module row */}
                                <div
                                  className={`flex items-center gap-3 px-4 py-3 cursor-pointer select-none transition-colors ${
                                    isDone ? 'bg-green-50/40' : 'hover:bg-gray-50'
                                  }`}
                                  onClick={() => setExpandedModules(prev => {
                                    const next = new Set(prev);
                                    next.has(String(mod.id)) ? next.delete(String(mod.id)) : next.add(String(mod.id));
                                    return next;
                                  })}
                                >
                                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                    isDone ? 'bg-green-500 border-green-500' : 'border-gray-200'
                                  }`}>
                                    {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className={`text-sm font-semibold truncate ${isDone ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
                                      {mod.name}
                                    </p>
                                    {mod.items?.length > 0 && (
                                      <p className="text-[10px] text-gray-400 mt-0.5">
                                        {mod.items.length} item{mod.items.length !== 1 ? 's' : ''} — click to {isOpen ? 'hide' : 'view'}
                                      </p>
                                    )}
                                  </div>
                                  {mod._manualOverride && (
                                    <button
                                      onClick={e => { e.stopPropagation(); clearOverride(String(mod.id)); }}
                                      title="Remove manual classification"
                                      className="text-[10px] text-gray-300 hover:text-red-400 transition-colors shrink-0 px-1"
                                    >
                                      ↩
                                    </button>
                                  )}
                                  {!mod.published && (
                                    <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">
                                      Unpublished
                                    </span>
                                  )}
                                  {staffId && (
                                    <button
                                      onClick={e => { e.stopPropagation(); toggleConfirm(mod, term); }}
                                      disabled={savingModuleId === String(mod.id)}
                                      className={`shrink-0 flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full transition-all ${
                                        isConfirmed
                                          ? 'bg-emerald-100 text-emerald-700'
                                          : 'bg-gray-100 text-gray-400 hover:bg-emerald-50 hover:text-emerald-600'
                                      }`}
                                    >
                                      <CheckCircle className="w-3 h-3" />
                                      {isConfirmed ? 'Confirmed' : 'Confirm'}
                                    </button>
                                  )}
                                  {mod.items?.length > 0 && (
                                    isOpen
                                      ? <ChevronDown className="w-4 h-4 text-gray-300 shrink-0" />
                                      : <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
                                  )}
                                </div>

                                {/* Expanded items */}
                                {isOpen && mod.items?.length > 0 && (
                                  <div className="bg-gray-50/70 border-t border-gray-100 divide-y divide-gray-100">
                                    {mod.items.map(item => (
                                      <div key={item.id} className="flex items-center gap-2.5 pl-10 pr-4 py-2">
                                        {itemTypeIcon(item)}
                                        <p className="text-xs text-gray-600 flex-1 min-w-0 truncate">{item.title || 'Untitled'}</p>
                                        {!item.published && (
                                          <span className="text-[9px] font-semibold text-amber-500 shrink-0">Draft</span>
                                        )}
                                        {(item.html_url || item.external_url) && (
                                          <a
                                            href={item.html_url || item.external_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={e => e.stopPropagation()}
                                            className="text-gray-300 hover:text-gray-500 transition-colors shrink-0"
                                          >
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {/* week 0 — has term but no week; user can classify */}
                  {(weeks[0]?.length > 0) && (
                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                      <div className="px-4 py-2.5 bg-gray-50 flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-400">No week assigned</span>
                        <span className="text-[10px] text-gray-300">— classify below</span>
                      </div>
                      <div className="divide-y divide-gray-50">
                        {weeks[0].map(mod => (
                          <div key={mod.id} className="flex items-center gap-3 px-4 py-3">
                            <div className="w-5 h-5 rounded-full border-2 border-gray-200 shrink-0" />
                            <p className="text-sm text-gray-600 truncate flex-1">{mod.name}</p>
                            <ClassifyDropdown
                              mod={mod}
                              onSave={saveOverride}
                              onClear={clearOverride}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })() : (
              /* Unclassified tab */
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    {unclassifiedMods.length} module{unclassifiedMods.length !== 1 ? 's' : ''} — no term/week detected
                  </p>
                  <span className="text-[10px] text-gray-300">Use Classify to assign them</span>
                </div>
                <div className="divide-y divide-gray-50">
                  {unclassifiedMods.map(mod => (
                    <div key={mod.id} className="px-4 py-3 hover:bg-gray-50 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-5 h-5 rounded-full border-2 border-gray-200 shrink-0" />
                        <div
                          className="flex-1 min-w-0 cursor-pointer"
                          onClick={() => setExpandedModules(prev => {
                            const next = new Set(prev);
                            next.has(String(mod.id)) ? next.delete(String(mod.id)) : next.add(String(mod.id));
                            return next;
                          })}
                        >
                          <p className="text-sm text-gray-600 truncate">{mod.name}</p>
                          {mod.items?.length > 0 && (
                            <p className="text-[10px] text-gray-400 mt-0.5">{mod.items.length} item{mod.items.length !== 1 ? 's' : ''}</p>
                          )}
                        </div>
                        <ClassifyDropdown
                          mod={mod}
                          onSave={saveOverride}
                          onClear={clearOverride}
                        />
                        <div
                          className="cursor-pointer"
                          onClick={() => setExpandedModules(prev => {
                            const next = new Set(prev);
                            next.has(String(mod.id)) ? next.delete(String(mod.id)) : next.add(String(mod.id));
                            return next;
                          })}
                        >
                          {expandedModules.has(String(mod.id))
                            ? <ChevronDown className="w-4 h-4 text-gray-300" />
                            : <ChevronRight className="w-4 h-4 text-gray-300" />
                          }
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ── ASSIGNMENTS TAB ──────────────────────────────────────────────── */}
      {activeTab === 'assignments' && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <p className="text-sm font-bold text-gray-800">
              Assignments
              <span className="ml-2 text-xs font-bold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                {assignments.length}
              </span>
            </p>
          </div>

          {syncLoading || moduleLoading ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 border-4 border-gray-100 border-t-gray-400 rounded-full animate-spin" />
            </div>
          ) : assignments.length === 0 ? (
            <div className="text-center py-14">
              <ClipboardList className="w-9 h-9 text-gray-200 mx-auto mb-3" />
              <p className="text-gray-500 font-medium text-sm">No assignments found</p>
              <p className="text-gray-400 text-xs mt-1">Run a sync to populate assignment data for this course.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {assignments.map(a => (
                <div key={a.id} className="flex items-center gap-4 px-4 py-3 hover:bg-gray-50 transition-colors group">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{a.title || 'Untitled'}</p>
                    <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                      {a.due_date && (
                        <span className="text-[10px] text-gray-400">
                          Due {new Date(a.due_date).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })}
                        </span>
                      )}
                      {a.points_possible > 0 && (
                        <span className="text-[10px] text-gray-400">{a.points_possible} pts</span>
                      )}
                      {a.grading_type && a.grading_type !== 'points' && (
                        <span className="text-[10px] text-gray-400 capitalize">{a.grading_type.replace(/_/g, ' ')}</span>
                      )}
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    a.published ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
                  }`}>
                    {a.published ? 'Published' : 'Draft'}
                  </span>
                  {staffId && (
                    <button
                      onClick={e => { e.stopPropagation(); toggleAssignmentConfirm(a); }}
                      disabled={savingAssignmentId === String(a.id)}
                      className={`shrink-0 flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full transition-all ${
                        staffConfirmedAssignmentIds.has(String(a.id))
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-gray-100 text-gray-400 hover:bg-emerald-50 hover:text-emerald-600'
                      }`}
                    >
                      <CheckCircle className="w-3 h-3" />
                      {staffConfirmedAssignmentIds.has(String(a.id)) ? 'Confirmed' : 'Confirm'}
                    </button>
                  )}
                  {a.html_url && (
                    <a
                      href={a.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={e => e.stopPropagation()}
                      className="text-gray-300 group-hover:text-gray-500 transition-colors shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── QUIZZES TAB ──────────────────────────────────────────────────── */}
      {activeTab === 'quizzes' && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <p className="text-sm font-bold text-gray-800">
              Quizzes
              <span className="ml-2 text-xs font-bold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                {quizzes.length}
              </span>
            </p>
          </div>

          {syncLoading || moduleLoading ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 border-4 border-gray-100 border-t-gray-400 rounded-full animate-spin" />
            </div>
          ) : quizzes.length === 0 ? (
            <div className="text-center py-14">
              <HelpCircle className="w-9 h-9 text-gray-200 mx-auto mb-3" />
              <p className="text-gray-500 font-medium text-sm">No quizzes found</p>
              <p className="text-gray-400 text-xs mt-1">Run a sync to populate quiz data for this course.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {quizzes.map(q => (
                <div key={q.id} className="flex items-center gap-4 px-4 py-3 hover:bg-gray-50 transition-colors group">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{q.title || 'Untitled'}</p>
                    <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                      {q.due_at && (
                        <span className="text-[10px] text-gray-400">
                          Due {new Date(q.due_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })}
                        </span>
                      )}
                      {q.points_possible > 0 && (
                        <span className="text-[10px] text-gray-400">{q.points_possible} pts</span>
                      )}
                      {q.question_count > 0 && (
                        <span className="text-[10px] text-gray-400">{q.question_count} question{q.question_count !== 1 ? 's' : ''}</span>
                      )}
                      {q.quiz_type && (
                        <span className="text-[10px] text-gray-400 capitalize">{q.quiz_type.replace(/_/g, ' ')}</span>
                      )}
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    q.published ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
                  }`}>
                    {q.published ? 'Published' : 'Draft'}
                  </span>
                  {staffId && (
                    <button
                      onClick={e => { e.stopPropagation(); toggleQuizConfirm(q); }}
                      disabled={savingQuizId === String(q.id)}
                      className={`shrink-0 flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full transition-all ${
                        staffConfirmedQuizIds.has(String(q.id))
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-gray-100 text-gray-400 hover:bg-emerald-50 hover:text-emerald-600'
                      }`}
                    >
                      <CheckCircle className="w-3 h-3" />
                      {staffConfirmedQuizIds.has(String(q.id)) ? 'Confirmed' : 'Confirm'}
                    </button>
                  )}
                  {q.html_url && (
                    <a
                      href={q.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={e => e.stopPropagation()}
                      className="text-gray-300 group-hover:text-gray-500 transition-colors shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
