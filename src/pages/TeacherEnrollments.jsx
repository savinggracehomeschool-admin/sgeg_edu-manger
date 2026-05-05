import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Users, ChevronDown, AlertTriangle, Loader2, BookOpen } from 'lucide-react';
import SubAccountFilter from '@/components/notifications/SubAccountFilter';

const roleBadge = {
  teacher:  { label: 'Teacher',  color: '#007A87' },
  ta:       { label: 'TA',       color: '#3182ce' },
  designer: { label: 'Designer', color: '#805ad5' },
};

export default function TeacherEnrollments() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [curriculum, setCurriculum] = useState('all');
  const [subAccountId, setSubAccountId] = useState('all');
  const [expanded, setExpanded] = useState(new Set());
  const [showUnassignedOnly, setShowUnassignedOnly] = useState(false);

  const { data: enrollments = [], isLoading } = useQuery({
    queryKey: ['teacher-enrollments'],
    queryFn: () => api.entities.CanvasCourseTeacher.list('', 20000),
    staleTime: 60 * 1000,
  });

  const { data: activeCourses = [] } = useQuery({
    queryKey: ['canvas-active-courses'],
    queryFn: () => api.entities.CanvasActiveCourses.list('', 5000),
    staleTime: 60 * 1000,
  });

  const { data: subAccounts = [] } = useQuery({
    queryKey: ['canvas-subaccounts'],
    queryFn: () => api.entities.CanvasSubAccount.list('', 1000),
    staleTime: 5 * 60 * 1000,
  });

  // Hierarchy helpers (same logic as Notifications)
  const rootAccountId = useMemo(() => {
    const ids = new Set(subAccounts.map(a => String(a.account_id)));
    for (const a of subAccounts) {
      const pid = String(a.parent_account_id);
      if (!ids.has(pid)) return pid;
    }
    return '1';
  }, [subAccounts]);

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

  const selectedDescendants = useMemo(() => {
    if (subAccountId === 'all') return null;
    const byParent = new Map();
    for (const a of subAccounts) {
      const pid = String(a.parent_account_id);
      if (!byParent.has(pid)) byParent.set(pid, []);
      byParent.get(pid).push(a);
    }
    const set = new Set([String(subAccountId)]);
    const walk = (id) => {
      for (const c of byParent.get(String(id)) || []) {
        set.add(String(c.account_id));
        walk(c.account_id);
      }
    };
    walk(subAccountId);
    return set;
  }, [subAccountId, subAccounts]);

  // Filter enrollments by curriculum / sub-account / search
  const filterRow = (r) => {
    const acctId = String(r.sub_account_id || '');
    if (curriculum !== 'all' && accountToCurriculum.get(acctId) !== curriculum) return false;
    if (selectedDescendants && !selectedDescendants.has(acctId)) return false;
    return true;
  };

  const filteredEnrollments = useMemo(
    () => enrollments.filter(filterRow),
    [enrollments, curriculum, selectedDescendants, accountToCurriculum]
  );

  // Group by teacher (user_id)
  const teachersMap = useMemo(() => {
    const m = new Map();
    for (const e of filteredEnrollments) {
      if (!m.has(e.user_id)) {
        m.set(e.user_id, { user_id: e.user_id, user_name: e.user_name, user_email: e.user_email, courses: [] });
      }
      m.get(e.user_id).courses.push(e);
    }
    return m;
  }, [filteredEnrollments]);

  const teachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = Array.from(teachersMap.values());
    if (q) {
      list = list.filter(t =>
        (t.user_name || '').toLowerCase().includes(q) ||
        (t.user_email || '').toLowerCase().includes(q) ||
        t.courses.some(c => (c.course_name || '').toLowerCase().includes(q))
      );
    }
    list.sort((a, b) => (a.user_name || '').localeCompare(b.user_name || ''));
    return list;
  }, [teachersMap, search]);

  // Unassigned courses = active courses whose id doesn't appear in any enrollment (within current filters)
  const filteredActiveCourses = useMemo(() => {
    return activeCourses.filter(c => {
      const acctId = String(c.sub_account_id || '');
      if (curriculum !== 'all' && accountToCurriculum.get(acctId) !== curriculum) return false;
      if (selectedDescendants && !selectedDescendants.has(acctId)) return false;
      return true;
    });
  }, [activeCourses, curriculum, selectedDescendants, accountToCurriculum]);

  const unassignedCourses = useMemo(() => {
    const assigned = new Set(filteredEnrollments.map(e => String(e.course_id)));
    return filteredActiveCourses.filter(c => !assigned.has(String(c.course_id)));
  }, [filteredActiveCourses, filteredEnrollments]);

  const toggle = (userId) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(userId) ? next.delete(userId) : next.add(userId);
      return next;
    });
  };

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f4f6f9' }}>
      <div style={{ backgroundColor: '#0A2240' }} className="px-6 py-6 mb-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-white font-bold text-2xl md:text-3xl tracking-tight">Teacher Enrollments</h1>
            <p className="text-blue-200 mt-1 text-base">Who is enrolled as Teacher, TA, or Designer on which courses</p>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 md:px-6">
        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
          <StatTile label="Teachers" value={teachers.length} color="#007A87" icon={Users} />
          <StatTile label="Enrollments" value={filteredEnrollments.length} color="#3182ce" icon={BookOpen} />
          <StatTile
            label="Unassigned Courses"
            value={unassignedCourses.length}
            color="#e53e3e"
            icon={AlertTriangle}
            active={showUnassignedOnly}
            onClick={() => setShowUnassignedOnly(v => !v)}
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 mb-6">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search teacher, email, or course..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
            />
          </div>
          <SubAccountFilter
            subAccounts={subAccounts}
            rootAccountId={rootAccountId}
            curriculumValue={curriculum}
            onCurriculumChange={setCurriculum}
            subAccountValue={subAccountId}
            onSubAccountChange={setSubAccountId}
          />
        </div>

        {/* Unassigned panel */}
        {showUnassignedOnly ? (
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-red-100 mb-8">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="w-5 h-5 text-red-500" />
              <h2 className="font-semibold text-gray-900">Courses with no teacher assigned ({unassignedCourses.length})</h2>
            </div>
            {unassignedCourses.length === 0 ? (
              <p className="text-sm text-gray-500">Every course in this view has at least one teacher, TA, or designer assigned.</p>
            ) : (
              <div className="space-y-2">
                {unassignedCourses.map(c => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-xl bg-red-50 border border-red-100">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 truncate">{c.course_name}</p>
                      <p className="text-xs text-gray-500">ID: {c.course_id}{c.curriculum ? ` · ${c.curriculum}` : ''}{c.phase ? ` · ${c.phase}` : ''}</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full text-white shrink-0" style={{ backgroundColor: '#e53e3e' }}>
                      No teacher
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-24 gap-4">
                <Loader2 className="w-10 h-10 animate-spin" style={{ color: '#007A87' }} />
                <p className="text-gray-500 text-lg">Loading teacher enrollments…</p>
              </div>
            ) : enrollments.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                <Users className="w-14 h-14 opacity-20 text-gray-600" />
                <p className="text-xl font-semibold text-gray-700">No data yet</p>
                <p className="text-gray-500 text-sm">Data is synced automatically from Canvas on the backend.</p>
              </div>
            ) : teachers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                <Users className="w-14 h-14 opacity-20 text-gray-600" />
                <p className="text-xl font-semibold text-gray-700">No teachers match this filter</p>
              </div>
            ) : (
              <div className="space-y-3 mb-10">
                {teachers.map(t => {
                  const isOpen = expanded.has(t.user_id);
                  const roleCounts = t.courses.reduce((acc, c) => { acc[c.role] = (acc[c.role] || 0) + 1; return acc; }, {});
                  return (
                    <div key={t.user_id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                      <button
                        onClick={() => toggle(t.user_id)}
                        className="w-full flex items-center gap-4 p-4 hover:bg-gray-50 transition-colors text-left"
                      >
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shrink-0"
                          style={{ backgroundColor: '#007A87' }}
                        >
                          {(t.user_name || '?')[0].toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 truncate">{t.user_name || '(unnamed)'}</p>
                          <p className="text-xs text-gray-500 truncate">{t.user_email || '—'}</p>
                        </div>
                        <div className="hidden sm:flex items-center gap-2 shrink-0">
                          {Object.entries(roleCounts).map(([role, count]) => (
                            <span
                              key={role}
                              className="text-xs font-semibold px-2.5 py-1 rounded-full text-white"
                              style={{ backgroundColor: roleBadge[role].color }}
                            >
                              {roleBadge[role].label} · {count}
                            </span>
                          ))}
                        </div>
                        <span className="text-sm font-semibold text-gray-700 shrink-0 mr-2">{t.courses.length}</span>
                        <ChevronDown
                          className={`w-5 h-5 text-gray-400 transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {isOpen && (
                        <div className="border-t border-gray-100 bg-gray-50 px-4 py-3 space-y-2">
                          {t.courses
                            .slice()
                            .sort((a, b) => (a.course_name || '').localeCompare(b.course_name || ''))
                            .map(c => (
                              <div key={c.id} className="flex items-center justify-between p-3 rounded-xl bg-white border border-gray-100">
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-gray-900 truncate">{c.course_name}</p>
                                  <p className="text-xs text-gray-500 truncate">
                                    {c.curriculum || '—'}{c.phase ? ` · ${c.phase}` : ''} · Course ID {c.course_id}
                                  </p>
                                </div>
                                <span
                                  className="text-xs font-semibold px-2.5 py-1 rounded-full text-white shrink-0"
                                  style={{ backgroundColor: roleBadge[c.role].color }}
                                >
                                  {roleBadge[c.role].label}
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function StatTile({ label, value, color, icon: Icon, active, onClick }) {
  const clickable = typeof onClick === 'function';
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl p-5 flex items-center gap-4 shadow-md ${clickable ? 'cursor-pointer transition-all hover:opacity-90' : ''}`}
      style={{
        backgroundColor: active ? color : '#0A2240',
        outline: active ? `3px solid ${color}` : 'none',
      }}
    >
      <div className="rounded-xl p-2" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}>
        <Icon className="w-5 h-5 text-white" />
      </div>
      <div>
        <p className="text-3xl font-bold text-white">{value}</p>
        <p className="text-blue-200 text-xs font-medium mt-0.5">{label}</p>
      </div>
    </div>
  );
}