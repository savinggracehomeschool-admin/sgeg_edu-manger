import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, BookOpen, FileText, Loader2, Save, Plus, Check, X, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import EmptyState from '../components/shared/EmptyState';

const PHASES = ['Foundation Phase', 'Intermediate Phase', 'Senior Phase', 'FET'];
const TERMS  = [1, 2, 3, 4];
const YEARS  = [2024, 2025, 2026, 2027];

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
  const [showAddMark, setShowAddMark] = useState(false);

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

  const updateStudentMut = useMutation({
    mutationFn: (data) => api.entities.Student.update(student.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student', studentId] });
      queryClient.invalidateQueries({ queryKey: ['students-local'] });
      toast({ title: 'Saved', duration: 1500 });
      setEditing(false);
    },
    onError: (err) => toast({ title: 'Save failed', description: err.message, variant: 'destructive' }),
  });

  const updateMarkMut = useMutation({
    mutationFn: ({ id, data }) => api.entities.SubjectMark.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['student-marks', student?.canvas_id] }),
    onError: (err) => toast({ title: 'Mark update failed', description: err.message, variant: 'destructive' }),
  });
  const createMarkMut = useMutation({
    mutationFn: (data) => api.entities.SubjectMark.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student-marks', student?.canvas_id] });
      toast({ title: 'Mark added', duration: 1500 });
      setShowAddMark(false);
    },
    onError: (err) => toast({ title: 'Could not add mark', description: err.message, variant: 'destructive' }),
  });
  const deleteMarkMut = useMutation({
    mutationFn: (id) => api.entities.SubjectMark.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['student-marks', student?.canvas_id] }),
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
      const t = `${m.year}-T${m.term}`;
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

  const coursesAvg = useMemo(() => {
    const scores = courses.map(c => c.score).filter(s => s != null).map(Number);
    if (!scores.length) return null;
    return Math.round(scores.reduce((a,b) => a+b, 0) / scores.length);
  }, [courses]);

  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin" /></div>;
  if (!student) return <EmptyState title="Student not found" />;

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
              {student.dob && <span>· DOB {String(student.dob).slice(0,10)}</span>}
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
            <Button onClick={() => updateStudentMut.mutate({ ...form, dob: form.dob || null })} disabled={updateStudentMut.isPending} className="gap-2">
              {updateStudentMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </Button>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <StatCard
          label="Overall Average (saved marks)"
          value={overallAvg != null ? `${overallAvg}%` : '—'}
          sub={overallAvg != null ? `Level ${getLevel(overallAvg)} · ${LEVEL_LABEL[getLevel(overallAvg)]}` : null}
        />
        <StatCard
          label="Mark Records"
          value={totalSubjects}
          sub={`${Object.keys(byTerm).length} term${Object.keys(byTerm).length !== 1 ? 's' : ''}`}
        />
        <StatCard
          label="Enrolled Courses"
          value={loadingCourses ? '…' : courses.length}
          sub="Live from Canvas"
        />
        <StatCard
          label="Courses Average"
          value={coursesAvg != null ? `${coursesAvg}%` : '—'}
          sub={coursesAvg != null ? `Level ${getLevel(coursesAvg)} · ${LEVEL_LABEL[getLevel(coursesAvg)]}` : 'No Canvas scores yet'}
        />
      </div>

      {/* Marks per term */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold">Marks</h2>
        <Button size="sm" variant="outline" onClick={() => setShowAddMark(true)} className="gap-1.5">
          <Plus className="w-3.5 h-3.5" /> Add Mark
        </Button>
      </div>

      {showAddMark && (
        <AddMarkForm
          studentId={student.canvas_id}
          studentName={studentName}
          curriculum={student.curriculum}
          phase={student.phase}
          onCancel={() => setShowAddMark(false)}
          onSubmit={(data) => createMarkMut.mutate(data)}
          isSaving={createMarkMut.isPending}
        />
      )}

      {loadingMarks ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : marks.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-6 text-sm text-muted-foreground">
          No marks for this student yet. Use <strong>Add Mark</strong> above to enter manually, or run a marks sync from the Reports page.
        </div>
      ) : (
        <div className="space-y-4 mb-8">
          {byTerm.map(group => {
            const valid = group.marks.filter(m => m.score != null);
            const avg = valid.length ? valid.reduce((s, m) => s + Number(m.score), 0) / valid.length : 0;
            return (
              <div key={`${group.year}-${group.term}`} className="bg-card rounded-2xl border border-border overflow-hidden">
                <div className="px-4 py-2 bg-primary/10 flex items-center justify-between">
                  <span className="text-sm font-semibold">Term {group.term} · {group.year}</span>
                  <span className="text-xs text-muted-foreground">Avg {Math.round(avg)}% · Lvl {getLevel(avg)} · {valid.length}/{group.marks.length} scored</span>
                </div>
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                    <tr>
                      <th className="text-left px-4 py-2">Subject</th>
                      <th className="text-right px-4 py-2 w-32">Mark %</th>
                      <th className="text-right px-4 py-2 w-20">Level</th>
                      <th className="text-right px-4 py-2 w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.marks.map(mark => (
                      <MarkRow
                        key={mark.id}
                        mark={mark}
                        onSave={(data) => updateMarkMut.mutate({ id: mark.id, data })}
                        onDelete={() => deleteMarkMut.mutate(mark.id)}
                      />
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
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{c.course_name || `Course ${c.course_id}`}</p>
                  {c.course_code && <p className="text-xs text-muted-foreground">{c.course_code}</p>}
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                {c.score != null ? <span className="font-mono font-semibold text-foreground">{Math.round(Number(c.score))}%</span> : <span className="italic">no score</span>}
                {c.enrollment_state && <Badge variant="secondary" className="text-xs">{c.enrollment_state}</Badge>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function MarkRow({ mark, onSave, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [score, setScore] = useState(mark.score ?? '');
  const [name, setName]   = useState(mark.subject_name ?? '');

  const save = () => {
    const n = score === '' ? null : Number(score);
    onSave({ subject_name: name, score: n, grade_level: n != null ? getLevel(n) : null });
    setEditing(false);
  };

  if (editing) {
    return (
      <tr className="border-t border-border bg-amber-50/40">
        <td className="px-4 py-2"><Input value={name} onChange={e => setName(e.target.value)} className="h-7 text-sm" /></td>
        <td className="px-4 py-2"><Input type="number" min={0} max={100} value={score} onChange={e => setScore(e.target.value)} className="h-7 text-sm text-right font-mono" /></td>
        <td className="px-4 py-2 text-right font-bold">{score === '' ? '—' : getLevel(Number(score))}</td>
        <td className="px-4 py-2 text-right whitespace-nowrap">
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={save}><Check className="w-3.5 h-3.5 text-emerald-600" /></Button>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setScore(mark.score ?? ''); setName(mark.subject_name ?? ''); setEditing(false); }}><X className="w-3.5 h-3.5" /></Button>
        </td>
      </tr>
    );
  }
  return (
    <tr className="border-t border-border hover:bg-muted/20 group">
      <td className="px-4 py-2">{mark.subject_name || '—'}</td>
      <td className="px-4 py-2 text-right">
        <button onClick={() => setEditing(true)} className="font-mono hover:bg-muted rounded px-2 py-0.5">
          {mark.score != null ? Math.round(Number(mark.score)) : <span className="text-muted-foreground italic">—</span>}
        </button>
      </td>
      <td className="px-4 py-2 text-right font-bold">{mark.score != null ? getLevel(Number(mark.score)) : '—'}</td>
      <td className="px-4 py-2 text-right">
        <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100 text-destructive" onClick={onDelete}>
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </td>
    </tr>
  );
}

function AddMarkForm({ studentId, studentName, curriculum, phase, onCancel, onSubmit, isSaving }) {
  const [subject, setSubject] = useState('');
  const [score, setScore]     = useState('');
  const [term, setTerm]       = useState(String(1));
  const [year, setYear]       = useState(String(new Date().getFullYear()));

  const submit = (e) => {
    e.preventDefault();
    if (!subject.trim()) return;
    const n = score === '' ? null : Number(score);
    onSubmit({
      student_id: studentId,
      student_name: studentName,
      subject_name: subject.trim(),
      score: n,
      grade_level: n != null ? getLevel(n) : null,
      curriculum: curriculum || null,
      phase: phase || null,
      term: Number(term),
      year: Number(year),
      course_id: 'manual',
      canvas_score_source: 'manual',
    });
  };

  return (
    <form onSubmit={submit} className="bg-amber-50/30 border border-amber-200 rounded-2xl p-4 mb-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="col-span-2 md:col-span-2">
          <Label className="text-xs">Subject *</Label>
          <Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. Mathematics" autoFocus />
        </div>
        <div>
          <Label className="text-xs">Mark %</Label>
          <Input type="number" min={0} max={100} value={score} onChange={e => setScore(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">Term</Label>
          <Select value={term} onValueChange={setTerm}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{TERMS.map(t => <SelectItem key={t} value={String(t)}>Term {t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Year</Label>
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{YEARS.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex justify-end gap-2 mt-3">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" disabled={!subject.trim() || isSaving}>{isSaving ? 'Adding...' : 'Add Mark'}</Button>
      </div>
    </form>
  );
}
