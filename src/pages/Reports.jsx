import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, FileText, Loader2, Search, RefreshCw, Users, Calendar, CheckCircle2, BookOpen } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import PageHeader from '../components/shared/PageHeader';
import BulkReportModal from '../components/reports/BulkReportModal';
import ReportGroupTable from '../components/reports/ReportGroupTable';

export default function Reports() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [filterTerm, setFilterTerm] = useState('all');
  const [filterYear, setFilterYear] = useState('all');
  const [filterCurriculum, setFilterCurriculum] = useState('all');
  const [filterPhase, setFilterPhase] = useState('all');
  const [search, setSearch] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [actionLoading, setActionLoading] = useState({});

  // Build student groups from local DB instead of (broken) Canvas cache
  const { data: localStudentsForGroups = [], isLoading: loadingStudents, error: studentsError } = useQuery({
    queryKey: ['students-local-grouped'],
    queryFn: () => api.entities.Student.list('full_name', 1000),
    staleTime: 30000,
  });
  const studentsData = useMemo(() => {
    const groups = {};
    for (const s of localStudentsForGroups) {
      const key = `${s.curriculum || 'Uncategorised'}|${s.phase || ''}`;
      if (!groups[key]) groups[key] = { curriculum: s.curriculum || 'Uncategorised', phase: s.phase || '', students: [] };
      groups[key].students.push({ id: s.canvas_id || s.id, full_name: s.full_name, name: s.full_name, sis_id: s.sis_id, dob: s.dob, curriculum: s.curriculum, phase: s.phase, email: s.email });
    }
    return { groups: Object.values(groups) };
  }, [localStudentsForGroups]);

  // Sync students from Canvas → local DB
  const syncStudentsMutation = useMutation({
    mutationFn: () => api.functions.invoke('syncCanvasStudents', {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['students-local-grouped'] });
      queryClient.invalidateQueries({ queryKey: ['students-local'] });
      toast({ title: 'Synced', description: `${res.data?.upserted || 0} students from Canvas.`, duration: 3000 });
    },
    onError: (err) => {
      toast({ title: 'Sync failed', description: err?.message || 'Could not refresh from Canvas.', variant: 'destructive', duration: 5000 });
    },
  });

  // Sync marks for a chosen term/year
  const syncMarksMutation = useMutation({
    mutationFn: ({ year, term }) => api.functions.invoke('syncMarksForTerm', { year, term }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['subject-marks'] });
      queryClient.invalidateQueries({ queryKey: ['student-reports'] });
      const d = res.data || {};
      toast({ title: 'Marks synced', description: `${d.synced || 0} mark records across ${d.courses || 0} courses.`, duration: 4000 });
    },
    onError: (err) => {
      toast({ title: 'Marks sync failed', description: err?.message || 'Try again.', variant: 'destructive', duration: 5000 });
    },
  });

  // Load all existing StudentReport records
  const { data: reports = [], isLoading: loadingReports } = useQuery({
    queryKey: ['student-reports'],
    queryFn: () => api.entities.StudentReport.list('-created_date', 500),
    staleTime: 15000,
  });

  // Local students from DB (for overview totals)
  const { data: localStudents = [] } = useQuery({
    queryKey: ['students-local'],
    queryFn: () => api.entities.Student.list('full_name', 1000),
    staleTime: 30000,
  });

  // Marks for the selected term/year (for coverage stat)
  const marksQueryEnabled = filterTerm !== 'all' && filterYear !== 'all';
  const { data: marksForPeriod = [] } = useQuery({
    queryKey: ['subject-marks', filterTerm, filterYear],
    queryFn: () => api.entities.SubjectMark.filter({ term: Number(filterTerm), year: Number(filterYear) }),
    enabled: marksQueryEnabled,
    staleTime: 15000,
  });

  const overview = useMemo(() => {
    const totalStudents = localStudents.length;
    const withDob = localStudents.filter(s => s.dob).length;
    const studentsWithMarks = marksQueryEnabled
      ? new Set(marksForPeriod.map(m => String(m.student_id))).size
      : null;
    const reportsForPeriod = marksQueryEnabled
      ? reports.filter(r => Number(r.term) === Number(filterTerm) && Number(r.year) === Number(filterYear)).length
      : reports.length;
    return { totalStudents, withDob, studentsWithMarks, reportsForPeriod };
  }, [localStudents, marksForPeriod, reports, marksQueryEnabled, filterTerm, filterYear]);

  const studentGroups = studentsData?.groups || [];
  const isLoading = loadingStudents || loadingReports;

  // Derive unique curricula/phases from the sub-account groups
  const { availableCurricula, availablePhases } = useMemo(() => {
    const currs = new Set();
    const phases = new Set();
    studentGroups.forEach(g => {
      if (g.curriculum) currs.add(g.curriculum);
      if (g.phase) phases.add(g.phase);
    });
    return { availableCurricula: [...currs].sort(), availablePhases: [...phases].sort() };
  }, [studentGroups]);

  // Build grouped rows: each group gets enriched with report data
  const groupedData = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const year = filterYear !== 'all' ? Number(filterYear) : null;
    const term = filterTerm !== 'all' ? Number(filterTerm) : null;
    const q = search.toLowerCase();

    // Filter groups by curriculum/phase
    let groups = studentGroups;
    if (filterCurriculum !== 'all') {
      groups = groups.filter(g => g.curriculum === filterCurriculum);
    }
    if (filterPhase !== 'all') {
      groups = groups.filter(g => g.phase === filterPhase);
    }

    return groups.map(group => {
      let rows = group.students.map(student => {
        const studentId = String(student.id);
        const studentReports = reports.filter(r => r.student_id === studentId);

        let report = null;
        let reportCount = studentReports.length;

        if (term || year) {
          const effectiveTerm = term || 1;
          const effectiveYear = year || currentYear;
          report = studentReports.find(r => r.term === effectiveTerm && r.year === effectiveYear) || null;
        } else {
          report = studentReports.sort((a, b) => (b.year - a.year) || (b.term - a.term))[0] || null;
        }

        return { student, studentId, report, reportCount };
      });

      // Apply search filter
      if (q) {
        rows = rows.filter(r =>
          r.student?.name?.toLowerCase().includes(q) ||
          r.student?.email?.toLowerCase().includes(q) ||
          (r.student?.sis_id || '').toLowerCase().includes(q)
        );
      }

      return { ...group, rows };
    }).filter(g => g.rows.length > 0);
  }, [studentGroups, reports, filterTerm, filterYear, filterCurriculum, filterPhase, search]);

  const totalFiltered = useMemo(() => groupedData.reduce((s, g) => s + g.rows.length, 0), [groupedData]);

  const setLoading = (id, key, val) => setActionLoading(prev => ({ ...prev, [`${id}_${key}`]: val }));
  const isAction = (id, key) => actionLoading[`${id}_${key}`];

  const handleUploadToCanvas = async (report) => {
    setLoading(report.id, 'upload', true);
    try {
      await api.functions.invoke('uploadReportToCanvas', { report_id: report.id });
      queryClient.invalidateQueries({ queryKey: ['student-reports'] });
    } finally {
      setLoading(report.id, 'upload', false);
    }
  };

  const handleDelete = async (report) => {
    if (!confirm(`Delete report for ${report.student_name}?`)) return;
    await api.entities.StudentReport.delete(report.id);
    queryClient.invalidateQueries({ queryKey: ['student-reports'] });
  };

  const handleCreate = (row) => {
    const params = new URLSearchParams({
      student_id: row.studentId,
      student_name: row.student?.name || row.student?.full_name || '',
      ...(row.student?.curriculum && { curriculum: row.student.curriculum }),
      ...(row.student?.phase && { phase: row.student.phase }),
      ...(filterTerm !== 'all' && { term: filterTerm }),
      ...(filterYear !== 'all' && { year: filterYear }),
    });
    navigate(`/reports/new?${params.toString()}`);
  };

  const years = [2024, 2025, 2026, 2027];

  return (
    <div>
      <PageHeader
        title="Report Cards"
        description={`${totalFiltered} student${totalFiltered !== 1 ? 's' : ''} in ${groupedData.length} group${groupedData.length !== 1 ? 's' : ''}${reports.length > 0 ? ` · ${reports.length} report${reports.length !== 1 ? 's' : ''} generated` : ''}`}
        actions={
          <div className="flex gap-2">
            <button
              onClick={() => syncStudentsMutation.mutate()}
              disabled={syncStudentsMutation.isPending}
              className="flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all border-2 bg-white disabled:opacity-50"
              style={{ color: '#0A2240', borderColor: '#0A2240' }}
            >
              {syncStudentsMutation.isPending
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Syncing…</>
                : <><RefreshCw className="w-4 h-4" /> Sync Students</>
              }
            </button>
            <button
              onClick={() => {
                if (filterTerm === 'all' || filterYear === 'all') {
                  toast({ title: 'Pick a term and year', description: 'Choose a specific term + year above before syncing marks.', variant: 'destructive' });
                  return;
                }
                if (!confirm(`Sync marks for Term ${filterTerm} ${filterYear} from Canvas? This walks every course and may take a few minutes.`)) return;
                syncMarksMutation.mutate({ term: Number(filterTerm), year: Number(filterYear) });
              }}
              disabled={syncMarksMutation.isPending}
              className="flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all border-2 bg-white disabled:opacity-50"
              style={{ color: '#0A2240', borderColor: '#0A2240' }}
            >
              {syncMarksMutation.isPending
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Syncing marks…</>
                : <><RefreshCw className="w-4 h-4" /> Sync Marks</>
              }
            </button>
            <button
              onClick={() => setShowBulkModal(true)}
              className="flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all border-2 bg-white"
              style={{ color: '#0A2240', borderColor: '#0A2240' }}
            >
              <FileText className="w-4 h-4" /> Bulk Generate
            </button>
            <button
              onClick={() => navigate('/reports/new')}
              className="flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all"
              style={{ backgroundColor: '#007A87', color: 'white' }}
            >
              <Plus className="w-4 h-4" /> New Report
            </button>
          </div>
        }
      />

      <div className="max-w-6xl mx-auto px-4 md:px-6">
      {/* Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <StatCard icon={Users}        label="Students"        value={overview.totalStudents} />
        <StatCard icon={Calendar}     label="With DOB"        value={overview.withDob}      sub={overview.totalStudents ? `${Math.round(100 * overview.withDob / overview.totalStudents)}%` : null} />
        <StatCard icon={BookOpen}     label={marksQueryEnabled ? `Marks (T${filterTerm} ${filterYear})` : 'Marks'}      value={overview.studentsWithMarks ?? '—'} sub={marksQueryEnabled ? null : 'Pick term + year'} />
        <StatCard icon={CheckCircle2} label={marksQueryEnabled ? `Reports (T${filterTerm} ${filterYear})` : 'Reports total'} value={overview.reportsForPeriod} />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, SIS ID or email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 w-64 rounded-xl"
          />
        </div>
        <Select value={filterTerm} onValueChange={setFilterTerm}>
          <SelectTrigger className="w-36 rounded-xl">
            <SelectValue placeholder="All Terms" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Terms</SelectItem>
            <SelectItem value="1">Term 1</SelectItem>
            <SelectItem value="2">Term 2</SelectItem>
            <SelectItem value="3">Term 3</SelectItem>
            <SelectItem value="4">Term 4</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterYear} onValueChange={setFilterYear}>
          <SelectTrigger className="w-32 rounded-xl">
            <SelectValue placeholder="All Years" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Years</SelectItem>
            {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
        {availableCurricula.length > 0 && (
          <Select value={filterCurriculum} onValueChange={setFilterCurriculum}>
            <SelectTrigger className="w-44 rounded-xl">
              <SelectValue placeholder="All Curricula" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Curricula</SelectItem>
              {availableCurricula.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {availablePhases.length > 0 && (
          <Select value={filterPhase} onValueChange={setFilterPhase}>
            <SelectTrigger className="w-44 rounded-xl">
              <SelectValue placeholder="All Phases" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Phases</SelectItem>
              {availablePhases.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : (studentsError || (!loadingStudents && studentGroups.length === 0)) ? (
        <div className="text-center py-16 text-muted-foreground">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm mb-1">
            {studentsError
              ? 'Could not load student data. Please try syncing again.'
              : 'No student groups found in cache.'}
          </p>
          <p className="text-xs mb-4">Click "Sync Students" above to refresh data from Canvas.</p>
          <button
            onClick={() => syncStudentsMutation.mutate()}
            disabled={syncStudentsMutation.isPending}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all disabled:opacity-50"
            style={{ backgroundColor: '#007A87', color: 'white' }}
          >
            {syncStudentsMutation.isPending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Syncing…</>
              : <><RefreshCw className="w-4 h-4" /> Sync Students Now</>
            }
          </button>
        </div>
      ) : groupedData.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No students match your current filters. Try changing the filters above.</p>
        </div>
      ) : (
        <ReportGroupTable
          groups={groupedData}
          onUpload={handleUploadToCanvas}
          onDelete={handleDelete}
          onCreate={handleCreate}
          actionLoading={actionLoading}
        />
      )}

      </div>
      <BulkReportModal open={showBulkModal} onClose={() => setShowBulkModal(false)} />
    </div>
  );
}

function StatCard({ icon: Icon, label, value, sub }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 px-4 py-3 flex items-center gap-3 shadow-sm">
      <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wide text-muted-foreground truncate">{label}</p>
        <p className="text-xl font-bold leading-tight">{value}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
    </div>
  );
}