import React, { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { ArrowLeft, CheckCircle2, Loader2, ExternalLink, ClipboardList, HelpCircle, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getCurrentTeachingWeek, detectTermFromName } from '@/lib/termConfig';

const TABS = [
  { id: 'modules',     label: 'Modules',     icon: BookOpen      },
  { id: 'assignments', label: 'Assignments',  icon: ClipboardList },
  { id: 'quizzes',     label: 'Quizzes',      icon: HelpCircle    },
];

export default function StaffConfirmed() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentWeek = useMemo(() => getCurrentTeachingWeek(), []);
  const currentTerm = currentWeek?.term || 2;
  const [activeTab, setActiveTab] = useState('modules');
  const [removingId, setRemovingId] = useState(null);

  // ── Queries ───────────────────────────────────────────────────────────────
  const { data: rows = [], isLoading: rowsLoading } = useQuery({
    queryKey: ['staff-course-sync'],
    queryFn: () => api.entities.CanvasStaffCourseSync.list('', 5000),
    staleTime: 30000,
  });
  const { data: moduleCompletions = [], isLoading: modLoading } = useQuery({
    queryKey: ['module-completions-all'],
    queryFn: () => api.entities.StaffModuleCompletion.list('', 5000),
    staleTime: 30000,
  });
  const { data: assignmentCompletions = [], isLoading: assignLoading } = useQuery({
    queryKey: ['assignment-completions-all'],
    queryFn: () => api.entities.StaffAssignmentCompletion.list('', 5000),
    staleTime: 30000,
  });
  const { data: quizCompletions = [], isLoading: quizLoading } = useQuery({
    queryKey: ['quiz-completions-all'],
    queryFn: () => api.entities.StaffQuizCompletion.list('', 5000),
    staleTime: 30000,
  });

  const isLoading = rowsLoading || modLoading || assignLoading || quizLoading;

  // ── Staff info ────────────────────────────────────────────────────────────
  const staffRows = useMemo(() => rows.filter(r => String(r.staff_id) === String(id)), [rows, id]);
  const staffInfo = useMemo(() => {
    const first = staffRows[0];
    if (!first) return null;
    return { name: first.staff_name || `Staff ${id}`, email: first.staff_email || '' };
  }, [staffRows, id]);

  // ── Filter to this staff + current term ───────────────────────────────────
  function inTerm(c, termField, nameField) {
    const t = c[termField] || detectTermFromName(c[nameField]);
    return t >= 1 && t <= 4 && t === currentTerm;
  }

  const termModules = useMemo(
    () => moduleCompletions.filter(c => String(c.staff_id) === String(id) && inTerm(c, 'term_number', 'module_name')),
    [moduleCompletions, id, currentTerm]
  );
  const termAssignments = useMemo(
    () => assignmentCompletions.filter(c => String(c.staff_id) === String(id)),
    [assignmentCompletions, id]
  );
  const termQuizzes = useMemo(
    () => quizCompletions.filter(c => String(c.staff_id) === String(id)),
    [quizCompletions, id]
  );

  // ── Group by course ───────────────────────────────────────────────────────
  function groupByCourse(items, titleField) {
    const map = new Map();
    for (const c of items) {
      const cid = String(c.course_id);
      if (!map.has(cid)) map.set(cid, { courseId: cid, courseTitle: c.course_title || `Course ${cid}`, items: [] });
      map.get(cid).items.push(c);
    }
    return Array.from(map.values()).sort((a, b) => a.courseTitle.localeCompare(b.courseTitle));
  }

  const modulesByCourse     = useMemo(() => groupByCourse(termModules,     'module_name'),     [termModules]);
  const assignmentsByCourse = useMemo(() => groupByCourse(termAssignments, 'assignment_title'), [termAssignments]);
  const quizzesByCourse     = useMemo(() => groupByCourse(termQuizzes,     'quiz_title'),       [termQuizzes]);

  // ── Remove handlers ───────────────────────────────────────────────────────
  const handleRemoveModule = async (record) => {
    if (removingId) return;
    setRemovingId(record.id);
    try {
      await api.entities.StaffModuleCompletion.delete(record.id);
      queryClient.setQueryData(['module-completions-all'], (old = []) => old.filter(r => r.id !== record.id));
    } catch (e) { console.error(e); }
    finally { setRemovingId(null); }
  };

  const handleRemoveAssignment = async (record) => {
    if (removingId) return;
    setRemovingId(record.id);
    try {
      await api.entities.StaffAssignmentCompletion.delete(record.id);
      queryClient.setQueryData(['assignment-completions-all'], (old = []) => old.filter(r => r.id !== record.id));
    } catch (e) { console.error(e); }
    finally { setRemovingId(null); }
  };

  const handleRemoveQuiz = async (record) => {
    if (removingId) return;
    setRemovingId(record.id);
    try {
      await api.entities.StaffQuizCompletion.delete(record.id);
      queryClient.setQueryData(['quiz-completions-all'], (old = []) => old.filter(r => r.id !== record.id));
    } catch (e) { console.error(e); }
    finally { setRemovingId(null); }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  // ── Per-tab data ──────────────────────────────────────────────────────────
  const tabData = {
    modules:     { groups: modulesByCourse,     count: termModules.length,     empty: 'No confirmed modules for Term ' + currentTerm, idField: 'module_id',     nameField: 'module_name',     onRemove: handleRemoveModule,     linkTab: 'modules'     },
    assignments: { groups: assignmentsByCourse, count: termAssignments.length, empty: 'No confirmed assignments',                       idField: 'assignment_id', nameField: 'assignment_title', onRemove: handleRemoveAssignment, linkTab: 'assignments' },
    quizzes:     { groups: quizzesByCourse,     count: termQuizzes.length,     empty: 'No confirmed quizzes',                           idField: 'quiz_id',       nameField: 'quiz_title',       onRemove: handleRemoveQuiz,       linkTab: 'quizzes'     },
  };
  const current = tabData[activeTab];

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate(`/staff-dashboard/${id}`)} className="mb-4 -ml-2 text-muted-foreground">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to {staffInfo?.name || 'Staff'}
      </Button>

      {/* Header */}
      <div className="mb-5">
        <h1 className="text-xl font-extrabold text-gray-900">Confirmations Report</h1>
        <p className="text-xs text-gray-400 mt-0.5">
          {staffInfo?.name} · Term {currentTerm} · internal tracking only — does not affect Canvas
        </p>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        {[
          { key: 'modules',     label: 'Modules',     n: termModules.length,     bg: 'bg-teal-50',   tc: 'text-teal-700'   },
          { key: 'assignments', label: 'Assignments',  n: termAssignments.length, bg: 'bg-violet-50', tc: 'text-violet-700' },
          { key: 'quizzes',     label: 'Quizzes',      n: termQuizzes.length,     bg: 'bg-blue-50',   tc: 'text-blue-700'   },
        ].map(({ key, label, n, bg, tc }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`${bg} rounded-2xl px-4 py-3 text-center transition-all ${activeTab === key ? 'ring-2 ring-current ring-offset-1' : 'opacity-80 hover:opacity-100'}`}
          >
            <p className={`text-2xl font-extrabold ${tc}`}>{n}</p>
            <p className={`text-[10px] font-bold uppercase tracking-wide ${tc} opacity-70`}>{label}</p>
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white rounded-xl border border-gray-200 p-1 w-fit shadow-sm mb-5">
        {TABS.map(({ id: tid, label, icon: Icon }) => (
          <button
            key={tid}
            onClick={() => setActiveTab(tid)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === tid ? 'bg-[#0A2240] text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      {current.count === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm text-center py-14">
          <CheckCircle2 className="w-9 h-9 text-gray-200 mx-auto mb-3" />
          <p className="text-gray-500 font-medium text-sm">{current.empty}</p>
          <p className="text-gray-400 text-xs mt-1">Open a course and confirm items to see them here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {current.groups.map(({ courseId, courseTitle, items }) => (
            <div key={courseId} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-gray-900 truncate max-w-xs">{courseTitle}</p>
                  <p className="text-[10px] text-gray-400 mt-0.5">{items.length} confirmed</p>
                </div>
                <button
                  onClick={() => navigate(`/courses/${courseId}?tab=${current.linkTab}&from=staff&staff=${id}`)}
                  className="flex items-center gap-1 text-[10px] text-gray-400 hover:text-gray-600 font-semibold transition-colors"
                >
                  <ExternalLink className="w-3 h-3" /> Open course
                </button>
              </div>
              <div className="divide-y divide-gray-50">
                {items.map(item => (
                  <div key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-gray-800 truncate">
                        {item[current.nameField] || `Item ${item[current.idField]}`}
                      </p>
                      {item.completed_at && (
                        <p className="text-[9px] text-gray-400 mt-0.5">
                          {new Date(item.completed_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => current.onRemove(item)}
                      disabled={removingId === item.id}
                      className="text-[9px] text-gray-300 hover:text-red-500 font-semibold transition-colors shrink-0 px-2 py-1 rounded-lg hover:bg-red-50"
                    >
                      {removingId === item.id ? '…' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
