import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, BookOpen, FileText, Loader2, Save, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import EmptyState from '../components/shared/EmptyState';

const PHASES = ['Foundation Phase', 'Intermediate Phase', 'Senior Phase', 'FET'];

function getLevel(mark) {
  if (mark == null) return 0;
  if (mark >= 80) return 7;
  if (mark >= 70) return 6;
  if (mark >= 60) return 5;
  if (mark >= 50) return 4;
  if (mark >= 40) return 3;
  if (mark >= 30) return 2;
  return 1;
}

const LEVEL_LABEL = { 7:'Outstanding', 6:'Meritorious', 5:'Substantial', 4:'Adequate', 3:'Moderate', 2:'Basic', 1:'Not Achieved' };

export default function StudentDetail() {
  const { id: studentId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);

  const { data: student, isLoading } = useQuery({
    queryKey: ['student', studentId],
    queryFn: async () => {
      const list = await api.entities.Student.filter({ id: studentId });
      return list?.[0] || null;
    },
  });

  const { data: marks = [], isLoading: loadingMarks } = useQuery({
    queryKey: ['student-marks', student?.canvas_id],
    queryFn: () => api.entities.SubjectMark.filter({ student_id: student.canvas_id }),
    enabled: !!student?.canvas_id,
  });

  const { data: liveCoursesData, isLoading: loadingCourses } = useQuery({
    queryKey: ['student-live-courses', student?.canvas_id],
    queryFn: () => api.functions.invoke('getCanvasStudentCourses', { student_id: student.canvas_id }).then(r => r.data),
    enabled: !!student?.canvas_id,
  });
  const courses = liveCoursesData?.courses || [];

  const updateMutation = useMutation({
    mutationFn: (data) => api.entities.Student.update(student.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student', studentId] });
      queryClient.invalidateQueries({ queryKey: ['students-local'] });
      toast({ title: 'Saved', duration: 2000 });
      setEditing(false);
    },
    onError: (err) => toast({ title: 'Save failed', description: err.message, variant: 'destructive' }),
  });

  const beginEdit = () => {
    setForm({
      full_name: student.full_name || '',
      email: student.email || '',
      phone: student.phone || '',
      dob: student.dob ? String(student.dob).slice(0,10) : '',
      sis_id: student.sis_id || '',
      curriculum: student.curriculum || '',
      phase: student.phase || '',
      grade: student.grade || '',
      status: student.status || 'active',
      notes: student.notes || '',
    });
    setEditing(true);
  };

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const { byTerm, overallAvg, totalSubjects } = useMemo(() => {
    const byTerm = {};
    let sum = 0, count = 0;
    for (const m of marks) {
      const t = `T${m.term} ${m.year}`;
      if (!byTerm[t]) byTerm[t] = { term: m.term, year: m.year, marks: [] };
      byTerm[t].marks.push(m);
      if (m.score != null) { sum += Number(m.score); count++; }
    }
    return {
      byTerm: Object.values(byTerm).sort((a,b) => (a.year - b.year) || (a.term - b.term)),
      overallAvg: count ? Math.round(sum / count) : null,
      totalSubjects: marks.length,
    };
  }, [marks]);

  if (isLoading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin" /></div>;
  }
  if (!student) {
    return <EmptyState title="Student not found" />;
  }

  const studentName = student.full_name || 'Student';

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-6">
      <Button variant="ghost" onClick={() => navigate('/students')} className="mb-4 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Students
      </Button>

      {/* Header */}
      <div className="bg-card rounded-2xl border border-border p-6 mb-6">
        <div className="flex flex-col sm:flex-row items-start gap-5">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-2xl font-bold shrink-0">
            {studentName[0]?.toUpperCase() || '?'}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold">{studentName}</h1>
            <div className="flex flex-wrap gap-3 mt-2 text-sm text-muted-foreground">
              {student.email && <span className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> {student.email}</span>}
              {student.curriculum && <Badge variant="secondary">{student.curriculum}</Badge>}
              {student.phase && <Badge variant="secondary">{student.phase}</Badge>}
              {student.grade && <Badge variant="secondary">Grade {student.grade}</Badge>}
            </div>
          </div>
          <div className="flex gap-2">
            {!editing && (
              <>
                <Button variant="outline" onClick={beginEdit}>Edit</Button>
                <Button onClick={() => navigate(`/reports/new?student_id=${student.canvas_id || student.id}&student_name=${encodeURIComponent(studentName)}${student.curriculum ? `&curriculum=${encodeURIComponent(student.curriculum)}` : ''}${student.phase ? `&phase=${encodeURIComponent(student.phase)}` : ''}`)} className="gap-2">
                  <FileText className="w-4 h-4" /> Generate Report
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Edit panel */}
      {editing && form && (
        <div className="bg-card rounded-2xl border border-border p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Edit student information</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><Label>Full Name</Label><Input value={form.full_name} onChange={e => setF('full_name', e.target.value)} /></div>
            <div><Label>Email</Label><Input value={form.email} onChange={e => setF('email', e.target.value)} /></div>
            <div><Label>Phone</Label><Input value={form.phone} onChange={e => setF('phone', e.target.value)} /></div>
            <div><Label>Date of Birth</Label><Input type="date" value={form.dob} onChange={e => setF('dob', e.target.value)} /></div>
            <div><Label>SIS ID</Label><Input value={form.sis_id} onChange={e => setF('sis_id', e.target.value)} /></div>
            <div><Label>Curriculum</Label><Input value={form.curriculum} onChange={e => setF('curriculum', e.target.value)} /></div>
            <div>
              <Label>Phase</Label>
              <Select value={form.phase || undefined} onValueChange={v => setF('phase', v)}>
                <SelectTrigger><SelectValue placeholder="Select phase" /></SelectTrigger>
                <SelectContent>{PHASES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Grade</Label><Input value={form.grade} onChange={e => setF('grade', e.target.value)} placeholder="R, 1, 2 ... 12" /></div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setF('status', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="graduated">Graduated</SelectItem><SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2"><Label>Notes</Label><Textarea value={form.notes} onChange={e => setF('notes', e.target.value)} rows={2} /></div>
          </div>
          <div className="flex gap-2 justify-end mt-4">
            <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
            <Button onClick={() => updateMutation.mutate({ ...form, dob: form.dob || null })} disabled={updateMutation.isPending} className="gap-2">
              {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </Button>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-white rounded-2xl border border-gray-100 px-4 py-3 text-center">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Overall Average</p>
          <p className="text-2xl font-bold">{overallAvg != null ? `${overallAvg}%` : '—'}</p>
          {overallAvg != null && <p className="text-xs text-muted-foreground">Level {getLevel(overallAvg)} · {LEVEL_LABEL[getLevel(overallAvg)]}</p>}
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 px-4 py-3 text-center">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Mark Records</p>
          <p className="text-2xl font-bold">{totalSubjects}</p>
          <p className="text-xs text-muted-foreground">{Object.keys(byTerm).length} term{Object.keys(byTerm).length !== 1 ? 's' : ''}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 px-4 py-3 text-center">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Enrolled Courses</p>
          <p className="text-2xl font-bold">{loadingCourses ? '…' : courses.length}</p>
          <p className="text-xs text-muted-foreground">From Canvas</p>
        </div>
      </div>

      {/* Marks per term */}
      <h2 className="text-lg font-semibold mb-3">Marks</h2>
      {loadingMarks ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : marks.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-6 text-sm text-muted-foreground">
          No marks synced for this student yet. Run a marks sync from the Reports page (Sync All Marks for Term) to populate.
        </div>
      ) : (
        <div className="space-y-4 mb-8">
          {byTerm.map(group => {
            const avg = group.marks.filter(m => m.score != null).reduce((s,m,_,a) => s + Number(m.score)/a.length, 0);
            return (
              <div key={`${group.term}-${group.year}`} className="bg-card rounded-2xl border border-border overflow-hidden">
                <div className="px-4 py-2 bg-primary/10 flex items-center justify-between">
                  <span className="text-sm font-semibold">Term {group.term} · {group.year}</span>
                  <span className="text-xs text-muted-foreground">Avg {Math.round(avg)}% · Lvl {getLevel(avg)}</span>
                </div>
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                    <tr><th className="text-left px-4 py-2">Subject</th><th className="text-right px-4 py-2">Mark %</th><th className="text-right px-4 py-2">Level</th></tr>
                  </thead>
                  <tbody>
                    {group.marks.map((m, i) => (
                      <tr key={m.id || i} className="border-t border-border">
                        <td className="px-4 py-2">{m.subject_name || '—'}</td>
                        <td className="px-4 py-2 text-right font-mono">{m.score != null ? Math.round(Number(m.score)) : '—'}</td>
                        <td className="px-4 py-2 text-right font-bold">{m.score != null ? getLevel(Number(m.score)) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}

      {/* Enrolled courses (live from Canvas) */}
      <h2 className="text-lg font-semibold mb-3">Enrolled Courses</h2>
      {loadingCourses ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : courses.length === 0 ? (
        <EmptyState title="No courses" description="Not enrolled in any Canvas courses." icon={BookOpen} />
      ) : (
        <div className="bg-card rounded-2xl border border-border overflow-hidden mb-8">
          {courses.map((c, idx) => (
            <div key={c.course_id || idx} className={`flex items-center justify-between px-5 py-3 ${idx !== courses.length - 1 ? 'border-b border-border' : ''}`}>
              <div className="flex items-center gap-3 min-w-0">
                <BookOpen className="w-4 h-4 text-muted-foreground shrink-0" />
                <p className="font-medium text-sm truncate">{c.course_name || c.name || `Course ${c.course_id}`}</p>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                {c.score != null && <span>{Math.round(c.score)}%</span>}
                {c.enrollment_state && <Badge variant="secondary" className="text-xs">{c.enrollment_state}</Badge>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
