import React, { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import {
  ChevronLeft, AlertTriangle, CheckCircle2, CalendarDays,
  Loader2, ExternalLink,
} from 'lucide-react';
import { getCurrentTeachingWeek, detectTermFromName, detectWeekInTermFromName } from '@/lib/termConfig';

const TERM_COLORS = {
  1: { bg: 'bg-violet-50', border: 'border-violet-200', text: 'text-violet-700', bar: '#7c3aed', ring: '#7c3aed', ringBg: '#ede9fe' },
  2: { bg: 'bg-blue-50',   border: 'border-blue-200',   text: 'text-blue-700',   bar: '#2563eb', ring: '#2563eb', ringBg: '#dbeafe' },
  3: { bg: 'bg-teal-50',   border: 'border-teal-200',   text: 'text-teal-700',   bar: '#0d9488', ring: '#0d9488', ringBg: '#ccfbf1' },
  4: { bg: 'bg-amber-50',  border: 'border-amber-200',  text: 'text-amber-700',  bar: '#d97706', ring: '#d97706', ringBg: '#fef3c7' },
};
const TERM_WEEKS = { 1: 7, 2: 9, 3: 7, 4: 7 };

function ProgressRing({ pct, color, bgColor, size = 88 }) {
  const r = (size / 2) - 9;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  return (
    <div style={{ width: size, height: size, position: 'relative', flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={bgColor} strokeWidth="8" />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth="8"
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 15, fontWeight: 800, color }}>{pct}%</span>
      </div>
    </div>
  );
}

export default function TermAnalytics() {
  const { termNumber } = useParams();
  const navigate = useNavigate();
  const [readinessTab, setReadinessTab] = useState('noContent');
  const term = parseInt(termNumber);
  const col = TERM_COLORS[term] || TERM_COLORS[1];
  const totalWeeks = TERM_WEEKS[term] || 9;
  const currentWeek = useMemo(() => getCurrentTeachingWeek(), []);
  const isCurrentTerm = currentWeek?.term === term;

  // ── Data fetching (all cached from StaffDashboard if already visited) ──────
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
  const { data: termAnalyticsCache = [] } = useQuery({
    queryKey: ['term-analytics-cache'],
    queryFn: () => api.entities.CanvasCache.list('', 5000),
    staleTime: 30000,
  });

  const termAnalytics = useMemo(() => {
    const record = termAnalyticsCache.find(r => r.cache_key === 'term_analytics');
    if (!record?.data_json) return {};
    try { return JSON.parse(record.data_json); } catch { return {}; }
  }, [termAnalyticsCache]);

  const globalCompletions = useMemo(
    () => moduleCompletions.filter(r => r.staff_id === '__global__'),
    [moduleCompletions]
  );

  // ── Per-course rows for this term ─────────────────────────────────────────
  const termCourseRows = useMemo(() => {
    const seen = new Set();
    const donePerCourse = {}, maxWeekPerCourse = {};
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t !== term) continue;
      const cid = String(c.course_id);
      donePerCourse[cid] = (donePerCourse[cid] || 0) + 1;
      const w = detectWeekInTermFromName(c.module_name);
      if (w) maxWeekPerCourse[cid] = Math.max(maxWeekPerCourse[cid] || 0, w);
    }
    const result = [];
    for (const r of rows) {
      if (r.sync_status !== 'synced') continue;
      if (seen.has(String(r.course_id))) continue;
      seen.add(String(r.course_id));
      if (!termAnalytics[String(r.course_id)]) continue;
      const tb = termAnalytics[String(r.course_id)]?.term_breakdown || {};
      const total = tb[term] || 0;
      if (total === 0) continue;
      const cid = String(r.course_id);
      result.push({ ...r, termTotal: total, termDone: donePerCourse[cid] || 0, maxDoneWeek: maxWeekPerCourse[cid] || 0 });
    }
    return result.sort((a, b) =>
      (a.sub_account_name || '').localeCompare(b.sub_account_name || '') ||
      (a.course_title || '').localeCompare(b.course_title || '')
    );
  }, [term, rows, globalCompletions, termAnalytics]);

  // ── Behind / on-track split ───────────────────────────────────────────────
  const { termBehind, termOnTrack } = useMemo(() => {
    const curWeek = isCurrentTerm ? (currentWeek?.week || 0) : null;
    const isPast  = currentWeek && term < currentWeek.term;
    const behind = [], onTrack = [];
    for (const r of termCourseRows) {
      if (curWeek !== null) {
        (r.maxDoneWeek >= curWeek ? onTrack : behind).push(r);
      } else if (isPast) {
        (r.termDone > 0 ? onTrack : behind).push(r);
      } else {
        onTrack.push(r);
      }
    }
    return { termBehind: behind, termOnTrack: onTrack };
  }, [termCourseRows, isCurrentTerm, currentWeek, term]);

  // ── Hero stats ────────────────────────────────────────────────────────────
  const termTotalModules = useMemo(() => {
    return termCourseRows.reduce((s, r) => s + r.termTotal, 0);
  }, [termCourseRows]);
  const termDoneModules = useMemo(() => {
    const done = {};
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t !== term) continue;
      done[String(c.course_id)] = (done[String(c.course_id)] || 0) + 1;
    }
    return Object.values(done).reduce((s, v) => s + v, 0);
  }, [globalCompletions, term]);
  const pct = termTotalModules > 0 ? Math.round(termDoneModules / termTotalModules * 100) : 0;

  // ── Week calendar ─────────────────────────────────────────────────────────
  const weekStats = useMemo(() => {
    const doneSets = {}, totalSets = {};
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t !== term) continue;
      const w = detectWeekInTermFromName(c.module_name);
      if (!w) continue;
      if (!doneSets[w]) doneSets[w] = new Set();
      doneSets[w].add(String(c.course_id));
    }
    for (const r of termCourseRows) {
      const wb = termAnalytics[String(r.course_id)]?.week_breakdown || {};
      const tw = wb[term] || {};
      for (let w = 1; w <= totalWeeks; w++) {
        if ((tw[w] || 0) > 0) {
          if (!totalSets[w]) totalSets[w] = new Set();
          totalSets[w].add(String(r.course_id));
        }
      }
    }
    return Array.from({ length: totalWeeks }, (_, i) => {
      const w = i + 1;
      return { week: w, total: totalSets[w]?.size || 0, done: doneSets[w]?.size || 0 };
    });
  }, [term, termCourseRows, globalCompletions, termAnalytics, totalWeeks]);

  // ── Week N+1 readiness (current term only) ────────────────────────────────
  const weekReadiness = useMemo(() => {
    const empty = { noContent: [], notConfirmed: [], confirmed: [], nextWeek: null };
    if (!isCurrentTerm || !currentWeek) return empty;
    const { week } = currentWeek;
    const nextWeek = week + 1;
    if (nextWeek > totalWeeks) return empty;
    const doneNextWeek = new Set();
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t !== term) continue;
      const w = detectWeekInTermFromName(c.module_name);
      if (w === nextWeek) doneNextWeek.add(String(c.course_id));
    }
    const seen = new Set();
    const noContent = [], notConfirmed = [], confirmed = [];
    for (const r of termCourseRows) {
      if (seen.has(String(r.course_id))) continue;
      seen.add(String(r.course_id));
      const wb = termAnalytics[String(r.course_id)]?.week_breakdown || {};
      const hasContent = (wb[term]?.[nextWeek] || 0) > 0;
      if (!hasContent) noContent.push(r);
      else if (doneNextWeek.has(String(r.course_id))) confirmed.push(r);
      else notConfirmed.push(r);
    }
    return { nextWeek, noContent, notConfirmed, confirmed };
  }, [isCurrentTerm, currentWeek, term, termCourseRows, globalCompletions, termAnalytics, totalWeeks]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-4">
        <Loader2 className="w-10 h-10 animate-spin text-blue-500" />
        <p className="text-gray-400">Loading term data…</p>
      </div>
    );
  }

  return (
    <div>
      {/* Back */}
      <button
        onClick={() => navigate('/staff-dashboard')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold mb-5 text-blue-600 hover:opacity-70 transition-opacity"
      >
        <ChevronLeft className="w-4 h-4" /> Back to Overview
      </button>

      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <div className={`rounded-2xl border-2 ${col.border} ${col.bg} p-6 flex flex-col sm:flex-row sm:items-center gap-6 mb-6`}>
        <div className="flex-1">
          <p className={`text-xs font-bold uppercase tracking-wider ${col.text} opacity-60 mb-1`}>Term {term} Analytics</p>
          <h1 className={`text-2xl font-extrabold ${col.text}`}>
            Term {term}
            {isCurrentTerm && <span className="ml-3 text-sm font-bold bg-white/60 px-2.5 py-1 rounded-full">Week {currentWeek.week} of {totalWeeks}</span>}
          </h1>
          <p className={`text-sm mt-1 ${col.text} opacity-70`}>
            {termCourseRows.length} courses · {termDoneModules} of {termTotalModules} modules marked
          </p>
        </div>
        <div className="flex items-center gap-8">
          <div className="text-center">
            <p className={`text-3xl font-extrabold ${col.text}`}>{termCourseRows.length}</p>
            <p className={`text-xs font-semibold ${col.text} opacity-60 mt-0.5`}>Courses</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-extrabold text-green-600">{termOnTrack.length}</p>
            <p className="text-xs font-semibold text-green-600 opacity-70 mt-0.5">On Track</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-extrabold text-red-600">{termBehind.length}</p>
            <p className="text-xs font-semibold text-red-600 opacity-70 mt-0.5">Behind</p>
          </div>
          <ProgressRing pct={pct} color={col.ring} bgColor={col.ringBg} />
        </div>
      </div>

      {/* ── Week N+1 Readiness (current term only) ────────────────────── */}
      {isCurrentTerm && weekReadiness.nextWeek && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden mb-6 shadow-sm">
          <div className="px-5 py-3 border-b border-gray-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <p className="text-sm font-bold text-gray-900 flex-1">Week {weekReadiness.nextWeek} Readiness</p>
            <span className="text-xs text-gray-400">Next week prep status</span>
          </div>
          {/* Tabs */}
          <div className="flex border-b border-gray-100">
            {[
              { key: 'noContent',    label: 'No Content',    count: weekReadiness.noContent.length,    activeClass: 'text-red-700 border-red-500 bg-red-50' },
              { key: 'notConfirmed', label: 'Not Confirmed', count: weekReadiness.notConfirmed.length, activeClass: 'text-orange-700 border-orange-500 bg-orange-50' },
              { key: 'confirmed',    label: 'Confirmed',     count: weekReadiness.confirmed.length,    activeClass: 'text-green-700 border-green-500 bg-green-50' },
            ].map(({ key, label, count, activeClass }) => (
              <button
                key={key}
                onClick={() => setReadinessTab(key)}
                className={`flex-1 py-2.5 text-xs font-bold border-b-2 transition-colors ${
                  readinessTab === key ? activeClass : 'text-gray-400 border-transparent hover:text-gray-600 hover:bg-gray-50'
                }`}
              >
                {label}
                <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                  readinessTab === key ? 'bg-white/60' : 'bg-gray-100 text-gray-500'
                }`}>{count}</span>
              </button>
            ))}
          </div>
          {/* Tab content */}
          <div className="overflow-y-auto" style={{ maxHeight: 260 }}>
            {(() => {
              const list = readinessTab === 'noContent' ? weekReadiness.noContent
                : readinessTab === 'notConfirmed' ? weekReadiness.notConfirmed
                : weekReadiness.confirmed;
              const emptyMsg = readinessTab === 'noContent' ? 'All courses have content ready'
                : readinessTab === 'notConfirmed' ? 'All content confirmed'
                : 'No courses confirmed yet';
              const rowHover = readinessTab === 'noContent' ? 'hover:bg-red-50'
                : readinessTab === 'notConfirmed' ? 'hover:bg-orange-50' : 'hover:bg-green-50';
              if (list.length === 0) return (
                <div className="text-center py-10">
                  <CheckCircle2 className="w-6 h-6 text-green-300 mx-auto mb-2" />
                  <p className="text-xs text-gray-400">{emptyMsg}</p>
                </div>
              );
              return (
                <table className="w-full">
                  <tbody className="divide-y divide-gray-50">
                    {list.map(r => (
                      <tr key={r.id} className={`cursor-pointer transition-colors ${rowHover}`}
                        onClick={() => navigate(`/courses/${r.course_id}?tab=modules&from=staff`)}>
                        <td className="px-5 py-3">
                          <p className="text-sm font-semibold text-gray-800 truncate">{r.course_title || 'Untitled'}</p>
                          <p className="text-[11px] text-gray-400 truncate">{r.sub_account_name || r.staff_name || ''}</p>
                        </td>
                        <td className="px-4 py-3 text-right shrink-0">
                          <ExternalLink className="w-3 h-3 text-gray-300 inline-block" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
          </div>
        </div>
      )}

      {/* ── Week Calendar ────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-6 shadow-sm">
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-1.5">
          <CalendarDays className="w-3.5 h-3.5" /> Weekly Progress
        </p>
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${totalWeeks}, minmax(0, 1fr))` }}>
          {weekStats.map(({ week, total, done }) => {
            const isNow  = isCurrentTerm && currentWeek?.week === week;
            const isPast = isCurrentTerm && currentWeek?.week > week;
            const isFuture = isCurrentTerm && currentWeek?.week < week;
            const weekPct = total > 0 ? Math.round(done / total * 100) : 0;
            const barColor = weekPct === 100 ? '#16a34a' : isPast && weekPct < 100 ? '#dc2626' : col.bar;
            return (
              <div key={week} className={`rounded-xl p-2.5 text-center border-2 transition-all ${
                isNow
                  ? `${col.bg} ${col.border}`
                  : isPast && weekPct < 100 ? 'border-red-100 bg-red-50'
                  : weekPct === 100 ? 'border-green-100 bg-green-50'
                  : 'border-gray-100 bg-white'
              }`}>
                <p className={`text-[9px] font-bold leading-none mb-1.5 ${
                  isNow ? col.text : isPast && weekPct < 100 ? 'text-red-400' : weekPct === 100 ? 'text-green-600' : 'text-gray-400'
                }`}>
                  Wk {week}{isNow ? ' ◀' : ''}
                </p>
                <p className={`text-xs font-bold leading-none ${
                  weekPct === 100 ? 'text-green-600'
                  : isPast && weekPct < 100 ? 'text-red-500'
                  : isNow ? col.text
                  : isFuture ? 'text-gray-300'
                  : 'text-gray-500'
                }`}>
                  {total === 0 ? '—' : `${weekPct}%`}
                </p>
                {total > 0 && <p className="text-[9px] text-gray-400 mt-0.5">{done}/{total}</p>}
                <div className="mt-1.5 h-1 bg-gray-100 rounded-full overflow-hidden">
                  {total > 0 && <div className="h-full rounded-full" style={{ width: `${weekPct}%`, backgroundColor: barColor }} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Behind / On Track tables ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* Behind */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-gray-100 flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
            <p className="text-sm font-bold text-gray-800 flex-1">Behind</p>
            <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
              {termBehind.length}
            </span>
          </div>
          {termBehind.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <CheckCircle2 className="w-8 h-8 text-green-300 mx-auto mb-2" />
              <p className="text-sm text-gray-400">All courses on track</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50 max-h-96 overflow-y-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="text-left px-5 py-2.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Course</th>
                    <th className="text-left px-3 py-2.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider hidden sm:table-cell">Teacher</th>
                    <th className="text-right px-5 py-2.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {termBehind.map(r => (
                    <tr
                      key={r.id}
                      className="hover:bg-red-50 cursor-pointer transition-colors"
                      onClick={() => navigate(`/courses/${r.course_id}?tab=modules&from=staff`)}
                    >
                      <td className="px-5 py-3">
                        <p className="text-sm font-semibold text-gray-800 truncate max-w-[160px]">{r.course_title || 'Untitled'}</p>
                        <p className="text-[11px] text-gray-400 truncate">{r.sub_account_name || r.curriculum || ''}</p>
                      </td>
                      <td className="px-3 py-3 hidden sm:table-cell">
                        <p className="text-xs text-gray-500 truncate max-w-[100px]">{r.staff_name || '—'}</p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-lg whitespace-nowrap">
                          {r.maxDoneWeek > 0 ? `Wk ${r.maxDoneWeek}/${isCurrentTerm ? currentWeek?.week : ''}` : 'Not started'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* On Track */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-gray-100 flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-green-500 shrink-0" />
            <p className="text-sm font-bold text-gray-800 flex-1">On Track</p>
            <span className="text-xs font-bold text-green-700 bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-full">
              {termOnTrack.length}
            </span>
          </div>
          {termOnTrack.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="text-sm text-gray-400">No on-track courses yet</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50 max-h-96 overflow-y-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="text-left px-5 py-2.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Course</th>
                    <th className="text-left px-3 py-2.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider hidden sm:table-cell">Teacher</th>
                    <th className="text-right px-5 py-2.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {termOnTrack.map(r => {
                    const p = r.termTotal > 0 ? Math.round(r.termDone / r.termTotal * 100) : 0;
                    return (
                      <tr
                        key={r.id}
                        className="hover:bg-green-50 cursor-pointer transition-colors"
                        onClick={() => navigate(`/courses/${r.course_id}?tab=modules&from=staff`)}
                      >
                        <td className="px-5 py-3">
                          <p className="text-sm font-semibold text-gray-800 truncate max-w-[160px]">{r.course_title || 'Untitled'}</p>
                          <p className="text-[11px] text-gray-400 truncate">{r.sub_account_name || r.curriculum || ''}</p>
                        </td>
                        <td className="px-3 py-3 hidden sm:table-cell">
                          <p className="text-xs text-gray-500 truncate max-w-[100px]">{r.staff_name || '—'}</p>
                        </td>
                        <td className="px-5 py-3 text-right">
                          {p === 100
                            ? <span className="text-xs font-bold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-lg">Done ✓</span>
                            : <span className="text-xs font-bold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-lg">{p}%</span>
                          }
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
