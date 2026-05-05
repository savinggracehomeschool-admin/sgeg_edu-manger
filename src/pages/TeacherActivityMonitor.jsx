import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useQuery } from '@tanstack/react-query';
import { subDays, startOfDay, endOfDay, isToday, format, formatDistanceToNow } from 'date-fns';
import { Loader2, RefreshCw, FileText, BookOpen, Layers, FolderOpen } from 'lucide-react';
import ActivityCard from '../components/teacherActivity/ActivityCard';
import TeacherChips from '../components/teacherActivity/TeacherChips';
import DebugPanel from '../components/teacherActivity/DebugPanel';
import StaffBreakdown from '../components/teacherActivity/StaffBreakdown';

const DEFAULT_STAFF = [
  { canvasId: '929',  name: "Jacira" },
  { canvasId: '924',  name: "Sisipho" },
  { canvasId: '1019', name: "Kayleigh" },
  { canvasId: '957',  name: "Caitlin" },
  { canvasId: '1010', name: "Jaydon Bruce" },
  { canvasId: '211',  name: "Dee" },
  { canvasId: '961',  name: "Carlayne" },
];

const TABS = [
  { label: 'TODAY', days: 0 },
  { label: 'LAST 7 DAYS', days: 7 },
  { label: 'LAST 30 DAYS', days: 30 },
];

function getDateRange(days) {
  if (days === 0) {
    return { startTime: startOfDay(new Date()).toISOString(), endTime: endOfDay(new Date()).toISOString() };
  }
  return { startTime: startOfDay(subDays(new Date(), days)).toISOString(), endTime: endOfDay(new Date()).toISOString() };
}

function formatSyncTime(isoString) {
  if (!isoString) return null;
  const d = new Date(isoString);
  if (isToday(d)) return `Today at ${format(d, 'h:mm a')}`;
  return `${formatDistanceToNow(d, { addSuffix: true })}`;
}

export default function TeacherActivityMonitor() {
  const [activeTab, setActiveTab] = useState(0);
  const [filterTeacher, setFilterTeacher] = useState('all');
  const [viewMode, setViewMode] = useState('timeline');

  const { startTime, endTime } = getDateRange(TABS[activeTab].days);

  const { data: settingsData } = useQuery({
    queryKey: ['sync-settings'],
    queryFn: async () => {
      const res = await api.functions.invoke('getSettings', {});
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
  });

  const MONITORED_STAFF = useMemo(() => {
    const list = settingsData?.monitored_staff;
    return Array.isArray(list) && list.length > 0
      ? list.map(s => ({ canvasId: String(s.canvasId), name: s.name }))
      : DEFAULT_STAFF;
  }, [settingsData]);

  const MONITORED_ID_SET = useMemo(() => new Set(MONITORED_STAFF.map(s => s.canvasId)), [MONITORED_STAFF]);
  const STAFF_NAME_BY_ID = useMemo(() => Object.fromEntries(MONITORED_STAFF.map(s => [s.canvasId, s.name])), [MONITORED_STAFF]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['teacher-activity', activeTab],
    queryFn: async () => {
      const res = await api.functions.invoke('readTeacherActivity', { startTime, endTime });
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
  });

  // Filter to only monitored staff, normalising names from the canonical list
  const allActivities = useMemo(() => {
    return (data?.activities || [])
      .filter(a => a.canvasUserId && MONITORED_ID_SET.has(String(a.canvasUserId)))
      .map(a => ({ ...a, teacherName: STAFF_NAME_BY_ID[String(a.canvasUserId)] || a.teacherName }));
  }, [data]);

  // Only show chips for staff who actually have activity in this period
  const teacherOptions = useMemo(() => {
    const presentIds = new Set(allActivities.map(a => a.canvasUserId));
    return MONITORED_STAFF.filter(s => presentIds.has(s.canvasId)).map(s => s.name);
  }, [allActivities]);

  const activities = useMemo(() => {
    if (filterTeacher === 'all') return allActivities;
    return allActivities.filter(a => a.teacherName === filterTeacher);
  }, [allActivities, filterTeacher]);

  // Summary counts
  const counts = useMemo(() => {
    return {
      pages: activities.filter(a => a.type === 'page').length,
      files: activities.filter(a => a.type === 'file').length,
      modulesAndQuizzes: activities.filter(a => ['module', 'module_item', 'quiz', 'video', 'external_url', 'discussion'].includes(a.type)).length,
    };
  }, [activities]);

  const syncedAt = data?.synced_at;
  const hasData = !!syncedAt;

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f4f6f9' }}>

      {/* ── Header ─────────────────────────────────────────────────────────────── */}
      <div style={{ backgroundColor: '#0A2240' }} className="px-6 py-6 mb-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-white font-bold text-2xl md:text-3xl tracking-tight">
              Staff Activity Dashboard — SGEG
            </h1>
            <p className="text-blue-200 mt-1 text-base">
              See what your teaching staff worked on{activeTab === 0 ? ' today' : activeTab === 1 ? ' in the last 7 days' : ' in the last 30 days'}
            </p>
            {syncedAt && (
              <p className="text-blue-300 text-sm mt-1">
                Last updated: {formatSyncTime(syncedAt)}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 md:px-6">

        {/* ── Debug Panel ───────────────────────────────────────────────────────── */}
        <DebugPanel monitoredStaff={MONITORED_STAFF} />

        {/* ── Summary Cards ─────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {[
            { label: 'Pages & Content', count: counts.pages, icon: FileText, desc: 'pages edited or created' },
            { label: 'Files & Resources', count: counts.files, icon: FolderOpen, desc: 'files uploaded' },
            { label: 'Modules & Quizzes', count: counts.modulesAndQuizzes, icon: Layers, desc: 'modules, quizzes & items added' },
          ].map(card => (
            <div key={card.label} className="rounded-2xl p-6 flex items-center gap-5 shadow-md" style={{ backgroundColor: '#0A2240' }}>
              <div className="rounded-xl p-3" style={{ backgroundColor: '#007A87' }}>
                <card.icon className="w-7 h-7 text-white" />
              </div>
              <div>
                <p className="text-4xl font-bold text-white">{isLoading ? '—' : card.count}</p>
                <p className="text-blue-200 text-sm font-medium mt-0.5">{card.label}</p>
                <p className="text-blue-400 text-xs">{card.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ── Date Filter Pills ─────────────────────────────────────────────────── */}
        <div className="flex gap-3 mb-6 flex-wrap items-center justify-between">
          <div className="flex gap-3 flex-wrap">
            {TABS.map((tab, i) => (
              <button
                key={tab.label}
                onClick={() => setActiveTab(i)}
                className="px-6 py-2.5 rounded-full font-semibold text-sm transition-all border-2"
                style={activeTab === i
                  ? { backgroundColor: '#007A87', color: 'white', borderColor: '#007A87' }
                  : { backgroundColor: 'white', color: '#0A2240', borderColor: '#0A2240' }
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setViewMode('timeline')}
              className="px-4 py-2.5 rounded-full font-semibold text-sm transition-all border-2"
              style={viewMode === 'timeline'
                ? { backgroundColor: '#007A87', color: 'white', borderColor: '#007A87' }
                : { backgroundColor: 'white', color: '#0A2240', borderColor: '#0A2240' }
              }
            >
              Timeline
            </button>
            <button
              onClick={() => setViewMode('staff')}
              className="px-4 py-2.5 rounded-full font-semibold text-sm transition-all border-2"
              style={viewMode === 'staff'
                ? { backgroundColor: '#007A87', color: 'white', borderColor: '#007A87' }
                : { backgroundColor: 'white', color: '#0A2240', borderColor: '#0A2240' }
              }
            >
              By Staff
            </button>
          </div>
        </div>

        {/* ── Teacher Filter Chips (timeline view only) ──────────────────────────── */}
        {viewMode === 'timeline' && !isLoading && teacherOptions.length > 0 && (
          <TeacherChips
            teachers={teacherOptions}
            selected={filterTeacher}
            onSelect={setFilterTeacher}
          />
        )}

        {/* ── Loading ───────────────────────────────────────────────────────────── */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <Loader2 className="w-10 h-10 animate-spin" style={{ color: '#007A87' }} />
            <p className="text-gray-500 text-lg">Loading activity data…</p>
          </div>
        )}

        {/* ── No data synced yet ────────────────────────────────────────────────── */}
        {!isLoading && !isError && !hasData && (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <RefreshCw className="w-14 h-14 opacity-20" style={{ color: '#0A2240' }} />
            <p className="text-xl font-semibold text-gray-700">No activity recorded yet</p>
            <p className="text-gray-500 text-base max-w-md">
              Activity data is synced automatically from Canvas.
            </p>
          </div>
        )}

        {/* ── Empty for period ──────────────────────────────────────────────────── */}
        {!isLoading && !isError && hasData && activities.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <BookOpen className="w-14 h-14 opacity-20" style={{ color: '#0A2240' }} />
            <p className="text-xl font-semibold text-gray-700">No activity recorded for this period</p>
            <p className="text-gray-500 text-base max-w-md">
              Activity data is synced automatically from Canvas.
            </p>
          </div>
        )}

        {/* ── Activity Timeline (timeline view) ─────────────────────────────────── */}
        {viewMode === 'timeline' && !isLoading && !isError && activities.length > 0 && (
          <div className="space-y-4 mb-10">
            {activities.map(activity => (
              <ActivityCard key={activity.id} activity={activity} />
            ))}
          </div>
        )}

        {/* ── Staff Breakdown (staff view) ───────────────────────────────────── */}
        {viewMode === 'staff' && !isLoading && !isError && (
          <div className="mb-10">
            <StaffBreakdown activities={allActivities} monitoredStaff={MONITORED_STAFF} />
          </div>
        )}

        {/* ── Footer note ───────────────────────────────────────────────────────── */}
        <p className="text-center text-gray-400 text-sm pb-8">
          Activity data is sourced from Canvas LMS and synced automatically.
        </p>
      </div>
    </div>
  );
}