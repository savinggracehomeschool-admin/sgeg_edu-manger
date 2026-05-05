import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, AlertTriangle } from 'lucide-react';

import PageHeader from '@/components/shared/PageHeader';
import BulkFilters from '@/components/bulkManager/BulkFilters';
import BulkCourseTable from '@/components/bulkManager/BulkCourseTable';
import BulkActionBar from '@/components/bulkManager/BulkActionBar';

export default function BulkManager() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [curriculumFilter, setCurriculumFilter] = useState('all');
  const [phaseFilter, setPhaseFilter] = useState('all');
  const [teacherFilter, setTeacherFilter] = useState('all');
  const [subAccountFilter, setSubAccountFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Fetch data
  const { data: courses = [], isLoading: loadingCourses } = useQuery({
    queryKey: ['active-courses-bulk'],
    queryFn: () => api.entities.CanvasActiveCourses.list('', 5000),
  });

  const { data: enrollments = [], isLoading: loadingEnrollments } = useQuery({
    queryKey: ['teacher-enrollments'],
    queryFn: () => api.entities.CanvasCourseTeacher.list('', 20000),
  });

  const { data: subAccounts = [] } = useQuery({
    queryKey: ['canvas-subaccounts'],
    queryFn: () => api.entities.CanvasSubAccount.list('', 5000),
  });

  // Unique teachers list
  const teachers = useMemo(() => {
    const map = new Map();
    enrollments.forEach(e => {
      if (!map.has(e.user_id)) {
        map.set(e.user_id, { user_id: e.user_id, user_name: e.user_name, user_email: e.user_email });
      }
    });
    return [...map.values()].sort((a, b) => (a.user_name || '').localeCompare(b.user_name || ''));
  }, [enrollments]);

  // Build sub-account lookup maps
  const saMap = useMemo(() => {
    const m = new Map();
    subAccounts.forEach(sa => m.set(sa.account_id, sa));
    return m;
  }, [subAccounts]);

  // Derive curriculum and phase lists from sub-accounts
  const curriculums = useMemo(() => {
    const set = new Set();
    subAccounts.forEach(sa => { if (sa.curriculum) set.add(sa.curriculum); });
    return [...set].sort();
  }, [subAccounts]);

  const phases = useMemo(() => {
    const set = new Set();
    subAccounts.forEach(sa => {
      if (sa.phase && (curriculumFilter === 'all' || sa.curriculum === curriculumFilter)) {
        set.add(sa.phase);
      }
    });
    return [...set].sort();
  }, [subAccounts, curriculumFilter]);

  // Set of sub-account IDs matching curriculum+phase filters
  const matchingSaIds = useMemo(() => {
    if (curriculumFilter === 'all' && phaseFilter === 'all') return null; // no filtering
    const ids = new Set();
    subAccounts.forEach(sa => {
      const currMatch = curriculumFilter === 'all' || sa.curriculum === curriculumFilter;
      const phaseMatch = phaseFilter === 'all' || sa.phase === phaseFilter;
      if (currMatch && phaseMatch) ids.add(sa.account_id);
    });
    return ids;
  }, [subAccounts, curriculumFilter, phaseFilter]);

  // Enrollments grouped by course
  const enrollmentsByCourse = useMemo(() => {
    const map = new Map();
    enrollments.forEach(e => {
      if (!map.has(e.course_id)) map.set(e.course_id, []);
      map.get(e.course_id).push(e);
    });
    return map;
  }, [enrollments]);

  // Merged rows: course + teachers + subaccount name
  const rows = useMemo(() => {
    return courses.map(c => ({
      course_id: String(c.course_id),
      course_name: c.course_name || `Course ${c.course_id}`,
      sub_account_id: c.sub_account_id || '',
      sub_account_name: saMap.get(c.sub_account_id)?.name || '',
      teachers: enrollmentsByCourse.get(String(c.course_id)) || [],
    }));
  }, [courses, enrollmentsByCourse, saMap]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    let result = rows;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(r => r.course_name.toLowerCase().includes(q));
    }
    if (matchingSaIds) {
      result = result.filter(r => matchingSaIds.has(r.sub_account_id));
    }
    if (teacherFilter !== 'all') {
      result = result.filter(r => r.teachers.some(t => t.user_id === teacherFilter));
    }
    if (subAccountFilter !== 'all') {
      result = result.filter(r => r.sub_account_id === subAccountFilter);
    }
    return result;
  }, [rows, search, matchingSaIds, teacherFilter, subAccountFilter]);

  // Selection handlers
  const toggleId = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (filteredRows.every(r => selectedIds.has(r.course_id))) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredRows.map(r => r.course_id)));
    }
  };

  // Bulk action mutation
  const bulkMutation = useMutation({
    mutationFn: async (params) => {
      const res = await api.functions.invoke('bulkManageCourses', {
        course_ids: [...selectedIds],
        ...params,
      });
      return res.data;
    },
    onSuccess: (data) => {
      toast({
        title: `${data.action} complete`,
        description: `${data.succeeded} succeeded, ${data.failed} failed out of ${data.total} courses.`,
        duration: 5000,
      });
      setSelectedIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['teacher-enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['active-courses-bulk'] });
    },
    onError: (err) => {
      toast({ title: 'Bulk action failed', description: err?.message || 'Unknown error', variant: 'destructive' });
    },
  });

  const isLoading = loadingCourses || loadingEnrollments;

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Bulk Manager"
        description="Select courses and manage teachers or move sub-accounts in bulk"
      />

      <div className="max-w-6xl mx-auto space-y-4">

        {/* Filters */}
        <BulkFilters
          search={search}
          onSearchChange={setSearch}
          curriculumFilter={curriculumFilter}
          onCurriculumChange={(v) => { setCurriculumFilter(v); setPhaseFilter('all'); }}
          curriculums={curriculums}
          phaseFilter={phaseFilter}
          onPhaseChange={setPhaseFilter}
          phases={phases}
          teacherFilter={teacherFilter}
          onTeacherChange={setTeacherFilter}
          subAccountFilter={subAccountFilter}
          onSubAccountChange={setSubAccountFilter}
          teachers={teachers}
          subAccounts={subAccounts}
        />

        {/* Action bar */}
        <BulkActionBar
          selectedCount={selectedIds.size}
          teachers={teachers}
          subAccounts={subAccounts}
          onExecute={bulkMutation.mutate}
          isExecuting={bulkMutation.isPending}
        />

        {/* Table */}
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <BulkCourseTable
            rows={filteredRows}
            selectedIds={selectedIds}
            onToggle={toggleId}
            onToggleAll={toggleAll}
          />
        )}

        <p className="text-xs text-muted-foreground text-right">{filteredRows.length} courses shown · {selectedIds.size} selected</p>
      </div>
    </div>
  );
}