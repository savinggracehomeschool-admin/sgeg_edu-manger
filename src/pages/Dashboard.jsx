import React, { useMemo, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { useToast } from '@/components/ui/use-toast';
import {
  AlertTriangle, CheckCircle2, RefreshCw, Loader2,
  CalendarDays, ExternalLink,
} from 'lucide-react';
import { getCurrentTeachingWeek, detectTermFromName, detectWeekInTermFromName } from '@/lib/termConfig';

const TERM_COLORS = {
  1: { text: 'text-violet-700', bar: '#7c3aed', border: 'border-violet-300', bg: 'bg-violet-50', ring: '#7c3aed', ringBg: '#ede9fe' },
  2: { text: 'text-blue-700',   bar: '#2563eb', border: 'border-blue-300',   bg: 'bg-blue-50',   ring: '#2563eb', ringBg: '#dbeafe' },
  3: { text: 'text-teal-700',   bar: '#0d9488', border: 'border-teal-300',   bg: 'bg-teal-50',   ring: '#0d9488', ringBg: '#ccfbf1' },
  4: { text: 'text-amber-700',  bar: '#d97706', border: 'border-amber-300',  bg: 'bg-amber-50',  ring: '#d97706', ringBg: '#fef3c7' },
};
const TERM_WEEKS = { 1: 7, 2: 9, 3: 7, 4: 7 };

function ProgressRing({ pct, color, bgColor }) {
  const r = 27, circ = 2 * Math.PI * r;
  return (
    <div style={{ width: 64, height: 64, position: 'relative', flexShrink: 0 }}>
      <svg width="64" height="64" viewBox="0 0 64 64" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="32" cy="32" r={r} fill="none" stroke={bgColor} strokeWidth="7" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="7"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - pct / 100)} strokeLinecap="round" />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 800, color }}>{pct}%</span>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(null);
  const [selectedTerm, setSelectedTerm] = useState(() => getCurrentTeachingWeek()?.term || 2);
  const [drillDown, setDrillDown] = useState({ type: 'behind' });
  const [weekTab, setWeekTab] = useState('missing');
  const [readinessTab, setReadinessTab] = useState('noContent');
  const currentWeek = useMemo(() => getCurrentTeachingWeek(), []);

  const handleTermSelect = useCallback((t) => {
    setSelectedTerm(t);
    setDrillDown({ type: 'behind' });
  }, []);

  const handleSync = useCallback(async () => {
    if (syncing) return;
    setSyncing(true); setSyncProgress(null);
    try {
      let done = false, i = 0;
      while (!done && i < 200) {
        const res = await api.functions.invoke('syncStaffCoursesWorker', {});
        const d = res?.data ?? res ?? {};
        setSyncProgress({ synced: d.synced ?? 0, total: d.total ?? 0 });
        if (d.done || (d.pending ?? 1) === 0) done = true;
        else await new Promise(r => setTimeout(r, 400));
        i++;
      }
      queryClient.invalidateQueries({ queryKey: ['staff-course-sync'] });
    } catch (e) {
      console.error(e);
      toast({ title: 'Sync failed', description: e?.message || 'Could not connect to server.', variant: 'destructive', duration: 5000 });
    }
    finally { setSyncing(false); }
  }, [syncing, queryClient]);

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
  const { data: termAnalyticsCache = [] } = useQuery({
    queryKey: ['term-analytics-cache'],
    queryFn: () => api.entities.CanvasCache.list('', 5000),
    staleTime: 30000,
  });

  const termAnalytics = useMemo(() => {
    const rec = termAnalyticsCache.find(r => r.cache_key === 'term_analytics');
    if (!rec?.data_json) return {};
    try { return JSON.parse(rec.data_json); } catch { return {}; }
  }, [termAnalyticsCache]);

  const globalCompletions = useMemo(
    () => moduleCompletions.filter(r => r.staff_id === '__global__'),
    [moduleCompletions]
  );

  // ── Term totals ───────────────────────────────────────────────────────────
  const termTotals = useMemo(() => {
    const seen = new Set(), t = { 1:0,2:0,3:0,4:0 };
    for (const r of rows) {
      if (r.sync_status !== 'synced' || seen.has(String(r.course_id))) continue;
      seen.add(String(r.course_id));
      const tb = termAnalytics[String(r.course_id)]?.term_breakdown || {};
      for (const n of [1,2,3,4]) t[n] += (tb[n] || 0);
    }
    return t;
  }, [rows, termAnalytics]);

  const termGlobalDone = useMemo(() => {
    const d = { 1:0,2:0,3:0,4:0 };
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t >= 1 && t <= 4) d[t]++;
    }
    return d;
  }, [globalCompletions]);

  // ── Next-week alert ───────────────────────────────────────────────────────
  const nextWeekAlertCount = useMemo(() => {
    if (!currentWeek) return 0;
    const { term, week, totalWeeks } = currentWeek;
    const nw = week + 1;
    if (nw > totalWeeks) return 0;
    const doneNW = new Set();
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t !== term) continue;
      if (detectWeekInTermFromName(c.module_name) === nw) doneNW.add(String(c.course_id));
    }
    const seen = new Set(); let count = 0;
    for (const r of rows) {
      if (r.sync_status !== 'synced') continue;
      if (seen.has(String(r.course_id))) continue;
      seen.add(String(r.course_id));
      if (!termAnalytics[String(r.course_id)]) continue;
      const tb = termAnalytics[String(r.course_id)]?.term_breakdown || {};
      if ((tb[term] || 0) === 0) continue;
      const wb = termAnalytics[String(r.course_id)]?.week_breakdown || {};
      if ((wb[term]?.[nw] || 0) === 0 || !doneNW.has(String(r.course_id))) count++;
    }
    return count;
  }, [rows, globalCompletions, currentWeek, termAnalytics]);

  // ── Term course rows ──────────────────────────────────────────────────────
  const termCourseRows = useMemo(() => {
    if (!selectedTerm) return [];
    const seen = new Set(), donePC = {}, maxWkPC = {};
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t !== selectedTerm) continue;
      const cid = String(c.course_id);
      donePC[cid] = (donePC[cid] || 0) + 1;
      const w = detectWeekInTermFromName(c.module_name);
      if (w) maxWkPC[cid] = Math.max(maxWkPC[cid] || 0, w);
    }
    const result = [];
    for (const r of rows) {
      if (r.sync_status !== 'synced') continue;
      if (seen.has(String(r.course_id))) continue;
      seen.add(String(r.course_id));
      if (!termAnalytics[String(r.course_id)]) continue;
      const tb = termAnalytics[String(r.course_id)]?.term_breakdown || {};
      const total = tb[selectedTerm] || 0;
      if (total === 0) continue;
      const cid = String(r.course_id);
      const termWb = termAnalytics[cid]?.week_breakdown?.[selectedTerm] || {};
      const maxContentWeek = Object.entries(termWb)
        .filter(([, cnt]) => cnt > 0)
        .reduce((mx, [w]) => Math.max(mx, parseInt(w)), 0);
      result.push({ ...r, termTotal: total, termDone: donePC[cid] || 0, maxDoneWeek: maxWkPC[cid] || 0, maxContentWeek });
    }
    return result.sort((a, b) =>
      (a.sub_account_name || '').localeCompare(b.sub_account_name || '') ||
      (a.course_title || '').localeCompare(b.course_title || '')
    );
  }, [selectedTerm, rows, globalCompletions, termAnalytics]);

  const { termBehind, termOnTrack } = useMemo(() => {
    const isCurrentT = currentWeek?.term === selectedTerm;
    const isPast = currentWeek && selectedTerm < currentWeek?.term;
    const behind = [], onTrack = [];
    for (const r of termCourseRows) {
      if (isCurrentT) {
        ((r.maxContentWeek || 0) >= (currentWeek?.week || 0) ? onTrack : behind).push(r);
      } else if (isPast) {
        (r.termDone > 0 ? onTrack : behind).push(r);
      } else {
        onTrack.push(r);
      }
    }
    return { termBehind: behind, termOnTrack: onTrack };
  }, [termCourseRows, selectedTerm, currentWeek]);

  const weekStats = useMemo(() => {
    if (!selectedTerm) return [];
    const tw = TERM_WEEKS[selectedTerm] || 9;
    const doneSets = {}, totalSets = {};
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t !== selectedTerm) continue;
      const w = detectWeekInTermFromName(c.module_name);
      if (!w) continue;
      if (!doneSets[w]) doneSets[w] = new Set();
      doneSets[w].add(String(c.course_id));
    }
    for (const r of termCourseRows) {
      const wb = termAnalytics[String(r.course_id)]?.week_breakdown || {};
      const tw2 = wb[selectedTerm] || {};
      for (let w = 1; w <= tw; w++) {
        if ((tw2[w] || 0) > 0) {
          if (!totalSets[w]) totalSets[w] = new Set();
          totalSets[w].add(String(r.course_id));
        }
      }
    }
    return Array.from({ length: tw }, (_, i) => {
      const w = i + 1;
      return { week: w, total: totalSets[w]?.size || 0, done: doneSets[w]?.size || 0 };
    });
  }, [selectedTerm, termCourseRows, globalCompletions, termAnalytics]);

  const termPct = useMemo(() => {
    const total = termTotals[selectedTerm] || 0;
    const done  = termGlobalDone[selectedTerm] || 0;
    return total > 0 ? Math.round(done / total * 100) : 0;
  }, [selectedTerm, termTotals, termGlobalDone]);

  const weekReadiness = useMemo(() => {
    const empty = { noContent: [], notConfirmed: [], confirmed: [], nextWeek: null };
    if (!currentWeek || currentWeek.term !== selectedTerm) return empty;
    const { term, week, totalWeeks } = currentWeek;
    const nw = week + 1;
    if (nw > totalWeeks) return empty;
    const doneNW = new Set();
    for (const c of globalCompletions) {
      const t = c.term_number || detectTermFromName(c.module_name);
      if (t !== term) continue;
      if (detectWeekInTermFromName(c.module_name) === nw) doneNW.add(String(c.course_id));
    }
    const seen = new Set(), noContent = [], notConfirmed = [], confirmed = [];
    for (const r of termCourseRows) {
      if (seen.has(String(r.course_id))) continue;
      seen.add(String(r.course_id));
      const wb = termAnalytics[String(r.course_id)]?.week_breakdown || {};
      const hasContent = (wb[term]?.[nw] || 0) > 0;
      if (!hasContent) noContent.push(r);
      else if (doneNW.has(String(r.course_id))) confirmed.push(r);
      else notConfirmed.push(r);
    }
    return { nextWeek: nw, noContent, notConfirmed, confirmed };
  }, [currentWeek, selectedTerm, termCourseRows, globalCompletions, termAnalytics]);

  // Ahead = on-track courses with content beyond the current week
  const termAhead = useMemo(
    () => currentWeek?.term === selectedTerm
      ? termOnTrack.filter(r => (r.maxContentWeek || 0) > (currentWeek?.week || 0))
      : [],
    [termOnTrack, currentWeek, selectedTerm]
  );

  // ── Drill-down content ────────────────────────────────────────────────────
  const drillDownContent = useMemo(() => {
    if (drillDown.type === 'behind') {
      return {
        title: 'Behind',
        subtitle: 'No Canvas content uploaded for the current week',
        count: termBehind.length,
        list: termBehind,
        split: null,
      };
    }
    if (drillDown.type === 'ontrack') {
      return {
        title: 'On Track',
        subtitle: 'Content ready for current week or ahead of schedule',
        count: termOnTrack.length,
        list: termOnTrack,
        split: null,
      };
    }
    if (drillDown.type === 'ahead') {
      return {
        title: 'Ahead of Schedule',
        subtitle: 'Content already uploaded beyond the current week',
        count: termAhead.length,
        list: termAhead,
        split: null,
      };
    }
    if (drillDown.type === 'all') {
      return {
        title: 'All Courses',
        subtitle: `All synced courses for Term ${selectedTerm}`,
        count: termCourseRows.length,
        list: termCourseRows,
        split: null,
      };
    }
    if (drillDown.type === 'not_confirmed') {
      return {
        title: 'Not Confirmed',
        subtitle: `Week ${weekReadiness.nextWeek} — content exists but not yet confirmed`,
        count: weekReadiness.notConfirmed.length,
        list: weekReadiness.notConfirmed,
        split: null,
      };
    }
    if (drillDown.type === 'confirmed') {
      return {
        title: 'Confirmed Ready',
        subtitle: `Week ${weekReadiness.nextWeek} — content confirmed and ready`,
        count: weekReadiness.confirmed.length,
        list: weekReadiness.confirmed,
        split: null,
      };
    }
    if (drillDown.type === 'week') {
      const w = drillDown.week;
      const have = [], missing = [];
      for (const r of termCourseRows) {
        const termWb = termAnalytics[String(r.course_id)]?.week_breakdown?.[selectedTerm] || {};
        ((termWb[w] || 0) > 0 ? have : missing).push(r);
      }
      return {
        title: `Week ${w}`,
        subtitle: `${have.length} have content · ${missing.length} missing`,
        count: termCourseRows.length,
        list: null,
        split: { have, missing, week: w },
      };
    }
    return { title: '', subtitle: '', count: 0, list: [], split: null };
  }, [drillDown, termBehind, termOnTrack, termAhead, termCourseRows, termAnalytics, selectedTerm, weekReadiness]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <p className="text-gray-400 text-sm">Loading dashboard…</p>
      </div>
    );
  }

  const col = TERM_COLORS[selectedTerm] || TERM_COLORS[2];

  return (
    <div>

      {/* ─── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-xl font-extrabold text-gray-900">Dashboard</h1>
          {currentWeek && (
            <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1.5">
              <CalendarDays className="w-3 h-3" />
              Term {currentWeek.term} · Week {currentWeek.week} of {currentWeek.totalWeeks}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
            {[1,2,3,4].map(t => {
              const tc = TERM_COLORS[t];
              const isNow = currentWeek?.term === t;
              return (
                <button key={t} onClick={() => handleTermSelect(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    selectedTerm === t ? 'text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
                  }`}
                  style={selectedTerm === t ? { background: tc.bar } : {}}
                >
                  T{t}{isNow ? ' ●' : ''}
                </button>
              );
            })}
          </div>
          <button onClick={handleSync} disabled={syncing}
            className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm text-white disabled:opacity-60 transition-all"
            style={{ background: '#0A2240' }}
          >
            {syncing
              ? <><Loader2 className="w-4 h-4 animate-spin" />{syncProgress ? `${syncProgress.synced}/${syncProgress.total}` : 'Starting…'}</>
              : <><RefreshCw className="w-4 h-4" /> Sync</>
            }
          </button>
        </div>
      </div>

      {/* ─── Term hero — numbers are clickable ───────────────────────────── */}
      <div className={`flex items-center gap-5 rounded-2xl border-2 ${col.border} ${col.bg} px-5 py-3.5 mb-4`}>
        <div className="flex-1 min-w-0">
          <p className={`text-[10px] font-bold uppercase tracking-wider ${col.text} opacity-60`}>
            {currentWeek?.term === selectedTerm ? 'Current Term' : selectedTerm < (currentWeek?.term || 5) ? 'Past Term' : 'Upcoming Term'}
          </p>
          <h2 className={`text-lg font-extrabold ${col.text}`}>
            Term {selectedTerm}
            {currentWeek?.term === selectedTerm && (
              <span className="ml-2 text-xs font-bold bg-white/60 px-2 py-0.5 rounded-full">
                Week {currentWeek.week}/{currentWeek.totalWeeks}
              </span>
            )}
          </h2>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {[
            { type: 'all',     n: termCourseRows.length, l: 'Courses',  c: col.text },
            { type: 'ontrack', n: termOnTrack.length,    l: 'On Track', c: 'text-green-600' },
            ...(termAhead.length > 0 ? [{ type: 'ahead', n: termAhead.length, l: 'Ahead', c: 'text-blue-600' }] : []),
            { type: 'behind',  n: termBehind.length,     l: 'Behind',   c: termBehind.length > 0 ? 'text-red-600' : 'text-gray-400' },
          ].map(({ type, n, l, c: tc }) => (
            <button
              key={type}
              onClick={() => setDrillDown({ type })}
              title={`Click to see ${l.toLowerCase()} courses`}
              className={`text-center px-3 py-2 rounded-xl transition-all hover:bg-white/50 ${
                drillDown.type === type ? 'bg-white/70 shadow-sm ring-1 ring-white' : ''
              }`}
            >
              <p className={`text-2xl font-extrabold leading-none ${tc}`}>{n}</p>
              <p className={`text-[9px] font-bold uppercase tracking-wide mt-0.5 ${tc} opacity-70`}>{l}</p>
            </button>
          ))}
          <ProgressRing pct={termPct} color={col.ring} bgColor={col.ringBg} />
        </div>
      </div>

      {/* ─── Alert strip ─────────────────────────────────────────────────── */}
      {currentWeek && nextWeekAlertCount > 0 && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 mb-3">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <p className="text-sm font-bold text-red-800 flex-1">
            {nextWeekAlertCount} course{nextWeekAlertCount !== 1 ? 's' : ''} not ready for Week {currentWeek.week + 1}
          </p>
        </div>
      )}

      {/* ─── Week Readiness card ─────────────────────────────────────────── */}
      {currentWeek?.term === selectedTerm && weekReadiness.nextWeek && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm mb-4 overflow-hidden">
          {/* Card header */}
          <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="text-sm font-bold text-gray-900">Week {weekReadiness.nextWeek} Readiness</span>
            <span className="text-[10px] text-gray-400 ml-1">Next week prep status across all courses</span>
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
          <div className="overflow-y-auto" style={{ maxHeight: 220 }}>
            {(() => {
              const list = readinessTab === 'noContent' ? weekReadiness.noContent
                : readinessTab === 'notConfirmed' ? weekReadiness.notConfirmed
                : weekReadiness.confirmed;
              const emptyMsg = readinessTab === 'noContent' ? 'All courses have content ready'
                : readinessTab === 'notConfirmed' ? 'All courses with content are confirmed'
                : 'No courses confirmed yet';
              const rowHover = readinessTab === 'noContent' ? 'hover:bg-red-50'
                : readinessTab === 'notConfirmed' ? 'hover:bg-orange-50'
                : 'hover:bg-green-50';
              if (list.length === 0) return (
                <div className="text-center py-8">
                  <CheckCircle2 className="w-6 h-6 text-green-300 mx-auto mb-1.5" />
                  <p className="text-xs text-gray-400">{emptyMsg}</p>
                </div>
              );
              return (
                <table className="w-full">
                  <tbody className="divide-y divide-gray-50">
                    {list.map(r => (
                      <tr key={r.id} className={`cursor-pointer transition-colors ${rowHover}`}
                        onClick={() => navigate(`/courses/${r.course_id}?tab=modules&from=staff`)}>
                        <td className="px-4 py-2.5">
                          <p className="text-xs font-semibold text-gray-800 truncate">{r.course_title || 'Untitled'}</p>
                          <p className="text-[10px] text-gray-400 truncate">{r.sub_account_name || r.staff_name || ''}</p>
                        </td>
                        <td className="px-3 py-2.5 text-right shrink-0">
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

      {/* ─── Main grid: week calendar (left) + drill-down panel (right) ───── */}
      <div className="grid gap-4" style={{ gridTemplateColumns: '190px 1fr' }}>

        {/* Week calendar — every row is clickable */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
          <div className="px-3 py-2.5 border-b border-gray-100">
            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Weekly Progress</p>
            <p className="text-[9px] text-gray-300 mt-0.5">Click a week to inspect</p>
          </div>
          <div>
            {weekStats.map(({ week, total, done }) => {
              const isNow     = currentWeek?.term === selectedTerm && currentWeek.week === week;
              const isPastWk  = currentWeek?.term === selectedTerm && currentWeek.week > week;
              const pct       = total > 0 ? Math.round(done / total * 100) : 0;
              const barColor  = pct === 100 ? '#16a34a' : isPastWk && pct < 100 ? '#dc2626' : col.bar;
              const rowBg     = isNow ? col.bg : isPastWk && pct < 100 ? 'bg-red-50' : pct === 100 ? 'bg-green-50' : '';
              const numColor  = isNow ? col.text : isPastWk && pct < 100 ? 'text-red-600' : pct === 100 ? 'text-green-700' : 'text-gray-400';
              const isActive  = drillDown.type === 'week' && drillDown.week === week;
              return (
                <button
                  key={week}
                  onClick={() => { setDrillDown({ type: 'week', week }); setWeekTab('missing'); }}
                  className={`w-full flex items-center gap-2 px-3 py-2 border-b border-gray-50 last:border-0 text-left transition-colors ${rowBg} ${
                    isActive ? 'ring-2 ring-inset ring-blue-400' : 'hover:brightness-95'
                  }`}
                >
                  <span className={`text-[10px] font-bold w-9 shrink-0 ${numColor}`}>
                    Wk {week}{isNow ? ' ◀' : ''}
                  </span>
                  <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    {total > 0 && <div className="h-full rounded-full" style={{ width: `${pct}%`, background: barColor }} />}
                  </div>
                  <span className={`text-[10px] font-bold w-6 text-right shrink-0 ${numColor}`}>
                    {total === 0 ? '—' : `${pct}%`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Drill-down panel */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm flex flex-col">

          {/* Panel header */}
          <div className="px-4 py-3 border-b border-gray-100 flex items-start gap-3 shrink-0">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-gray-900">{drillDownContent.title}
                <span className="ml-2 text-xs font-bold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">{drillDownContent.count}</span>
              </p>
              <p className="text-[10px] text-gray-400 mt-0.5">{drillDownContent.subtitle}</p>
            </div>
          </div>

          {/* Panel body */}
          {drillDownContent.split ? (
            /* Week split: tabbed — Missing / Has Content */
            <div className="flex flex-col flex-1 overflow-hidden">
              {/* Tab buttons */}
              <div className="flex border-b border-gray-100 shrink-0">
                <button
                  onClick={() => setWeekTab('missing')}
                  className={`flex-1 py-2.5 text-xs font-bold transition-colors border-b-2 ${
                    weekTab === 'missing'
                      ? 'text-red-700 border-red-500 bg-red-50'
                      : 'text-gray-400 border-transparent hover:text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  Missing Content ({drillDownContent.split.missing.length})
                </button>
                <button
                  onClick={() => setWeekTab('have')}
                  className={`flex-1 py-2.5 text-xs font-bold transition-colors border-b-2 ${
                    weekTab === 'have'
                      ? 'text-green-700 border-green-500 bg-green-50'
                      : 'text-gray-400 border-transparent hover:text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  Has Content ({drillDownContent.split.have.length})
                </button>
              </div>
              {/* Tab content */}
              <div className="overflow-y-auto flex-1" style={{ maxHeight: 440 }}>
                {weekTab === 'missing' ? (
                  drillDownContent.split.missing.length === 0 ? (
                    <div className="text-center py-10">
                      <CheckCircle2 className="w-7 h-7 text-green-300 mx-auto mb-2" />
                      <p className="text-xs text-gray-400">All courses have content for this week</p>
                    </div>
                  ) : (
                    <table className="w-full">
                      <tbody className="divide-y divide-gray-50">
                        {drillDownContent.split.missing.map(r => (
                          <tr key={r.id}
                            className="hover:bg-red-50 cursor-pointer transition-colors"
                            onClick={() => navigate(`/courses/${r.course_id}?tab=modules&from=staff`)}>
                            <td className="px-4 py-2.5">
                              <p className="text-xs font-semibold text-gray-800 truncate">{r.course_title || 'Untitled'}</p>
                              <p className="text-[10px] text-gray-400 truncate">{r.sub_account_name || r.staff_name || ''}</p>
                            </td>
                            <td className="px-3 py-2.5 text-right shrink-0">
                              <ExternalLink className="w-3 h-3 text-gray-300 inline-block" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                ) : (
                  drillDownContent.split.have.length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-10">None yet</p>
                  ) : (
                    <table className="w-full">
                      <tbody className="divide-y divide-gray-50">
                        {drillDownContent.split.have.map(r => (
                          <tr key={r.id}
                            className="hover:bg-green-50 cursor-pointer transition-colors"
                            onClick={() => navigate(`/courses/${r.course_id}?tab=modules&from=staff`)}>
                            <td className="px-4 py-2.5">
                              <p className="text-xs font-semibold text-gray-800 truncate">{r.course_title || 'Untitled'}</p>
                              <p className="text-[10px] text-gray-400 truncate">{r.sub_account_name || r.staff_name || ''}</p>
                            </td>
                            <td className="px-3 py-2.5 text-right shrink-0">
                              <ExternalLink className="w-3 h-3 text-gray-300 inline-block" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                )}
              </div>
            </div>
          ) : (
            /* Single list view (behind / on track / all) */
            <div className="overflow-y-auto flex-1" style={{ maxHeight: 460 }}>
              {drillDownContent.list?.length === 0 ? (
                <div className="text-center py-12">
                  <CheckCircle2 className="w-8 h-8 text-green-300 mx-auto mb-2" />
                  <p className="text-xs text-gray-400">
                    {drillDown.type === 'behind' ? 'All courses on track' : 'No courses yet'}
                  </p>
                </div>
              ) : (
                <table className="w-full">
                  <tbody className="divide-y divide-gray-50">
                    {drillDownContent.list?.map(r => {
                      const isBehind  = drillDown.type === 'behind';
                      const isOnTrack = drillDown.type === 'ontrack';
                      const isAhead   = isOnTrack && (r.maxContentWeek || 0) > (currentWeek?.week || 0);
                      const badge = isBehind
                        ? (r.maxContentWeek > 0 ? `To Wk ${r.maxContentWeek}` : 'No content')
                        : isOnTrack
                          ? (isAhead ? `Ahead Wk ${r.maxContentWeek}` : `Wk ${r.maxContentWeek} ✓`)
                          : null;
                      const badgeColor = isBehind ? 'text-red-600' : isAhead ? 'text-blue-600' : 'text-green-600';
                      return (
                        <tr key={r.id}
                          className={`cursor-pointer transition-colors ${
                            isBehind ? 'hover:bg-red-50' : isOnTrack ? 'hover:bg-green-50' : 'hover:bg-gray-50'
                          }`}
                          onClick={() => navigate(`/courses/${r.course_id}?tab=modules&from=staff`)}>
                          <td className="px-4 py-2.5">
                            <p className="text-xs font-semibold text-gray-800 truncate max-w-[300px]">{r.course_title || 'Untitled'}</p>
                            <p className="text-[10px] text-gray-400 truncate">{r.sub_account_name || r.staff_name || ''}</p>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            {badge && <span className={`text-[10px] font-bold ${badgeColor} mr-1.5`}>{badge}</span>}
                            <ExternalLink className="w-3 h-3 text-gray-300 inline-block" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

        </div>
      </div>

    </div>
  );
}
