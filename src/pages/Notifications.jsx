import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, XCircle, FileText, Clock, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import SubAccountFilter from '@/components/notifications/SubAccountFilter';

const tabs = [
  { key: 'all',      label: 'All',        icon: Bell,     color: '#007A87' },
  { key: 'missing',  label: 'Missing',    icon: XCircle,  color: '#e53e3e' },
  { key: 'ungraded', label: 'Not Graded', icon: FileText, color: '#3182ce' },
  { key: 'late',     label: 'Late',       icon: Clock,    color: '#dd6b20' },
];

const itemConfig = {
  missing:  { label: 'Missing',    bg: '#fff5f5', badge: '#e53e3e' },
  ungraded: { label: 'Not Graded', bg: '#ebf8ff', badge: '#3182ce' },
  late:     { label: 'Late',       bg: '#fffaf0', badge: '#dd6b20' },
};

export default function Notifications() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [curriculum, setCurriculum] = useState('all');
  const [subAccountId, setSubAccountId] = useState('all');

  const { data: cacheData, isLoading, error, refetch } = useQuery({
    queryKey: ['submissions-cache'],
    queryFn: async () => {
      const missing = await api.entities.CanvasSubmissionsCache.filter({ status: 'missing' });
      const ungraded = await api.entities.CanvasSubmissionsCache.filter({ status: 'ungraded' });
      const late = await api.entities.CanvasSubmissionsCache.filter({ status: 'late' });
      return { missing, ungraded, late };
    },
    staleTime: 30000,
  });

  // Sub-accounts (for filter dropdowns)
  const { data: subAccounts = [] } = useQuery({
    queryKey: ['canvas-subaccounts'],
    queryFn: () => api.entities.CanvasSubAccount.list('', 1000),
    staleTime: 5 * 60 * 1000,
  });

  // Active courses (for course -> sub_account_id map)
  const { data: activeCourses = [] } = useQuery({
    queryKey: ['canvas-active-courses'],
    queryFn: () => api.entities.CanvasActiveCourses.list('', 1000),
    staleTime: 60 * 1000,
  });

  const data = cacheData ? {
    missing: cacheData.missing || [],
    ungraded: cacheData.ungraded || [],
    late: cacheData.late || [],
  } : { missing: [], ungraded: [], late: [] };

  const allItems = useMemo(() => {
    if (!data) return [];
    return [
      ...(data.missing  || []),
      ...(data.ungraded || []),
      ...(data.late     || []),
    ];
  }, [data]);

  const counts = {
    all:      allItems.length,
    missing:  (data?.missing  || []).length,
    ungraded: (data?.ungraded || []).length,
    late:     (data?.late     || []).length,
  };

  // Root account id: the parent_account_id that isn't itself a sub-account
  const rootAccountId = useMemo(() => {
    const ids = new Set(subAccounts.map(a => String(a.account_id)));
    for (const a of subAccounts) {
      const pid = String(a.parent_account_id);
      if (!ids.has(pid)) return pid;
    }
    return '1';
  }, [subAccounts]);

  // course_id -> sub_account_id
  const courseToAccount = useMemo(() => {
    const m = new Map();
    for (const c of activeCourses) {
      if (c.sub_account_id) m.set(String(c.course_id), String(c.sub_account_id));
    }
    return m;
  }, [activeCourses]);

  // account_id -> top-level curriculum label (walk up tree)
  const accountToCurriculum = useMemo(() => {
    const byId = new Map(subAccounts.map(a => [String(a.account_id), a]));
    const out = new Map();
    for (const a of subAccounts) {
      let current = a;
      while (current && String(current.parent_account_id) !== String(rootAccountId)) {
        const parent = byId.get(String(current.parent_account_id));
        if (!parent) break;
        current = parent;
      }
      if (current?.curriculum) out.set(String(a.account_id), current.curriculum);
    }
    return out;
  }, [subAccounts, rootAccountId]);

  // Descendant account ids under selected sub-account (inclusive)
  const selectedAccountDescendants = useMemo(() => {
    if (subAccountId === 'all') return null;
    const childrenByParent = new Map();
    for (const a of subAccounts) {
      const pid = String(a.parent_account_id);
      if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
      childrenByParent.get(pid).push(a);
    }
    const set = new Set([String(subAccountId)]);
    const walk = (id) => {
      for (const child of childrenByParent.get(String(id)) || []) {
        set.add(String(child.account_id));
        walk(child.account_id);
      }
    };
    walk(subAccountId);
    return set;
  }, [subAccountId, subAccounts]);

  const courseOptions = useMemo(() => {
    // Filter courses by currently selected curriculum / sub-account
    const filteredCourses = activeCourses.filter(c => {
      const acctId = String(c.sub_account_id || '');
      if (curriculum !== 'all' && accountToCurriculum.get(acctId) !== curriculum) return false;
      if (selectedAccountDescendants && !selectedAccountDescendants.has(acctId)) return false;
      return true;
    });
    return [...new Set(filteredCourses.map(c => c.course_name).filter(Boolean))].sort();
  }, [activeCourses, curriculum, selectedAccountDescendants, accountToCurriculum]);

  const filtered = useMemo(() => {
    return allItems.filter(a => {
      if (activeTab !== 'all' && a.status !== activeTab) return false;

      const acctId = courseToAccount.get(String(a.course_id)) || '';

      if (curriculum !== 'all' && accountToCurriculum.get(acctId) !== curriculum) return false;
      if (selectedAccountDescendants && !selectedAccountDescendants.has(acctId)) return false;
      if (courseFilter !== 'all' && a.course_name !== courseFilter) return false;

      const q = search.toLowerCase();
      if (q) {
        const matchSearch =
          a.assignment_title?.toLowerCase().includes(q) ||
          a.student_name?.toLowerCase().includes(q) ||
          a.course_name?.toLowerCase().includes(q);
        if (!matchSearch) return false;
      }
      return true;
    });
  }, [allItems, activeTab, curriculum, selectedAccountDescendants, accountToCurriculum, courseToAccount, courseFilter, search]);

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f4f6f9' }}>

      {/* Header */}
      <div style={{ backgroundColor: '#0A2240' }} className="px-6 py-6 mb-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-white font-bold text-2xl md:text-3xl tracking-tight">
              Assignment Notifications — SGEG
            </h1>
            <p className="text-blue-200 mt-1 text-base">
              Assignments requiring attention across all students
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 md:px-6">

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <div
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className="rounded-2xl p-5 flex items-center gap-4 shadow-md cursor-pointer transition-all hover:opacity-90"
                style={{
                  backgroundColor: activeTab === tab.key ? tab.color : '#0A2240',
                  outline: activeTab === tab.key ? `3px solid ${tab.color}` : 'none',
                }}
              >
                <div className="rounded-xl p-2" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}>
                  <Icon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-3xl font-bold text-white">{isLoading ? '—' : counts[tab.key]}</p>
                  <p className="text-blue-200 text-xs font-medium mt-0.5">{tab.label}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tab Pills */}
        <div className="flex gap-3 mb-5 flex-wrap">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className="px-6 py-2.5 rounded-full font-semibold text-sm transition-all border-2"
              style={activeTab === tab.key
                ? { backgroundColor: '#007A87', color: 'white', borderColor: '#007A87' }
                : { backgroundColor: 'white', color: '#0A2240', borderColor: '#0A2240' }
              }
            >
              {tab.label}
              <span className="ml-2 text-xs opacity-75">({isLoading ? '…' : counts[tab.key]})</span>
            </button>
          ))}
        </div>

        {/* Search + Filters */}
        <div className="flex flex-wrap gap-3 mb-6">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search student, course or assignment..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
            />
          </div>
          <SubAccountFilter
            subAccounts={subAccounts}
            rootAccountId={rootAccountId}
            curriculumValue={curriculum}
            onCurriculumChange={(v) => { setCurriculum(v); setCourseFilter('all'); }}
            subAccountValue={subAccountId}
            onSubAccountChange={(v) => { setSubAccountId(v); setCourseFilter('all'); }}
          />
          <select
            value={courseFilter}
            onChange={e => setCourseFilter(e.target.value)}
            className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-400 min-w-[160px]"
          >
            <option value="all">All Courses</option>
            {courseOptions.map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>

        {!isLoading && !error && (
          <p className="text-sm text-gray-500 mb-4">
            Showing <strong>{filtered.length}</strong> of <strong>{counts.all}</strong> records
          </p>
        )}

        {/* Content */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <Loader2 className="w-10 h-10 animate-spin" style={{ color: '#007A87' }} />
            <p className="text-gray-500 text-lg">Loading assignment alerts…</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <Bell className="w-14 h-14 opacity-20 text-gray-600" />
            <p className="text-xl font-semibold text-gray-700">Could not load data</p>
            <p className="text-gray-500 text-sm">{error.message}</p>
          </div>
        ) : counts.all === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <RefreshCw className="w-14 h-14 opacity-20 text-gray-600" />
            <p className="text-xl font-semibold text-gray-700">No data yet</p>
            <p className="text-gray-500 text-sm">Assignment data is synced automatically from Canvas.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <Bell className="w-14 h-14 opacity-20 text-gray-600" />
            <p className="text-xl font-semibold text-gray-700">No items match this filter</p>
          </div>
        ) : (
          <div className="space-y-3 mb-10">
            {filtered.map((a) => {
              const cfg = itemConfig[a.status] || itemConfig.missing;
              const Icon = tabs.find(t => t.key === a.status)?.icon || Bell;
              return (
                <div
                  key={a.id}
                  className="rounded-2xl border-l-4 p-4 flex items-start gap-4 bg-white shadow-sm hover:shadow-md transition-shadow"
                  style={{ borderLeftColor: cfg.badge }}
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: cfg.bg }}
                  >
                    <Icon className="w-5 h-5" style={{ color: cfg.badge }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-gray-900 truncate">{a.assignment_title}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          <span className="font-medium text-gray-800">{a.student_name}</span>
                          {' · '}
                          {a.quiz_id && a.canvas_url ? (
                            <a
                              href={a.canvas_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline font-medium"
                              style={{ color: '#007A87' }}
                              title="Open quiz attempt in Canvas"
                            >
                              {a.course_name}
                            </a>
                          ) : (
                            <button
                              onClick={() => navigate(`/students/${a.student_id}/course/${a.course_id}?name=${encodeURIComponent(a.course_name)}&student=${encodeURIComponent(a.student_name)}`)}
                              className="hover:underline font-medium"
                              style={{ color: '#007A87' }}
                            >
                              {a.course_name}
                            </button>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {a.is_late && a.status === 'ungraded' && (
                          <span className="text-xs font-semibold px-2 py-1 rounded-full text-white" style={{ backgroundColor: '#dd6b20' }}>
                            Late Submit
                          </span>
                        )}
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full text-white" style={{ backgroundColor: cfg.badge }}>
                          {cfg.label}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 mt-2 flex-wrap">
                      {a.due_date && (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Due: {format(new Date(a.due_date), 'MMM d, yyyy')}
                        </span>
                      )}
                      {a.submitted_at && (
                        <span className="text-xs text-gray-500">
                          Submitted: {format(new Date(a.submitted_at), 'MMM d, yyyy')}
                        </span>
                      )}
                      {a.points_possible != null && (
                        <span className="text-xs text-gray-500">
                          Points: {a.score != null ? `${a.score} / ` : ''}{a.points_possible}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-center text-gray-400 text-sm pb-8">
          Data sourced from Canvas LMS and synced automatically.
        </p>
      </div>
    </div>
  );
}