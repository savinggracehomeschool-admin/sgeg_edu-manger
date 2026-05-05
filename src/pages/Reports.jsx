import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { FileText, Loader2, RefreshCw, Users, Calendar, CheckCircle2, BookOpen, Download, Trash2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import PageHeader from '../components/shared/PageHeader';
import BulkReportModal from '../components/reports/BulkReportModal';

const YEARS = [2024, 2025, 2026, 2027];

export default function Reports() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [filterTerm, setFilterTerm] = useState(String(new Date().getMonth() < 3 ? 1 : new Date().getMonth() < 6 ? 2 : new Date().getMonth() < 9 ? 3 : 4));
  const [filterYear, setFilterYear] = useState(String(new Date().getFullYear()));
  const [showBulkModal, setShowBulkModal] = useState(false);

  // Local students (for stat panel)
  const { data: localStudents = [] } = useQuery({
    queryKey: ['students-local'],
    queryFn: () => api.entities.Student.list('full_name', 1000),
    staleTime: 30_000,
  });

  // Marks for the selected term/year
  const { data: marksForPeriod = [] } = useQuery({
    queryKey: ['subject-marks', filterTerm, filterYear],
    queryFn: () => api.entities.SubjectMark.filter({ term: Number(filterTerm), year: Number(filterYear) }),
    staleTime: 15_000,
  });

  // Generated reports
  const { data: reports = [], isLoading: loadingReports } = useQuery({
    queryKey: ['student-reports'],
    queryFn: () => api.entities.StudentReport.list('-created_at', 200),
    staleTime: 15_000,
  });

  const overview = useMemo(() => {
    const totalStudents = localStudents.length;
    const withDob = localStudents.filter(s => s.dob).length;
    const studentsWithMarks = new Set(marksForPeriod.map(m => String(m.student_id))).size;
    const reportsForPeriod = reports.filter(r => Number(r.term) === Number(filterTerm) && Number(r.year) === Number(filterYear)).length;
    return { totalStudents, withDob, studentsWithMarks, reportsForPeriod };
  }, [localStudents, marksForPeriod, reports, filterTerm, filterYear]);

  const syncMarksMutation = useMutation({
    mutationFn: () => api.functions.invoke('syncMarksForTerm', { year: Number(filterYear), term: Number(filterTerm) }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['subject-marks'] });
      const d = res.data || {};
      toast({ title: 'Marks synced', description: `${d.synced || 0} mark records across ${d.courses || 0} courses.`, duration: 4000 });
    },
    onError: (err) => toast({ title: 'Marks sync failed', description: err.message, variant: 'destructive', duration: 5000 }),
  });

  const deleteReportMutation = useMutation({
    mutationFn: (id) => api.entities.StudentReport.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['student-reports'] }),
  });

  const downloadReport = async (report) => {
    try {
      const res = await api.functions.invoke('generateReportPDF', { report_id: report.id });
      const { pdf_b64, filename } = res.data || {};
      if (!pdf_b64) throw new Error('No PDF returned');
      const a = document.createElement('a');
      a.href = pdf_b64;
      a.download = filename || `report_${report.student_name || report.id}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (err) {
      toast({ title: 'Download failed', description: err.message, variant: 'destructive' });
    }
  };

  return (
    <div>
      <PageHeader
        title="Reports"
        description={`${reports.length} report${reports.length !== 1 ? 's' : ''} generated · ${overview.studentsWithMarks} student${overview.studentsWithMarks !== 1 ? 's' : ''} with marks for T${filterTerm} ${filterYear}`}
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                if (!confirm(`Sync all Canvas marks for Term ${filterTerm} ${filterYear}? Walks every course; can take a few minutes.`)) return;
                syncMarksMutation.mutate();
              }}
              disabled={syncMarksMutation.isPending}
              className="gap-2"
            >
              {syncMarksMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Sync Marks
            </Button>
            <Button onClick={() => setShowBulkModal(true)} className="gap-2" style={{ backgroundColor: '#007A87' }}>
              <FileText className="w-4 h-4" /> Bulk Generate
            </Button>
          </div>
        }
      />

      <div className="max-w-6xl mx-auto px-4 md:px-6">
        {/* Period selector */}
        <div className="flex gap-2 mb-4">
          <Select value={filterTerm} onValueChange={setFilterTerm}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Term 1</SelectItem><SelectItem value="2">Term 2</SelectItem>
              <SelectItem value="3">Term 3</SelectItem><SelectItem value="4">Term 4</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterYear} onValueChange={setFilterYear}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{YEARS.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        {/* Overview */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <StatCard icon={Users}        label="Students"                value={overview.totalStudents} />
          <StatCard icon={Calendar}     label="With DOB"                value={overview.withDob}      sub={overview.totalStudents ? `${Math.round(100 * overview.withDob / overview.totalStudents)}%` : null} />
          <StatCard icon={BookOpen}     label={`Marks for T${filterTerm} ${filterYear}`} value={overview.studentsWithMarks} sub="students with at least 1 mark" />
          <StatCard icon={CheckCircle2} label={`Reports for T${filterTerm} ${filterYear}`} value={overview.reportsForPeriod} />
        </div>

        {/* Recent reports */}
        <h2 className="text-lg font-semibold mb-3">Recent Reports</h2>
        {loadingReports ? (
          <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin" /></div>
        ) : reports.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
            <FileText className="w-10 h-10 mx-auto mb-3 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground mb-1">No reports generated yet.</p>
            <p className="text-xs text-muted-foreground">Open a student in <button onClick={() => navigate('/students')} className="underline">Students</button> and click <strong>Generate Report</strong>, or use <strong>Bulk Generate</strong> above.</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-2.5">Student</th>
                  <th className="text-left px-4 py-2.5">Period</th>
                  <th className="text-left px-4 py-2.5 hidden md:table-cell">Curriculum</th>
                  <th className="text-left px-4 py-2.5 hidden md:table-cell">Created</th>
                  <th className="text-right px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map(r => (
                  <tr key={r.id} className="border-t border-gray-100 hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-medium">{r.student_name || '—'}</td>
                    <td className="px-4 py-2.5">Term {r.term} · {r.year}</td>
                    <td className="px-4 py-2.5 hidden md:table-cell text-muted-foreground">{r.curriculum || '—'}{r.phase ? ` · ${r.phase}` : ''}</td>
                    <td className="px-4 py-2.5 hidden md:table-cell text-muted-foreground">{r.created_at ? new Date(r.created_at).toLocaleDateString('en-ZA') : ''}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Button variant="ghost" size="sm" className="gap-1.5 h-7" onClick={() => downloadReport(r)}>
                        <Download className="w-3.5 h-3.5" /> Download
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => { if (confirm(`Delete report for ${r.student_name}?`)) deleteReportMutation.mutate(r.id); }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
