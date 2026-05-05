import React, { createContext, useContext, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { useToast } from '@/components/ui/use-toast';

const SyncContext = createContext();

const LS_LAST_SYNC = 'edu_last_sync_at';

const STEP_LABELS = {
  1: 'Discovering sub-accounts…',
  2: 'Loading course names…',
  3: 'Syncing staff courses…',
  4: 'Syncing teacher enrollments…',
  5: 'Syncing student submissions…',
};

/**
 * Global sync provider — every sync button across the app shares this state.
 * Tracks multiple sync types so any page can see if *any* sync is running.
 */
export function SyncProvider({ children }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [syncStep, setSyncStep] = useState(null); // null = idle, 1-5 = in progress
  const [lastSyncAt, setLastSyncAt] = useState(() => localStorage.getItem(LS_LAST_SYNC) || null);

  // ── Submissions sync (Dashboard, Notifications) ──────────────────────────
  const submissionsSyncMutation = useMutation({
    mutationFn: async (options = {}) => {
      const payload = options.priority_course_id
        ? { priority_course_id: options.priority_course_id }
        : {};
      return await api.functions.invoke('syncSubmissionsWorker', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['submissions-cache'] });
      queryClient.invalidateQueries({ queryKey: ['canvas-cache-all'] });
      toast({ title: 'Synced', description: 'Assignment alerts synced from Canvas.', duration: 3000 });
    },
    onError: (err) => {
      toast({ title: 'Sync failed', description: err?.message || 'Unknown error', variant: 'destructive', duration: 5000 });
    },
  });

  // ── Staff courses sync (Staff Dashboard) ─────────────────────────────────
  const staffSyncMutation = useMutation({
    mutationFn: async (options = {}) => {
      const res = await api.functions.invoke('syncStaffCoursesWorker', options);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff-course-sync'] });
      queryClient.invalidateQueries({ queryKey: ['staff-course-sync-progress'] });
      toast({ title: 'Synced', description: 'Staff batch processed.', duration: 3000 });
    },
    onError: (err) => {
      toast({ title: 'Staff sync failed', description: err?.message || 'Unknown error', variant: 'destructive', duration: 5000 });
    },
  });

  // ── Teacher enrollments sync ─────────────────────────────────────────────
  const teacherEnrollmentsSyncMutation = useMutation({
    mutationFn: async () => {
      return await api.functions.invoke('syncTeacherEnrollments', {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher-enrollments'] });
      toast({ title: 'Synced', description: 'Teacher enrollments refreshed from Canvas.', duration: 3000 });
    },
    onError: (err) => {
      toast({ title: 'Sync failed', description: err?.message || 'Unknown error', variant: 'destructive', duration: 5000 });
    },
  });

  // ── Teacher activity sync ────────────────────────────────────────────────
  const teacherActivitySyncMutation = useMutation({
    mutationFn: async () => {
      return await api.functions.invoke('syncTeacherActivity', {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher-activity'] });
      toast({ title: 'Data refreshed', description: 'Latest activity loaded from Canvas.', duration: 3000 });
    },
    onError: () => {
      toast({ title: 'Refresh failed', description: 'Could not connect to Canvas. Please try again.', variant: 'destructive' });
    },
  });

  // ── Sub-account discovery sync ───────────────────────────────────────────
  const subAccountSyncMutation = useMutation({
    mutationFn: async () => {
      return await api.functions.invoke('discoverSubAccounts', {});
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['canvas-subaccounts'] });
      toast({
        title: 'Sub-accounts discovered',
        description: `Found ${res.data?.total_sub_accounts ?? 0} sub-accounts (${res.data?.created ?? 0} new, ${res.data?.updated ?? 0} updated).`,
      });
    },
    onError: (err) => {
      toast({ title: 'Discovery failed', description: err?.message || 'Unknown error', variant: 'destructive' });
    },
  });

  // ── Full pipeline sync (all 5 steps in order) ────────────────────────────
  const fullSyncMutation = useMutation({
    mutationFn: async () => {
      setSyncStep(1);
      await api.functions.invoke('discoverSubAccounts', {});

      setSyncStep(2);
      await api.functions.invoke('discoverActiveCourses', {});

      setSyncStep(3);
      await api.functions.invoke('syncStaffCoursesWorker', {});

      setSyncStep(4);
      await api.functions.invoke('syncTeacherEnrollments', {});

      setSyncStep(5);
      await api.functions.invoke('syncSubmissionsWorker', {});
    },
    onSuccess: () => {
      const now = new Date().toISOString();
      setLastSyncAt(now);
      localStorage.setItem(LS_LAST_SYNC, now);
      setSyncStep(null);
      queryClient.invalidateQueries({ queryKey: ['staff-course-sync'] });
      queryClient.invalidateQueries({ queryKey: ['canvas-subaccounts'] });
      queryClient.invalidateQueries({ queryKey: ['canvas-active-courses'] });
      queryClient.invalidateQueries({ queryKey: ['teacher-enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['submissions-cache'] });
      queryClient.invalidateQueries({ queryKey: ['canvas-cache-all'] });
      queryClient.invalidateQueries({ queryKey: ['term-analytics'] });
      toast({ title: 'Sync complete', description: 'All Canvas data is up to date.', duration: 5000 });
    },
    onError: (err) => {
      setSyncStep(null);
      toast({ title: 'Sync failed', description: err?.message || 'Unknown error', variant: 'destructive', duration: 6000 });
    },
  });

  // ── Computed: is *anything* syncing? ─────────────────────────────────────
  const isAnySyncing =
    submissionsSyncMutation.isPending ||
    staffSyncMutation.isPending ||
    teacherEnrollmentsSyncMutation.isPending ||
    teacherActivitySyncMutation.isPending ||
    subAccountSyncMutation.isPending ||
    fullSyncMutation.isPending;

  const value = {
    submissionsSyncMutation,
    staffSyncMutation,
    teacherEnrollmentsSyncMutation,
    teacherActivitySyncMutation,
    subAccountSyncMutation,
    fullSyncMutation,
    isAnySyncing,
    syncStep,
    lastSyncAt,
    STEP_LABELS,
  };

  return (
    <SyncContext.Provider value={value}>
      {children}
    </SyncContext.Provider>
  );
}

export function useGlobalSync() {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useGlobalSync must be used within SyncProvider');
  }
  // Backwards-compatible: return submissionsSyncMutation for pages that use the old API
  return context.submissionsSyncMutation;
}

export function useSyncContext() {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSyncContext must be used within SyncProvider');
  }
  return context;
}