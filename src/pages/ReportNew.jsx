import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, AlertTriangle, Loader2, CheckCircle2, Download, Trash2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import PageHeader from '../components/shared/PageHeader';

const TERMS = [1, 2, 3, 4];
const YEARS = [2024, 2025, 2026, 2027];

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

export default function ReportNew() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const studentIdParam   = searchParams.get('student_id');
  const studentNameParam = searchParams.get('student_name');
  const curriculumParam  = searchParams.get('curriculum');
  const phaseParam       = searchParams.get('phase');

  const [term, setTerm] = useState(searchParams.get('term') || '1');
  const [year, setYear] = useState(searchParams.get('year') || String(new Date().getFullYear()));
  const [comments, setComments] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(null);

  const { data: student, isLoading: loadingStudent } = useQuery({
    queryKey: ['student-by-canvas', studentIdParam],
    queryFn: async () => {
      if (!studentIdParam) return null;
      const byCanvas = await api.entities.Student.filter({ canvas_id: studentIdParam });
      if (byCanvas?.[0]) return byCanvas[0];
      const byUuid = await api.entities.Student.filter({ id: studentIdParam });
      return byUuid?.[0] || null;
    },
    enabled: !!studentIdParam,
  });

  const canvasId = student?.canvas_id || studentIdParam;
  const { data: marks = [], isLoading: loadingMarks, refetch: refetchMarks } = useQuery({
    queryKey: ['student-marks-period', canvasId, term, year],
    queryFn: () => api.entities.SubjectMark.filter({ student_id: canvasId, term: Number(term), year: Number(year) }),
    enabled: !!canvasId && !!term && !!year,
  });

  const updateMarkMut = useMutation({
    mutationFn: ({ id, data }) => api.entities.SubjectMark.update(id, data),
    onSuccess: () => refetchMarks(),
  });
  const createMarkMut = useMutation({
    mutationFn: (data) => api.entities.SubjectMark.create(data),
    onSuccess: () => refetchMarks(),
  });
  const deleteMarkMut = useMutation({
    mutationFn: (id) => api.entities.SubjectMark.delete(id),
    onSuccess: () => refetchMarks(),
  });

  const studentName = student?.full_name || studentNameParam || 'Student';
  const curriculum  = student?.curriculum || curriculumParam || 'CAPS';
  const phase       = student?.phase || phaseParam;

  const overall = useMemo(() => {
    const scores = marks.filter(m => m.score != null).map(m => Number(m.score));
    if (!scores.length) return null;
    return Math.round(scores.reduce((a,b) => a+b, 0) / scores.length);
  }, [marks]);

  const downloadPdf = (uri, filename) => {
    const a = document.createElement('a');
    a.href = uri;
    a.download = filename || `report.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
  };

  const handleGenerate = async () => {
    if (!student) return;
    setGenerating(true);
    try {
      const created = await api.entities.StudentReport.create({
        student_id: canvasId,
        student_name: studentName,
        sis_id: student.sis_id || null,
        dob: student.dob || null,
        curriculum,
        phase,
        year: Number(year),
        term: Number(term),
        report_label: `Term ${term} ${year}`,
        teacher_comments: comments,
        status: 'generated',
      });

      const res = await api.functions.invoke('generateReportPDF', { report_id: created.id });
      const { pdf_b64, filename } = res.data || {};
      if (!pdf_b64) throw new Error('No PDF returned');

      setGenerated({ pdf_b64, filename, report_id: created.id });
      queryClient.invalidateQueries({ queryKey: ['student-reports'] });
      toast({ title: 'Report generated', duration: 2000 });
      downloadPdf(pdf_b64, filename);
    } catch (err) {
      toast({ title: 'Generation failed', description: err.message, variant: 'destructive' });
    } finally {
      setGenerating(false);
    }
  };

  if (loadingStudent) return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin" /></div>;
  if (!studentIdParam) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-6">
        <PageHeader title="Generate Report" description="Pick a student first" />
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
          <AlertTriangle className="w-10 h-10 mx-auto mb-3 text-amber-500" />
          <p className="text-sm mb-3">Reports are generated from a student. Pick one in the Students tab and click <strong>Generate Report</strong>.</p>
          <Button onClick={() => navigate('/students')}>Go to Students</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6">
      <Button variant="ghost" onClick={() => navigate(`/students/${student?.id || ''}`)} className="mb-4 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Student
      </Button>

      <PageHeader
        title={`Report for ${studentName}`}
        description={`${curriculum}${phase ? ` · ${phase}` : ''}${student?.grade ? ` · Grade ${student.grade}` : ''}`}
      />

      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4 flex flex-wrap items-end gap-4">
        <div>
          <Label className="text-xs">Term</Label>
          <Select value={term} onValueChange={setTerm}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>{TERMS.map(t => <SelectItem key={t} value={String(t)}>Term {t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Year</Label>
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{YEARS.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="ml-auto text-right">
          <p className="text-xs text-muted-foreground">Average</p>
          <p className="text-2xl font-bold">{overall != null ? `${overall}%` : '—'}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 mb-4 overflow-hidden">
        <div className="px-4 py-2.5 bg-primary/10 flex items-center justify-between">
          <span className="text-sm font-semibold">Marks for Term {term} · {year}</span>
          <span className="text-xs text-muted-foreground">{marks.length} subject{marks.length !== 1 ? 's' : ''}</span>
        </div>
        {loadingMarks ? (
          <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin" /></div>
        ) : marks.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground text-center">
            No marks recorded for this student in Term {term} {year}.<br />
            Add a subject below, or sync marks from Reports → Sync Marks.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-2">Subject</th>
                <th className="text-right px-4 py-2 w-32">Mark %</th>
                <th className="text-right px-4 py-2 w-20">Level</th>
                <th className="text-right px-4 py-2 w-12"></th>
              </tr>
            </thead>
            <tbody>
              {marks.map(m => (
                <MarkRow key={m.id} mark={m} onSave={(data) => updateMarkMut.mutate({ id: m.id, data })} onDelete={() => deleteMarkMut.mutate(m.id)} />
              ))}
            </tbody>
          </table>
        )}
        <AddMarkRow
          onAdd={(payload) => createMarkMut.mutate({
            student_id: canvasId,
            student_name: studentName,
            curriculum, phase,
            year: Number(year),
            term: Number(term),
            course_id: 'manual',
            canvas_score_source: 'manual',
            ...payload,
          })}
        />
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
        <Label className="text-sm font-semibold mb-1.5 block">Teacher Comments (optional)</Label>
        <Textarea
          value={comments}
          onChange={e => setComments(e.target.value)}
          placeholder="Add comments. Leave blank for an auto-generated summary."
          rows={3}
        />
      </div>

      {generated ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-emerald-800">Report generated</p>
            <p className="text-xs text-emerald-700">{generated.filename}</p>
          </div>
          <Button onClick={() => downloadPdf(generated.pdf_b64, generated.filename)} className="gap-2">
            <Download className="w-4 h-4" /> Download Again
          </Button>
          <Button variant="outline" onClick={() => setGenerated(null)}>New</Button>
        </div>
      ) : (
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => navigate('/reports')}>Cancel</Button>
          <Button onClick={handleGenerate} disabled={generating || !marks.length} className="gap-2">
            {generating ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</> : <>Generate PDF</>}
          </Button>
        </div>
      )}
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
        <td className="px-4 py-2"><Input value={name} onChange={e => setName(e.target.value)} className="h-7 text-sm" autoFocus /></td>
        <td className="px-4 py-2"><Input type="number" min={0} max={100} value={score} onChange={e => setScore(e.target.value)} className="h-7 text-sm text-right font-mono" /></td>
        <td className="px-4 py-2 text-right font-bold">{score === '' ? '—' : getLevel(Number(score))}</td>
        <td className="px-4 py-2 text-right whitespace-nowrap">
          <Button variant="ghost" size="sm" onClick={save}>Save</Button>
          <Button variant="ghost" size="sm" onClick={() => { setScore(mark.score ?? ''); setName(mark.subject_name ?? ''); setEditing(false); }}>Cancel</Button>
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

function AddMarkRow({ onAdd }) {
  const [subject, setSubject] = useState('');
  const [score, setScore] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!subject.trim()) return;
    const n = score === '' ? null : Number(score);
    onAdd({
      subject_name: subject.trim(),
      score: n,
      grade_level: n != null ? getLevel(n) : null,
    });
    setSubject(''); setScore('');
  };

  return (
    <form onSubmit={submit} className="flex items-center gap-2 px-4 py-2 border-t border-border bg-muted/20">
      <Input placeholder="Add subject..." value={subject} onChange={e => setSubject(e.target.value)} className="h-7 text-sm flex-1" />
      <Input placeholder="Mark %" type="number" min={0} max={100} value={score} onChange={e => setScore(e.target.value)} className="h-7 text-sm w-24 font-mono text-right" />
      <Button type="submit" size="sm" variant="ghost" className="h-7 gap-1" disabled={!subject.trim()}>
        <Plus className="w-3.5 h-3.5" /> Add
      </Button>
    </form>
  );
}
