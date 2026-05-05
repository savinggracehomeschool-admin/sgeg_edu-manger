import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, AlertTriangle, Loader2, CheckCircle2, Download, Eye, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import PageHeader from '../components/shared/PageHeader';
import ReportCardPreview from '../components/reports/ReportCardPreview';
import GroupedStudentPicker from '../components/reports/GroupedStudentPicker';
import { generateReportPDFFromHTML } from '../utils/generateReportPDF';

const STEPS = ['Select Student', 'Term & Details', 'Sync & Review Marks', 'Preview & Generate'];
const YEARS = [2024, 2025, 2026, 2027];

function calcGradeLevel(score) {
  if (score >= 80) return 7;
  if (score >= 70) return 6;
  if (score >= 60) return 5;
  if (score >= 50) return 4;
  if (score >= 40) return 3;
  if (score >= 30) return 2;
  return 1;
}

export default function ReportNew() {
  const navigate = useNavigate();

  // Read URL params to skip student selection when coming from Reports page
  const [searchParams] = useSearchParams();
  const prefillStudentId = searchParams.get('student_id');
  const prefillStudentName = searchParams.get('student_name');
  const prefillCurriculum = searchParams.get('curriculum');
  const prefillPhase = searchParams.get('phase');
  const prefillTerm = searchParams.get('term') || '';
  const prefillYear = searchParams.get('year') || '';
  const hasPrefill = !!(prefillStudentId && prefillStudentName && prefillCurriculum && prefillPhase);

  const [step, setStep] = useState(() => hasPrefill ? 1 : 0);
  const [selectedStudent, setSelectedStudent] = useState(() =>
    hasPrefill ? { id: prefillStudentId, name: prefillStudentName, curriculum: prefillCurriculum, phase: prefillPhase } : null
  );
  const [dob, setDob] = useState('');
  const [term, setTerm] = useState(() => prefillTerm);
  const [year, setYear] = useState(() => prefillYear || String(new Date().getFullYear()));
  const [comments, setComments] = useState('');
  const [marks, setMarks] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [loadingMarks, setLoadingMarks] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reportId, setReportId] = useState(null);
  const [error, setError] = useState(null);

  // Load curriculum/phase tree from cache (instant read)
  const { data: treeData, isLoading: loadingTree, error: treeError } = useQuery({
    queryKey: ['students-with-subaccounts'],
    queryFn: async () => {
      const res = await api.functions.invoke('getCanvasCache', { type: 'student_groups' });
      return res.data;
    },
    staleTime: 60000,
    retry: 2,
  });

  // Transform flat groups into nested curricula format for GroupedStudentPicker
  const curricula = useMemo(() => {
    const groups = treeData?.groups || [];
    const map = {};
    for (const g of groups) {
      if (!map[g.curriculum]) map[g.curriculum] = { name: g.curriculum, phases: [] };
      map[g.curriculum].phases.push({
        name: g.phase,
        student_count: g.students.length,
        students: g.students,
      });
    }
    return Object.values(map).sort((a, b) => a.name.localeCompare(b.name));
  }, [treeData]);

  const effectiveDob = dob || null;
  // Curriculum and phase come from the selected student
  const selectedCurriculum = selectedStudent?.curriculum || null;
  const selectedPhase = selectedStudent?.phase || null;

  // Sync marks from Canvas, then load them
  const handleSyncAndLoad = async () => {
    setSyncing(true);
    setError(null);
    setSyncResult(null);
    try {
      const res = await api.functions.invoke('syncStudentMarksFromCanvas', {
        student_id: selectedStudent.id,
        term: Number(term),
        year: Number(year),
      });
      setSyncResult(res.data);

      // Load marks for selected term AND all previous terms
      setLoadingMarks(true);
      const selectedTerm = Number(term);
      const termPromises = [];
      for (let t = 1; t <= selectedTerm; t++) {
        termPromises.push(api.entities.SubjectMark.filter({
          student_id: selectedStudent.id,
          term: t,
          year: Number(year),
        }));
      }
      const termResults = await Promise.all(termPromises);
      const allMarks = termResults.flat();
      // Filter to only show marks for the selected curriculum
      const filtered = (allMarks || []).filter(m => m.curriculum === selectedCurriculum);
      setMarks(filtered);
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
      setLoadingMarks(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const updatePromises = marks.map(m =>
        m.id ? api.entities.SubjectMark.update(m.id, { score: m.score, grade_level: m.grade_level, subject_name: m.subject_name }) : Promise.resolve()
      );
      await Promise.all(updatePromises);

      const reportPayload = {
        student_id: selectedStudent.id,
        student_name: selectedStudent.name,
        dob: effectiveDob,
        curriculum: selectedCurriculum,
        phase: selectedPhase,
        year: Number(year),
        term: Number(term),
        report_label: `Term ${term} ${year}`,
        teacher_comments: comments,
        status: 'draft',
      };
      let rId = reportId;
      if (!rId) {
        const created = await api.entities.StudentReport.create(reportPayload);
        rId = created.id;
        setReportId(rId);
      } else {
        await api.entities.StudentReport.update(rId, reportPayload);
      }
      setStep(3);
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const updateMarkScore = (idx, newScore) => {
    const updatedMarks = marks.map((m, i) =>
      i === idx ? { ...m, score: Number(newScore), grade_level: calcGradeLevel(Number(newScore)) } : m
    );
    setMarks(updatedMarks);
    const mark = updatedMarks[idx];
    if (mark.id) {
      api.entities.SubjectMark.update(mark.id, { score: Number(newScore), grade_level: calcGradeLevel(Number(newScore)) });
    }
  };

  const updateMarkName = (idx, newName) => {
    const updatedMarks = marks.map((m, i) =>
      i === idx ? { ...m, subject_name: newName } : m
    );
    setMarks(updatedMarks);
    const mark = updatedMarks[idx];
    if (mark.id) {
      api.entities.SubjectMark.update(mark.id, { subject_name: newName });
    }
  };

  const handleSelectStudent = (student) => {
    setSelectedStudent(student);
    setStep(1);
  };

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate('/reports')} className="mb-6 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Reports
      </Button>
      <PageHeader title="Create Report Card" description={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`} />

      {/* Progress steps */}
      <div className="flex items-center gap-1 mb-8 overflow-x-auto pb-2">
        {STEPS.map((s, i) => (
          <React.Fragment key={i}>
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              i === step ? 'bg-primary text-primary-foreground' :
              i < step ? 'bg-secondary text-secondary-foreground' :
              'bg-muted text-muted-foreground'
            }`}>
              {i < step && <CheckCircle2 className="w-3 h-3" />}
              {s}
            </div>
            {i < STEPS.length - 1 && <div className="w-4 h-px bg-border shrink-0" />}
          </React.Fragment>
        ))}
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-xl bg-destructive/10 text-destructive flex items-center gap-2 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {/* Step 0: Select Student (drill: Curriculum → Phase → Student) */}
      {step === 0 && (
        <div className="max-w-2xl">
          {treeError && (
            <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Could not load curriculum data. Please ensure sub-accounts and courses are synced from Canvas.
            </div>
          )}
          <GroupedStudentPicker
            curricula={curricula}
            selectedStudent={selectedStudent}
            onSelectStudent={handleSelectStudent}
            loading={loadingTree}
          />
        </div>
      )}

      {/* Step 1: Term & Details */}
      {step === 1 && (
        <div className="max-w-sm space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/40">
            <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold">
              {(selectedStudent?.name || '?')[0].toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-medium">{selectedStudent?.name}</p>
              <p className="text-xs text-muted-foreground">{selectedCurriculum} · {selectedPhase}</p>
            </div>
          </div>
          <div>
            <p className="text-sm font-medium mb-2">Date of Birth</p>
            <Input type="date" value={dob} onChange={e => setDob(e.target.value)} className="rounded-xl" />
          </div>
          <div>
            <p className="text-sm font-medium mb-2">Term</p>
            <Select value={term} onValueChange={setTerm}>
              <SelectTrigger className="rounded-xl"><SelectValue placeholder="Select term" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Term 1</SelectItem>
                <SelectItem value="2">Term 2</SelectItem>
                <SelectItem value="3">Term 3</SelectItem>
                <SelectItem value="4">Term 4</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-sm font-medium mb-2">Year</p>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                {YEARS.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={() => { 
              if (hasPrefill) { navigate('/reports'); } 
              else { setSelectedStudent(null); setStep(0); } 
            }}>Back</Button>
            <Button disabled={!term || !year || syncing} onClick={handleSyncAndLoad} className="gap-2">
              {syncing ? <><Loader2 className="w-4 h-4 animate-spin" /> Syncing from Canvas...</> : <><RefreshCw className="w-4 h-4" /> Sync & Load Marks</>}
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: Review Marks */}
      {step === 2 && (
        <div className="max-w-2xl space-y-4">
          {/* Sync result summary */}
          {syncResult && (
            <div className="p-3 rounded-xl bg-muted/40 text-sm space-y-1">
              <p className="font-medium">Canvas Sync Complete</p>
              <div className="flex gap-4 text-xs text-muted-foreground">
                <span className="text-emerald-600">{syncResult.synced_count} synced</span>
                {syncResult.skipped_count > 0 && (
                  <span className="text-amber-600">{syncResult.skipped_count} skipped (no score)</span>
                )}
                {syncResult.error_count > 0 && (
                  <span className="text-destructive">{syncResult.error_count} errors</span>
                )}
              </div>
              {syncResult.skipped?.length > 0 && (
                <details className="text-xs text-muted-foreground mt-1">
                  <summary className="cursor-pointer hover:text-foreground">Show skipped courses</summary>
                  <ul className="mt-1 space-y-0.5 pl-3">
                    {syncResult.skipped.map((s, i) => (
                      <li key={i}>Course {s.course_id}: {s.reason} — raw: {s.grades_raw}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}

          <p className="text-sm text-muted-foreground">
            Showing marks for <strong>{selectedCurriculum}</strong> · <strong>{selectedPhase}</strong>. Review and adjust scores if needed.
          </p>

          {/* Group marks by term */}
          {marks.length === 0 ? (
            <div className="bg-card rounded-2xl border border-border p-6 text-center">
              <p className="text-sm text-muted-foreground">
                No marks found for {selectedStudent?.name} in {selectedCurriculum} for Term {term} {year}. Grades may not be available in Canvas yet.
              </p>
            </div>
          ) : (() => {
            const termGroups = {};
            marks.forEach(m => {
              const t = m.term || Number(term);
              if (!termGroups[t]) termGroups[t] = [];
              termGroups[t].push(m);
            });
            const sortedTerms = Object.keys(termGroups).map(Number).sort((a, b) => a - b);
            return sortedTerms.map(t => (
              <div key={t} className="bg-card rounded-2xl border border-border overflow-hidden">
                <div className="px-4 py-2 bg-primary/10 text-sm font-semibold" style={{ color: '#1A367E' }}>
                  Term {t} {t === Number(term) ? '(Current)' : '(Previous)'}
                </div>
                <div className="grid grid-cols-12 gap-2 px-4 py-2 bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
                  <span className="col-span-5">Course</span>
                  <span className="col-span-2">Score (%)</span>
                  <span className="col-span-2">Grade (1-7)</span>
                  <span className="col-span-3">Term</span>
                </div>
                {termGroups[t].map((m) => {
                  const globalIdx = marks.indexOf(m);
                  return (
                    <div key={globalIdx} className="grid grid-cols-12 gap-2 items-center px-4 py-2.5 border-b border-border last:border-b-0">
                      <div className="col-span-5">
                        <Input
                          value={m.subject_name || ''}
                          onChange={e => updateMarkName(globalIdx, e.target.value)}
                          className="h-7 text-sm rounded-lg font-medium border-transparent hover:border-input focus:border-input"
                        />
                      </div>
                      <div className="col-span-2">
                        <Input
                          type="number" min={0} max={100}
                          value={m.score ?? ''}
                          onChange={e => updateMarkScore(globalIdx, e.target.value)}
                          className="h-7 text-sm rounded-lg"
                        />
                      </div>
                      <span className="col-span-2 text-sm font-bold text-center" style={{ color: '#1A367E' }}>
                        {m.grade_level || (m.score != null ? calcGradeLevel(m.score) : '—')}
                      </span>
                      <span className="col-span-3 text-xs text-muted-foreground">Term {m.term || t}</span>
                    </div>
                  );
                })}
              </div>
            ));
          })()}

          <div>
            <p className="text-sm font-medium mb-2">Teacher Comments (optional)</p>
            <Textarea
              value={comments}
              onChange={e => setComments(e.target.value)}
              placeholder="Add teacher comments for this report..."
              className="rounded-xl"
              rows={3}
            />
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
            <Button onClick={handleGenerate} disabled={generating} className="gap-2">
              {generating ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</> : <>Preview <ArrowRight className="w-4 h-4" /></>}
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Preview & Download */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-emerald-800">Report card generated!</p>
              <p className="text-xs text-emerald-700">{selectedStudent?.name} · {selectedCurriculum} · {selectedPhase} · Term {term} {year}</p>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button onClick={async () => {
              setGenerating(true);
              try {
                await generateReportPDFFromHTML(effectiveDob, selectedStudent.name, term, year);
              } catch (err) {
                setError(err.message);
              } finally {
                setGenerating(false);
              }
            }} disabled={generating} className="gap-2">
              {generating ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating PDF...</> : <><Download className="w-4 h-4" /> Download PDF</>}
            </Button>
            {reportId && (
              <Button variant="outline" onClick={() => navigate(`/reports/${reportId}`)} className="gap-2">
                <Eye className="w-4 h-4" /> View Report
              </Button>
            )}
            <Button variant="outline" onClick={() => navigate('/reports')}>
              Back to Reports
            </Button>
          </div>
          {reportId && (
            <ReportCardPreview
              student={{ full_name: selectedStudent?.name }}
              dob={effectiveDob}
              curriculum={selectedCurriculum}
              term={term}
              year={year}
              marks={marks}
              comments={comments}
            />
          )}
        </div>
      )}
    </div>
  );
}