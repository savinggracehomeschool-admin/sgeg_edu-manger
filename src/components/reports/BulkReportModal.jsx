import React, { useState, useMemo } from 'react';
import Papa from 'papaparse';
import { api } from '@/api/apiClient';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Loader2, CheckCircle2, XCircle, AlertTriangle, Upload, Sliders } from 'lucide-react';
import GradingConfigDialog from './GradingConfigDialog';

const YEARS = [2024, 2025, 2026, 2027];
const GRADES = ['R', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

export default function BulkReportModal({ open, onClose }) {
  const [term, setTerm] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));

  const [courseId, setCourseId] = useState('');
  const [grade, setGrade] = useState('');
  const [curriculum, setCurriculum] = useState('');
  const [phase, setPhase] = useState('');

  const [csvRows, setCsvRows] = useState([]);
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [colMap, setColMap] = useState({ name: '', dob: '', curriculum: '', grade: '' });
  const [subjectCols, setSubjectCols] = useState([]);
  const [csvTerm, setCsvTerm] = useState('1');
  const [csvYear, setCsvYear] = useState(String(new Date().getFullYear()));

  const [running, setRunning] = useState(false);
  const [results, setResults] = useState(null);
  const [showGradingDialog, setShowGradingDialog] = useState(false);

  const { data: coursesData } = useQuery({
    queryKey: ['canvas-courses-live'],
    queryFn: async () => (await api.functions.invoke('getCanvasCourses', {})).data?.courses || [],
    enabled: open,
    staleTime: 60_000,
  });
  const courses = (coursesData || []).map(c => ({ id: String(c.id), title: c.name || c.course_code || `Course ${c.id}` }));

  // Local students — drives Grade / Sub-account dropdown options
  const { data: localStudents = [] } = useQuery({
    queryKey: ['students-local'],
    queryFn: () => api.entities.Student.list('full_name', 1000),
    enabled: open,
    staleTime: 30_000,
  });

  const { availableGrades, availableCurricula, availablePhases, gradeCounts, curricCounts, phaseCounts } = useMemo(() => {
    const g = new Map(), c = new Map(), p = new Map();
    for (const s of localStudents) {
      if (s.grade)      g.set(s.grade,      (g.get(s.grade)      || 0) + 1);
      if (s.curriculum) c.set(s.curriculum, (c.get(s.curriculum) || 0) + 1);
      if (s.phase)      p.set(s.phase,      (p.get(s.phase)      || 0) + 1);
    }
    return {
      availableGrades:    GRADES.filter(x => g.has(x)),
      availableCurricula: [...c.keys()].sort(),
      availablePhases:    [...p.keys()].sort(),
      gradeCounts:        Object.fromEntries(g),
      curricCounts:       Object.fromEntries(c),
      phaseCounts:        Object.fromEntries(p),
    };
  }, [localStudents]);

  const invoke = async (fn, payload) => {
    setRunning(true);
    setResults(null);
    try {
      const res = await api.functions.invoke(fn, payload);
      setResults(res.data);
    } catch (err) {
      setResults({ error: err.message });
    } finally {
      setRunning(false);
    }
  };

  const handleCanvas = () => invoke('bulkGenerateReports', { course_id: courseId, term: Number(term), year: Number(year) });
  const handleGrade  = () => invoke('bulkGenerateReportsByGrade', { grade, term: Number(term), year: Number(year), curriculum: curriculum || undefined, phase: phase || undefined });
  const handleSub    = () => invoke('bulkGenerateReportsBySubAccount', { curriculum: curriculum || undefined, phase: phase || undefined, term: Number(term), year: Number(year) });

  const handleCsvFile = (file) => {
    if (!file) return;
    setCsvFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: ({ data, meta }) => {
        const headers = meta.fields || [];
        setCsvHeaders(headers);
        setCsvRows(data);
        const guess = (needle) => headers.find(h => h.toLowerCase().includes(needle)) || '';
        const detected = {
          name: guess('name') || guess('student'),
          dob: guess('dob') || guess('birth'),
          curriculum: guess('curriculum'),
          grade: guess('grade') || guess('class'),
        };
        setColMap(detected);
        const mapped = new Set([detected.name, detected.dob, detected.curriculum, detected.grade, guess('email')].filter(Boolean));
        setSubjectCols(headers.filter(h => !mapped.has(h) && data.slice(0,5).some(r => r[h] && !isNaN(Number(r[h])))));
      },
      error: (err) => setResults({ error: `CSV parse error: ${err.message}` }),
    });
  };

  const csvStudents = useMemo(() => {
    if (!csvRows.length || !colMap.name) return [];
    return csvRows.map(row => ({
      name: row[colMap.name] || '',
      dob: colMap.dob ? row[colMap.dob] : null,
      curriculum: colMap.curriculum ? row[colMap.curriculum] : 'CAPS',
      grade: colMap.grade ? row[colMap.grade] : null,
      term: Number(csvTerm),
      year: Number(csvYear),
      subjects: subjectCols
        .map(col => ({ subject: col, mark: row[col] !== '' && row[col] != null && !isNaN(Number(row[col])) ? Number(row[col]) : null }))
        .filter(s => s.mark != null),
    })).filter(s => s.name);
  }, [csvRows, colMap, subjectCols, csvTerm, csvYear]);

  const handleCsvRun = () => invoke('bulkGenerateReportsFromCSV', { students: csvStudents });

  const handleClose = () => {
    setResults(null); setCourseId(''); setTerm(''); setGrade(''); setCurriculum(''); setPhase('');
    setCsvRows([]); setCsvHeaders([]); setCsvFileName(''); setSubjectCols([]); setColMap({ name: '', dob: '', curriculum: '', grade: '' });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Bulk Generate Reports</DialogTitle></DialogHeader>

        {results ? (
          results.error ? (
            <div className="text-center py-8">
              <XCircle className="w-10 h-10 text-destructive mx-auto mb-3" />
              <p className="text-sm text-destructive">{results.error}</p>
              <Button variant="outline" onClick={() => setResults(null)} className="mt-4">Try Again</Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Total" value={results.total} />
                <Stat label="Succeeded" value={results.successCount} tone="success" />
                <Stat label="Failed" value={results.errorCount} tone="error" />
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1">
                {(results.results || []).map((r, i) => (
                  <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm ${r.status === 'success' ? 'bg-emerald-50' : 'bg-red-50'}`}>
                    {r.status === 'success'
                      ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      : <XCircle className="w-4 h-4 text-destructive shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <span className="font-medium">{r.student_name}</span>
                      {r.sis_id && <span className="text-xs text-muted-foreground ml-2 font-mono">{r.sis_id}</span>}
                    </div>
                    {r.error && <span className="text-xs text-destructive truncate">{r.error}</span>}
                    {r.status === 'success' && r.pdf_url && (
                      <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={() => downloadDataUri(r.pdf_url, r.filename)}>Download</Button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex justify-end"><Button onClick={handleClose}>Done</Button></div>
            </div>
          )
        ) : (
          <Tabs defaultValue="grade">
            <TabsList className="grid grid-cols-4 w-full">
              <TabsTrigger value="grade">By Grade</TabsTrigger>
              <TabsTrigger value="sub">By Sub-account</TabsTrigger>
              <TabsTrigger value="canvas">By Course</TabsTrigger>
              <TabsTrigger value="csv">CSV Upload</TabsTrigger>
            </TabsList>

            {/* Grade tab */}
            <TabsContent value="grade" className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <PickField label="Grade *" value={grade} onChange={setGrade} options={availableGrades.map(g => ({ value: g, label: `Grade ${g} (${gradeCounts[g] || 0})` }))} placeholder="Pick a grade" />
                <PickField label="Curriculum (optional)" value={curriculum} onChange={setCurriculum} options={[{value:'__any__',label:'— any —'}, ...availableCurricula.map(c => ({ value: c, label: `${c} (${curricCounts[c] || 0})` }))]} placeholder="Any" />
              </div>
              <TermYear term={term} setTerm={setTerm} year={year} setYear={setYear} />
              <Note>Generates PDFs for every student whose <strong>grade</strong> matches. Marks must be synced for the chosen term first.</Note>
              <RunRow disabled={!grade || !term || !year} running={running} onCancel={handleClose} onRun={handleGrade} count={availableGrades.length ? null : 0} />
            </TabsContent>

            {/* Sub-account tab */}
            <TabsContent value="sub" className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <PickField label="Curriculum" value={curriculum} onChange={setCurriculum} options={availableCurricula.map(c => ({ value: c, label: `${c} (${curricCounts[c] || 0})` }))} placeholder="Pick curriculum" />
                <PickField label="Phase (optional)" value={phase} onChange={setPhase} options={[{value:'__any__',label:'— any —'}, ...availablePhases.map(p => ({ value: p, label: `${p} (${phaseCounts[p] || 0})` }))]} placeholder="Any" />
              </div>
              <TermYear term={term} setTerm={setTerm} year={year} setYear={setYear} />
              <Note>Generates PDFs for every student in the selected <strong>sub-account / curriculum</strong> (e.g. all Cambridge or all CAPS Senior students).</Note>
              <RunRow disabled={(!curriculum && !phase) || !term || !year} running={running} onCancel={handleClose} onRun={handleSub} />
            </TabsContent>

            {/* Course tab */}
            <TabsContent value="canvas" className="space-y-4 mt-4">
              <div>
                <p className="text-sm font-medium mb-1.5">Course</p>
                <Select value={courseId} onValueChange={setCourseId}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Select a course..." /></SelectTrigger>
                  <SelectContent>{courses.map(c => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
                </Select>
                {courseId && term && year && (
                  <button
                    type="button"
                    onClick={() => setShowGradingDialog(true)}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    Configure grading weights for this course
                  </button>
                )}
              </div>
              <TermYear term={term} setTerm={setTerm} year={year} setYear={setYear} />
              <Note>Generates a PDF for every student with marks in the selected course. Use the grading config above to weight assignment groups instead of using Canvas's overall score.</Note>
              <RunRow disabled={!courseId || !term || !year} running={running} onCancel={handleClose} onRun={handleCanvas} />

              <GradingConfigDialog
                open={showGradingDialog}
                onClose={() => setShowGradingDialog(false)}
                courseId={courseId}
                courseName={courses.find(c => c.id === courseId)?.title}
                term={Number(term)}
                year={Number(year)}
              />
            </TabsContent>

            {/* CSV tab */}
            <TabsContent value="csv" className="space-y-4 mt-4">
              <label className="block">
                <div className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center cursor-pointer hover:border-primary/40 transition-colors">
                  <Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                  <p className="text-sm font-medium">{csvFileName || 'Click to upload a CSV'}</p>
                  <p className="text-xs text-muted-foreground mt-1">One row per student, columns for each subject mark</p>
                </div>
                <input type="file" accept=".csv,text/csv" className="hidden" onChange={e => handleCsvFile(e.target.files?.[0])} />
              </label>
              {csvHeaders.length > 0 && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <ColMap label="Student Name *" value={colMap.name} headers={csvHeaders} onChange={v => setColMap(m => ({ ...m, name: v }))} />
                    <ColMap label="Date of Birth" value={colMap.dob} headers={csvHeaders} onChange={v => setColMap(m => ({ ...m, dob: v }))} optional />
                    <ColMap label="Curriculum" value={colMap.curriculum} headers={csvHeaders} onChange={v => setColMap(m => ({ ...m, curriculum: v }))} optional />
                    <ColMap label="Grade / Class" value={colMap.grade} headers={csvHeaders} onChange={v => setColMap(m => ({ ...m, grade: v }))} optional />
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-1.5">Subject Columns ({subjectCols.length} selected)</p>
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 border rounded-xl">
                      {csvHeaders.map(h => {
                        const active = subjectCols.includes(h);
                        return (
                          <button key={h} type="button"
                            onClick={() => setSubjectCols(s => active ? s.filter(x => x !== h) : [...s, h])}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/70'}`}
                          >{h}</button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <PickField label="Term" value={csvTerm} onChange={setCsvTerm} options={[{value:'1',label:'Term 1'},{value:'2',label:'Term 2'},{value:'3',label:'Term 3'},{value:'4',label:'Term 4'}]} />
                    <PickField label="Year" value={csvYear} onChange={setCsvYear} options={YEARS.map(y => ({ value: String(y), label: String(y) }))} />
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Preview: {csvStudents.length} student{csvStudents.length !== 1 ? 's' : ''} ready{csvStudents[0] ? ` · e.g. ${csvStudents[0].name} (${csvStudents[0].subjects.length} subjects)` : ''}
                  </div>
                </>
              )}
              <RunRow disabled={!csvStudents.length} running={running} onCancel={handleClose} onRun={handleCsvRun} count={csvStudents.length} />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TermYear({ term, setTerm, year, setYear }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <PickField label="Term *" value={term} onChange={setTerm} options={[{value:'1',label:'Term 1'},{value:'2',label:'Term 2'},{value:'3',label:'Term 3'},{value:'4',label:'Term 4'}]} placeholder="Select term" />
      <PickField label="Year *" value={year} onChange={setYear} options={YEARS.map(y => ({ value: String(y), label: String(y) }))} />
    </div>
  );
}

function PickField({ label, value, onChange, options, placeholder }) {
  return (
    <div>
      <p className="text-sm font-medium mb-1.5">{label}</p>
      <Select value={value || undefined} onValueChange={v => onChange(v === '__any__' ? '' : v)}>
        <SelectTrigger className="rounded-xl"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>{options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

function Note({ children }) {
  return (
    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-800">
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> <div>{children}</div>
    </div>
  );
}

function RunRow({ disabled, running, onCancel, onRun, count }) {
  return (
    <div className="flex justify-end gap-2">
      <Button variant="outline" onClick={onCancel}>Cancel</Button>
      <Button disabled={disabled || running} onClick={onRun} className="gap-2">
        {running ? <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</> : count != null ? `Generate ${count} Reports` : 'Generate All Reports'}
      </Button>
    </div>
  );
}

function Stat({ label, value, tone }) {
  const bg = tone === 'success' ? 'bg-emerald-50 text-emerald-600' : tone === 'error' ? 'bg-red-50 text-destructive' : 'bg-muted';
  return (
    <div className={`p-3 rounded-xl text-center ${bg}`}>
      <p className="text-xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function ColMap({ label, value, headers, onChange, optional }) {
  return (
    <div>
      <p className="text-sm font-medium mb-1.5">{label}</p>
      <Select value={value || (optional ? '__none__' : undefined)} onValueChange={v => onChange(v === '__none__' ? '' : v)}>
        <SelectTrigger className="rounded-xl"><SelectValue placeholder="Select column" /></SelectTrigger>
        <SelectContent>
          {optional && <SelectItem value="__none__">— none —</SelectItem>}
          {headers.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function downloadDataUri(uri, filename) {
  const a = document.createElement('a');
  a.href = uri;
  a.download = filename || 'report.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
