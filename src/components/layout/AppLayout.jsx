import React, { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { Menu, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSyncContext } from '@/lib/SyncContext';
import { callFunction } from '@/api/apiClient';

function timeAgo(iso) {
  if (!iso) return null;
  const diff = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { syncStep, lastSyncAt: localSyncAt, STEP_LABELS, isAnySyncing } = useSyncContext();
  const [serverSyncAt, setServerSyncAt] = useState(null);

  // Fetch server-backed last sync time on mount (reflects cron runs too)
  useEffect(() => {
    callFunction('lastSyncAt', null, 'GET')
      .then(data => { if (data?.at) setServerSyncAt(data.at); })
      .catch(() => {});
  }, [localSyncAt]); // re-fetch whenever a manual sync completes

  const lastSyncAt = serverSyncAt || localSyncAt;
  const stepPct = syncStep ? Math.round((syncStep / 5) * 100) : 0;

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f4f6f9' }}>
      <Sidebar isOpen={sidebarOpen} onToggle={() => setSidebarOpen(!sidebarOpen)} />
      <div className="lg:ml-64">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-gray-200">
          <div className="h-16 flex items-center px-6">
            <Button variant="ghost" size="icon" className="lg:hidden mr-3" onClick={() => setSidebarOpen(true)}>
              <Menu className="w-5 h-5" />
            </Button>
            <img src="/images/logo.png" alt="SGEG Logo" className="h-8 object-contain" />
            <div className="flex-1" />
            {lastSyncAt && !isAnySyncing && (
              <div className="flex items-center gap-1.5 text-[10px] text-gray-400">
                <RefreshCw className="w-3 h-3" />
                <span>Last synced {timeAgo(lastSyncAt)}</span>
              </div>
            )}
            {isAnySyncing && syncStep && (
              <div className="flex items-center gap-2 text-[10px] text-blue-600 font-medium">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>Step {syncStep}/5 — {STEP_LABELS[syncStep]}</span>
              </div>
            )}
          </div>
          {isAnySyncing && syncStep && (
            <div className="h-0.5 w-full bg-gray-100">
              <div
                className="h-0.5 bg-blue-500 transition-all duration-700"
                style={{ width: `${stepPct}%` }}
              />
            </div>
          )}
        </header>
        <main className="p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}