import React, { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { ArrowLeft, ExternalLink, Loader2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getCurrentTeachingWeek, detectTermFromName, detectGradeFromText, CAPS_GRADES, CAMBRIDGE_GRADES, GRADE_ORDER } from '@/lib/termConfig';

const TERM_WEEKS = { 1: 7, 2: 9, 3: 7, 4: 7 };

export default function StaffDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const currentWeek = useMemo(() => getCurrentTeachingWeek(), []);
  const [courseFilter, setCourseFilter] = useState('all');
  const [gradeFilter, setGradeFilter] = useState('all');

  // ── Data ──────────────────────────────────────────────────────────────────
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['staff-course-sync'],
    queryFn: () => api.entities.CanvasStaffCourseSync.list('', 5000),
    staleTime: 30000,
  });
  const { data: moduleCompletions = [] } = useQuery({
    queryKey: ['module-completions-all'],
    queryFn: () => api.entities.StaffModuleCompletion.list('', 5000),
    staleTime: 30000,
  });
  const { data: quizCompletions = [] } = useQuery({
    queryKey: ['quiz-completions-all'],
    queryFn: () => api.entities.StaffQuizCompletion.list('', 5000),
    staleTime: 30000,
  });
  const { data: assignmentCompletions = [] } = useQuery({
    queryKey: ['assignment-completions-all'],
    queryFn: () => api.entities.StaffAssignmentCompletion.list('', 5000),
    staleTime: 30000,
  });
  const { data: termAnalytics = {} } = useQuery({
    queryKey: ['term-analytics'],
    queryFn: async () => {
      const cache = await api.entities.CanvasCache.list('', 5000);
      const rec = cache.find(r => r.cache_key === 'term_analytics');
      if (!rec?.data_json) return {};
      if (rec.data_json.startsWith('http')) {
        const res = await fetch(rec.data_json);
        if (!res.ok) return {};
        return res.json().catch(() => ({}));
      }
      try { return JSON.parse(rec.data_json); } catch { return {}; }
    },
    staleTime: 5 * 60 * 1000,
  });

  // ── Staff rows ────────────────────────────────────────────────────────────
  const staffRows = useMemo(
    () => rows.filter(r => String(r.staff_id) === String(id)),
    [rows, id]
  );

  const staffInfo = useMemo(() => {
    const first = staffRows[0];
    if (!first) return null;
    return { name: first.staff_name || `Staff ${id}`, email: first.staff_email || '' };
  }, [staffRows, id]);

  const staffModules = useMemo(
    () => moduleCompletions.filter(c => String(c.staff_id) === String(id)),
    [moduleCompletions, id]
  );
  const staffQuizzes = useMemo(
    () => quizCompletions.filter(c => String(c.staff_id) === String(id)),
    [quizCompletions, id]
  );
  const staffAssignments = useMemo(
    () => assignmentCompletions.filter(c => String(c.staff_id) === String(id)),
    [assignmentCompletions, id]
  );

  const queryClient = useQueryClient();

  // per-course completion counts (modules + quizzes marked by this staff member)
  const courseCompletions = useMemo(() => {
    const map = {};
    for (const c of staffModules) {
      const cid = String(c.course_id);
      if (!map[cid]) map[cid] = { modules: 0, quizzes: 0 };
      map[cid].modules++;
    }
    for (const c of staffQuizzes) {
      const cid = String(c.course_id);
      if (!map[cid]) map[cid] = { modules: 0, quizzes: 0 };
      map[cid].quizzes++;
    }
    return map;
  }, [staffModules, staffQuizzes]);

  // ── Deduplicated course rows with term analytics ──────────────────────────
  const currentTerm = currentWeek?.term || 2;
  const totalWeeks  = TERM_WEEKS[currentTerm] || 9;

  // Total modules in current term for this staff's courses (from cache)
  const totalTermModules = useMemo(() => {
    const seen = new Set();
    let total = 0;
    for (const r of staffRows) {
      const cid = String(r.course_id);
      if (seen.has(cid)) continue;
      seen.add(cid);
      total += termAnalytics[cid]?.term_breakdown?.[currentTerm] || 0;
    }
    return total;
  }, [staffRows, termAnalytics, currentTerm]);

  // Confirmed modules for current term by this staff member
  const confirmedThisTerm = useMemo(() =>
    staffModules.filter(c => {
      const t = c.term_number || detectTermFromName(c.module_name);
      return t >= 1 && t <= 4 && t === currentTerm;
    }).length,
    [staffModules, currentTerm]
  );

  const confirmedPct = totalTermModules > 0
    ? Math.round(confirmedThisTerm / totalTermModules * 100)
    : 0;

  const staffCourseRows = useMemo(() => {
    const seen = new Set();
    const result = [];
    for (const r of staffRows) {
      const cid = String(r.course_id);
      if (seen.has(cid)) continue;
      seen.add(cid);
      const analytics = termAnalytics[cid];
      const termWb    = analytics?.week_breakdown?.[currentTerm] || {};
      const termTotal = analytics?.term_breakdown?.[currentTerm] || 0;
      const hasData   = termTotal > 0;
      const maxContentWeek = hasData
        ? Object.entries(termWb)
            .filter(([, cnt]) => cnt > 0)
            .reduce((mx, [w]) => Math.max(mx, parseInt(w)), 0)
        : 0;
      const grade = detectGradeFromText(r.sub_account_name) || detectGradeFromText(r.course_title);
      result.push({
        ...r,
        maxContentWeek,
        termWb,
        hasData,
        grade,
        comp: courseCompletions[cid] || { modules: 0, quizzes: 0 },
      });
    }
    return result.sort(
      (a, b) =>
        (a.sub_account_name || '').localeCompare(b.sub_account_name || '') ||
        (a.course_title || '').localeCompare(b.course_title || '')
    );
  }, [staffRows, termAnalytics, currentTerm, courseCompletions]);

  // ── Behind / on-track / ahead ─────────────────────────────────────────────
  // Cambridge courses are excluded from term stats (tracked by confirmations only).
  // Courses with no analytics data are skipped (shown as 0, not penalised as behind).
  const { staffBehind, staffOnTrack, staffAhead } = useMemo(() => {
    const behind = [], onTrack = [], ahead = [];
    const cur = currentWeek?.week || 0;
    for (const r of staffCourseRows) {
      if (r.curriculum === 'Cambridge') continue;
      if (!r.hasData) continue;
      const max = r.maxContentWeek || 0;
      // No week-level breakdown = modules lack week numbers → can't determine position.
      // Count as on-track (has content) rather than penalising as behind.
      if (max === 0) { onTrack.push(r); continue; }
      if (max >= cur) {
        onTrack.push(r);
        if (max > cur) ahead.push(r);
      } else {
        behind.push(r);
      }
    }
    return { staffBehind: behind, staffOnTrack: onTrack, staffAhead: ahead };
  }, [staffCourseRows, currentWeek]);

  // ── Filtered list ─────────────────────────────────────────────────────────
  const filteredRows = useMemo(() => {
    let rows = staffCourseRows;
    if (courseFilter === 'behind')  rows = staffBehind;
    else if (courseFilter === 'ontrack') rows = staffOnTrack;
    else if (courseFilter === 'ahead')   rows = staffAhead;
    if (gradeFilter !== 'all') rows = rows.filter(r => r.grade === gradeFilter);
    return rows;
  }, [courseFilter, gradeFilter, staffBehind, staffOnTrack, staffAhead, staffCourseRows]);

  // Grade tabs — only show grades present in this staff member's courses
  const availableGrades = useMemo(() => {
    const set = new Set(staffCourseRows.map(r => r.grade).filter(Boolean));
    return GRADE_ORDER.filter(g => set.has(g));
  }, [staffCourseRows]);

  // ── Helpers ───────────────────────────────────────────────────────────────
  function weekStatusPill(r) {
    const max = r.maxContentWeek || 0;
    const cur = currentWeek?.week || 0;
    if (r.curriculum === 'Cambridge') return { label: 'Cambridge', cls: 'cambridge' };
    if (!r.hasData)  return { label: 'No data', cls: 'no-data' };
    if (max === 0)   return { label: 'Has content', cls: 'ontrack' };
    if (max > cur)   return { label: `Ahead Wk ${max}`, cls: 'ahead' };
    if (max === cur) return { label: `Wk ${max} ✓`, cls: 'ontrack' };
    return { label: `To Wk ${max}`, cls: 'behind' };
  }

  function weekSegColor(week, r) {
    const cur = currentWeek?.week || 0;
    const has = (r.termWb[week] || 0) > 0;
    if (has  && week <= cur) return '#bbf7d0';
    if (has  && week >  cur) return '#bfdbfe';
    if (!has && week <  cur) return '#fecaca';
    return '#e2e8f0';
  }

  const PILL_STYLE = {
    behind:     'bg-red-100 text-red-700',
    ontrack:    'bg-green-100 text-green-700',
    ahead:      'bg-blue-100 text-blue-700',
    'no-data':  'bg-gray-100 text-gray-400',
    cambridge:  'bg-violet-100 text-violet-700',
  };

  // ── Loading / not-found ───────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!staffInfo) {
    return (
      <div>
        <Button variant="ghost" onClick={() => navigate('/staff-dashboard')} className="mb-4 -ml-2 text-muted-foreground">
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to Staff
        </Button>
        <p className="text-sm text-gray-400">Staff member not found.</p>
      </div>
    );
  }

  const curricula = [...new Set(staffRows.map(r => r.curriculum).filter(Boolean))];
  const filterLabel = { all: 'All Courses', behind: 'Behind', ontrack: 'On Track', ahead: 'Ahead' };

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate('/staff-dashboard')} className="mb-4 -ml-2 text-muted-foreground">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Staff
      </Button>

      {/* ── Staff header ──────────────────────────────────────────────────── */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
        <div className="flex items-center gap-4">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-bold text-white shrink-0"
            style={{ background: '#0A2240' }}
          >
            {staffInfo.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-gray-900">{staffInfo.name}</h1>
            <p className="text-sm text-gray-400 mt-0.5">{staffInfo.email}</p>
            {curricula.length > 0 && (
              <div className="flex gap-1.5 flex-wrap mt-1.5">
                {curricula.map(c => (
                  <span key={c} className="text-[10px] font-semibold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md">{c}</span>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex gap-3 shrink-0">
          {[
            { n: new Set(staffRows.map(r => String(r.course_id))).size, l: 'Courses', bg: 'bg-blue-50',   tc: 'text-blue-700',   sc: 'text-blue-500'   },
            { n: staffModules.length,  l: 'Modules', bg: 'bg-teal-50',   tc: 'text-teal-700',   sc: 'text-teal-500'   },
            { n: staffQuizzes.length,  l: 'Quizzes', bg: 'bg-violet-50', tc: 'text-violet-700', sc: 'text-violet-500' },
          ].map(({ n, l, bg, tc, sc }) => (
            <div key={l} className={`text-center ${bg} rounded-xl px-4 py-2.5`}>
              <p className={`text-xl font-extrabold ${tc}`}>{n}</p>
              <p className={`text-[10px] font-bold uppercase tracking-wide ${sc}`}>{l}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Term status bar ───────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 bg-blue-50 border-2 border-blue-200 rounded-2xl px-5 py-3 mb-5 flex-wrap">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">
            Term {currentTerm} · Week {currentWeek?.week || '?'} of {totalWeeks}
          </p>
          <p className="text-[10px] text-blue-400 mt-0.5">Click any count to filter courses below</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {[
            { key: 'behind',  n: staffBehind.length,  label: 'Behind',   bg: 'bg-red-100',   tc: 'text-red-700',   bd: 'border-red-300'   },
            { key: 'ontrack', n: staffOnTrack.length, label: 'On Track', bg: 'bg-green-100', tc: 'text-green-700', bd: 'border-green-300' },
            ...(staffAhead.length > 0
              ? [{ key: 'ahead', n: staffAhead.length, label: 'Ahead', bg: 'bg-blue-100', tc: 'text-blue-700', bd: 'border-blue-300' }]
              : []),
          ].map(({ key, n, label, bg, tc, bd }) => (
            <button
              key={key}
              onClick={() => setCourseFilter(f => f === key ? 'all' : key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${bg} ${tc} ${bd} ${
                courseFilter === key ? 'shadow-sm ring-2 ring-offset-1 ring-current' : 'opacity-80 hover:opacity-100'
              }`}
            >
              {n} {label}
            </button>
          ))}
        </div>
      </div>

      {/* Confirmations summary bar */}
      <button
        onClick={() => navigate(`/staff-dashboard/${id}/confirmed`)}
        className="w-full bg-emerald-50 border border-emerald-200 rounded-2xl px-5 py-3.5 mb-5 text-left hover:bg-emerald-100 transition-colors"
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-emerald-700">Confirmations · Term {currentTerm}</span>
          <span className="text-[9px] text-emerald-400 font-semibold">View report →</span>
        </div>
        <div className="flex gap-4">
          {[
            { n: confirmedThisTerm,        label: 'Modules',     pct: confirmedPct },
            { n: staffAssignments.length,  label: 'Assignments', pct: null         },
            { n: staffQuizzes.length,      label: 'Quizzes',     pct: null         },
          ].map(({ n, label, pct }) => (
            <div key={label} className="flex-1">
              <div className="flex items-end justify-between mb-1">
                <span className="text-[10px] font-semibold text-emerald-600">{label}</span>
                <span className="text-sm font-extrabold text-emerald-700">{n}</span>
              </div>
              {pct !== null && (
                <div className="h-1 bg-emerald-100 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          ))}
        </div>
        {totalTermModules > 0 && (
          <p className="text-[9px] text-emerald-400 mt-2">{confirmedPct}% of Term {currentTerm} modules confirmed</p>
        )}
      </button>

      {/* ── Grade filter tabs ─────────────────────────────────────────────── */}
      {availableGrades.length > 0 && (
        <div className="overflow-x-auto mb-3">
          <div className="flex gap-1.5 items-center min-w-max pb-1">
            <button
              onClick={() => setGradeFilter('all')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                gradeFilter === 'all' ? 'bg-[#0A2240] text-white shadow-sm' : 'bg-white text-gray-500 border border-gray-200 hover:border-gray-300 hover:text-gray-700'
              }`}
            >
              All grades
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${gradeFilter === 'all' ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                {staffCourseRows.length}
              </span>
            </button>

            {availableGrades.filter(g => CAPS_GRADES.includes(g)).map(grade => (
              <button key={grade} onClick={() => setGradeFilter(grade)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  gradeFilter === grade ? 'bg-[#007A87] text-white shadow-sm' : 'bg-white text-gray-500 border border-gray-200 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                {grade}
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${gradeFilter === grade ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                  {staffCourseRows.filter(r => r.grade === grade).length}
                </span>
              </button>
            ))}

            {availableGrades.some(g => CAPS_GRADES.includes(g)) && availableGrades.some(g => CAMBRIDGE_GRADES.includes(g)) && (
              <div className="h-5 w-px bg-gray-200 mx-1 shrink-0" />
            )}

            {availableGrades.filter(g => CAMBRIDGE_GRADES.includes(g)).map(grade => (
              <button key={grade} onClick={() => setGradeFilter(grade)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  gradeFilter === grade ? 'bg-violet-700 text-white shadow-sm' : 'bg-white text-gray-500 border border-gray-200 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                {grade}
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${gradeFilter === grade ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                  {staffCourseRows.filter(r => r.grade === grade).length}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Course table ──────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-gray-800">
              {filterLabel[courseFilter]}
              <span className="ml-2 text-xs font-bold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                {filteredRows.length}
              </span>
            </p>
            <p className="text-[10px] text-gray-400 mt-0.5">
              Term {currentTerm} · Week {currentWeek?.week || '?'} of {totalWeeks}
            </p>
          </div>
          {courseFilter !== 'all' && (
            <button
              onClick={() => setCourseFilter('all')}
              className="text-[10px] text-gray-400 hover:text-gray-600 font-semibold transition-colors"
            >
              Show all
            </button>
          )}
        </div>

        {filteredRows.length === 0 ? (
          <div className="text-center py-12">
            <CheckCircle2 className="w-7 h-7 text-green-300 mx-auto mb-2" />
            <p className="text-xs text-gray-400">
              {courseFilter === 'behind' ? 'No courses behind — great work!' : 'No courses found.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-50 bg-gray-50/60">
                    <th className="text-left px-4 py-2.5 text-[9px] font-bold text-gray-400 uppercase tracking-wider">Course</th>
                    <th className="text-left px-3 py-2.5 text-[9px] font-bold text-gray-400 uppercase tracking-wider hidden sm:table-cell">Sub-Account</th>
                    <th className="text-right px-3 py-2.5 text-[9px] font-bold text-gray-400 uppercase tracking-wider">Wk Status</th>
                    <th className="text-right px-3 py-2.5 text-[9px] font-bold text-gray-400 uppercase tracking-wider hidden md:table-cell">Progress</th>
                    <th className="text-right px-3 py-2.5 text-[9px] font-bold text-gray-400 uppercase tracking-wider">Modules</th>
                    <th className="text-right px-3 py-2.5 text-[9px] font-bold text-gray-400 uppercase tracking-wider">Quizzes</th>
                    <th className="w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredRows.map(r => {
                    const ws = weekStatusPill(r);
                    return (
                      <tr
                        key={r.id}
                        className="hover:bg-gray-50 cursor-pointer transition-colors group"
                        onClick={() => navigate(`/courses/${r.course_id}?tab=modules&from=staff&staff=${id}`)}
                      >
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-gray-900 leading-tight max-w-[220px] truncate">
                            {r.course_title || `Course ${r.course_id}`}
                          </p>
                          {r.total_modules > 0 && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="flex-1 max-w-[120px] bg-gray-100 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className="h-1.5 rounded-full transition-all"
                                  style={{
                                    width: `${Math.min(100, Math.round((r.comp.modules / r.total_modules) * 100))}%`,
                                    background: r.comp.modules >= r.total_modules ? '#10b981' : '#0A2240',
                                  }}
                                />
                              </div>
                              <span className="text-[9px] text-gray-400 shrink-0">
                                {r.comp.modules}/{r.total_modules}
                              </span>
                            </div>
                          )}
                          {r.curriculum && (
                            <p className="text-[10px] text-gray-400 mt-0.5">{r.curriculum}</p>
                          )}
                        </td>
                        <td className="px-3 py-3 hidden sm:table-cell">
                          <span className="text-xs text-gray-500">{r.sub_account_name || '—'}</span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${PILL_STYLE[ws.cls]}`}>
                            {ws.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right hidden md:table-cell">
                          {r.hasData ? (
                            <div className="flex gap-0.5 items-center justify-end">
                              {Array.from({ length: totalWeeks }, (_, i) => (
                                <div
                                  key={i + 1}
                                  title={`Wk ${i + 1}: ${(r.termWb[i + 1] || 0) > 0 ? 'has content' : 'no content'}`}
                                  style={{
                                    width: 10, height: 10, borderRadius: 2, flexShrink: 0,
                                    background: weekSegColor(i + 1, r),
                                  }}
                                />
                              ))}
                            </div>
                          ) : (
                            <span className="text-[9px] text-gray-300">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span className="text-xs font-bold text-teal-700">{r.comp.modules}</span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span className="text-xs font-bold text-violet-700">{r.comp.quizzes}</span>
                        </td>
                        <td className="px-3 py-3" onClick={e => e.stopPropagation()}>
                          {r.course_html_url ? (
                            <a
                              href={r.course_html_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open in Canvas"
                              className="inline-flex text-gray-300 hover:text-blue-500 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <ExternalLink className="w-3.5 h-3.5 text-gray-200" />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Legend */}
            <div className="flex gap-4 items-center px-4 py-2.5 border-t border-gray-50 flex-wrap">
              {[
                { color: '#bbf7d0', label: 'Has content' },
                { color: '#bfdbfe', label: 'Ahead' },
                { color: '#fecaca', label: 'Missing' },
                { color: '#e2e8f0', label: 'Upcoming' },
              ].map(({ color, label }) => (
                <span key={label} className="flex items-center gap-1 text-[9px] text-gray-400">
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: color, display: 'inline-block', flexShrink: 0 }} />
                  {label}
                </span>
              ))}
              <span className="ml-auto text-[9px] text-gray-300">
                Each segment = 1 week in Term {currentTerm}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
