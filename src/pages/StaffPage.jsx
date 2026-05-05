import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { Loader2, ChevronRight, Search } from 'lucide-react';
import { getCurrentTeachingWeek } from '@/lib/termConfig';

export default function StaffPage() {
  const navigate = useNavigate();
  const currentWeek = useMemo(() => getCurrentTeachingWeek(), []);
  const currentTerm = currentWeek?.term || 2;

  const [search, setSearch]           = useState('');
  const [activeFilter, setActiveFilter] = useState('all');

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
  const { data: termAnalyticsCache = [] } = useQuery({
    queryKey: ['term-analytics-cache'],
    queryFn: () => api.entities.CanvasCache.list('', 5000),
    staleTime: 30000,
  });

  // ── Parse CanvasCache ─────────────────────────────────────────────────────
  const termAnalytics = useMemo(() => {
    const rec = termAnalyticsCache.find(r => r.cache_key === 'term_analytics');
    if (!rec?.data_json) return {};
    try { return JSON.parse(rec.data_json); } catch { return {}; }
  }, [termAnalyticsCache]);

  // ── Build staff list ──────────────────────────────────────────────────────
  const staffList = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      if (!r.staff_id) continue;
      if (!map.has(r.staff_id)) map.set(r.staff_id, {
        id: r.staff_id,
        full_name: r.staff_name || `User ${r.staff_id}`,
        email: r.staff_email || '',
        rows: [],
      });
      map.get(r.staff_id).rows.push(r);
    }
    return Array.from(map.values()).sort((a, b) => a.full_name.localeCompare(b.full_name));
  }, [rows]);

  // ── Per-staff completion counts ───────────────────────────────────────────
  const staffStatsMap = useMemo(() => {
    const map = new Map();
    const get = id => { if (!map.has(id)) map.set(id, { modules: 0, quizzes: 0 }); return map.get(id); };
    for (const c of moduleCompletions) if (c.staff_id && c.staff_id !== '__global__') get(c.staff_id).modules++;
    for (const c of quizCompletions)   if (c.staff_id) get(c.staff_id).quizzes++;
    return map;
  }, [moduleCompletions, quizCompletions]);

  // ── Per-staff term analytics (behind / on track / ahead) ──────────────────
  // Courses with no analytics data count as Behind (no content classified = unknown / missing)
  const staffTermMap = useMemo(() => {
    const cur = currentWeek?.week || 0;
    const map = new Map();
    for (const staff of staffList) {
      const seen = new Set();
      let behind = 0, onTrack = 0, ahead = 0;
      for (const r of staff.rows) {
        const cid = String(r.course_id);
        if (seen.has(cid)) continue;
        seen.add(cid);
        const analytics = termAnalytics[cid];
        const termTotal = analytics?.term_breakdown?.[currentTerm] || 0;
        if (!analytics || termTotal === 0) { behind++; continue; }
        const termWb = analytics.week_breakdown?.[currentTerm] || {};
        const maxContentWeek = Object.entries(termWb)
          .filter(([, cnt]) => cnt > 0)
          .reduce((mx, [w]) => Math.max(mx, parseInt(w)), 0);
        if (maxContentWeek >= cur) {
          onTrack++;
          if (maxContentWeek > cur) ahead++;
        } else {
          behind++;
        }
      }
      map.set(String(staff.id), { behind, onTrack, ahead });
    }
    return map;
  }, [staffList, termAnalytics, currentTerm, currentWeek]);

  // ── Filter button counts ──────────────────────────────────────────────────
  const filterCounts = useMemo(() => {
    let hasBehind = 0, allOnTrack = 0, hasAhead = 0;
    for (const staff of staffList) {
      const t = staffTermMap.get(String(staff.id)) || { behind: 0, onTrack: 0, ahead: 0 };
      if (t.behind > 0)                      hasBehind++;
      if (t.behind === 0 && t.onTrack > 0)   allOnTrack++;
      if (t.ahead > 0)                       hasAhead++;
    }
    return { hasBehind, allOnTrack, hasAhead };
  }, [staffList, staffTermMap]);

  // ── Apply search + filter ─────────────────────────────────────────────────
  const visibleStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffList.filter(staff => {
      if (q && !staff.full_name.toLowerCase().includes(q) && !staff.email.toLowerCase().includes(q)) return false;
      const t = staffTermMap.get(String(staff.id)) || { behind: 0, onTrack: 0, ahead: 0 };
      if (activeFilter === 'behind')  return t.behind > 0;
      if (activeFilter === 'ontrack') return t.behind === 0 && t.onTrack > 0;
      if (activeFilter === 'ahead')   return t.ahead > 0;
      return true;
    });
  }, [staffList, staffTermMap, search, activeFilter]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <p className="text-gray-400 text-sm">Loading staff…</p>
      </div>
    );
  }

  const FILTERS = [
    { key: 'all',     label: `All (${staffList.length})`,                       bg: 'bg-gray-100',  tc: 'text-gray-700',  bd: 'border-gray-200'  },
    { key: 'behind',  label: `Has Behind (${filterCounts.hasBehind})`,           bg: 'bg-red-100',   tc: 'text-red-700',   bd: 'border-red-300'   },
    { key: 'ontrack', label: `Fully On Track (${filterCounts.allOnTrack})`,      bg: 'bg-green-100', tc: 'text-green-700', bd: 'border-green-300' },
    { key: 'ahead',   label: `Has Ahead (${filterCounts.hasAhead})`,             bg: 'bg-blue-100',  tc: 'text-blue-700',  bd: 'border-blue-300'  },
  ];

  return (
    <div>
      {/* Header */}
      <div className="mb-5 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-extrabold text-gray-900">Staff</h1>
          <p className="text-xs text-gray-400 mt-0.5">
            {staffList.length} staff members · Term {currentTerm} Week {currentWeek?.week || '?'}
          </p>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name or email…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8 pr-3 py-2 text-xs rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-300 w-56"
          />
        </div>
      </div>

      {/* Filter buttons */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {FILTERS.map(({ key, label, bg, tc, bd }) => (
          <button
            key={key}
            onClick={() => setActiveFilter(f => f === key ? 'all' : key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${bg} ${tc} ${bd} ${
              activeFilter === key ? 'shadow-sm ring-2 ring-offset-1 ring-current' : 'opacity-70 hover:opacity-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Staff table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50/60">
              <th className="text-left px-4 py-3 text-[9px] font-bold text-gray-400 uppercase tracking-wider w-12"></th>
              <th className="text-left px-2 py-3 text-[9px] font-bold text-gray-400 uppercase tracking-wider">Name</th>
              <th className="text-left px-2 py-3 text-[9px] font-bold text-gray-400 uppercase tracking-wider hidden sm:table-cell">Curricula</th>
              <th className="text-right px-3 py-3 text-[9px] font-bold text-gray-400 uppercase tracking-wider">Courses</th>
              <th className="text-right px-3 py-3 text-[9px] font-bold text-red-300 uppercase tracking-wider">Behind</th>
              <th className="text-right px-3 py-3 text-[9px] font-bold text-green-400 uppercase tracking-wider">On Track</th>
              <th className="text-right px-3 py-3 text-[9px] font-bold text-gray-400 uppercase tracking-wider hidden md:table-cell">Modules</th>
              <th className="text-right px-3 py-3 text-[9px] font-bold text-gray-400 uppercase tracking-wider hidden md:table-cell">Quizzes</th>
              <th className="w-8"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {visibleStaff.map(staff => {
              const stats       = staffStatsMap.get(String(staff.id)) || { modules: 0, quizzes: 0 };
              const term        = staffTermMap.get(String(staff.id)) || { behind: 0, onTrack: 0, ahead: 0 };
              const curricula   = [...new Set(staff.rows.map(r => r.curriculum).filter(Boolean))];
              const totalCourses = new Set(staff.rows.map(r => String(r.course_id))).size;
              return (
                <tr
                  key={staff.id}
                  className="hover:bg-gray-50 cursor-pointer transition-colors group"
                  onClick={() => navigate(`/staff-dashboard/${staff.id}`)}
                >
                  <td className="px-4 py-3.5">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold text-white shrink-0"
                      style={{ background: '#0A2240' }}>
                      {staff.full_name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()}
                    </div>
                  </td>
                  <td className="px-2 py-3.5 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 leading-tight">{staff.full_name}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">{staff.email}</p>
                  </td>
                  <td className="px-2 py-3.5 hidden sm:table-cell">
                    <div className="flex gap-1.5 flex-wrap">
                      {curricula.slice(0, 3).map(c => (
                        <span key={c} className="text-[10px] font-semibold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md">{c}</span>
                      ))}
                      {curricula.length > 3 && (
                        <span className="text-[10px] text-gray-400">+{curricula.length - 3}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right">
                    <span className="text-sm font-bold text-gray-800">{totalCourses}</span>
                  </td>
                  <td className="px-3 py-3.5 text-right">
                    {term.behind > 0
                      ? <span className="text-sm font-bold text-red-600">{term.behind}</span>
                      : <span className="text-sm text-gray-200">—</span>
                    }
                  </td>
                  <td className="px-3 py-3.5 text-right">
                    {term.onTrack > 0
                      ? <span className="text-sm font-bold text-green-700">{term.onTrack}</span>
                      : <span className="text-sm text-gray-200">—</span>
                    }
                  </td>
                  <td className="px-3 py-3.5 text-right hidden md:table-cell">
                    <span className="text-sm font-bold text-teal-700">{stats.modules}</span>
                  </td>
                  <td className="px-3 py-3.5 text-right hidden md:table-cell">
                    <span className="text-sm font-bold text-violet-700">{stats.quizzes}</span>
                  </td>
                  <td className="px-3 py-3.5">
                    <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visibleStaff.length === 0 && (
          <p className="text-center text-xs text-gray-400 py-12">
            {staffList.length === 0
              ? 'No staff data — run a sync from the Dashboard first.'
              : 'No staff match this filter.'}
          </p>
        )}
      </div>
    </div>
  );
}
