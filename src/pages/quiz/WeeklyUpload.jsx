import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/apiClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Upload, FileText, Sparkles, ArrowRight, CheckCircle2, Loader2, BookOpen, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

const STEPS = ['Curriculum', 'Upload', 'Configure', 'Generate'];
const CAPS_GRADES = ['Grade R', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
const CAMBRIDGE_YEARS = ['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6', 'Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12'];
const SUBJECTS = ['Life Skills', 'Mathematics', 'Home Language', 'First Additional Language', 'English', 'Afrikaans', 'Natural Sciences', 'Social Sciences', 'Technology', 'Business Studies', 'Entrepreneurship', 'History', 'Geography', 'Science'];

export default function WeeklyUpload() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [curriculum, setCurriculum] = useState('CAPS');
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [termPlanners, setTermPlanners] = useState({ 1: null, 2: null, 3: null, 4: null });

  const [form, setForm] = useState({
    week_module: '',
    course_id: '',
    grade: '',
    subject: '',
  });

  const isCurriculum = (type) => curriculum === type;
  const isCambridgeOrSpecial = isCurriculum('Cambridge') || isCurriculum('Special Needs') || isCurriculum('Remedial');

  const handleTermPlannerFile = useCallback(async (term, selectedFile) => {
    if (!selectedFile) return;
    setUploading(true);
    try {
      const { file_url } = await api.integrations.Core.UploadFile({ file: selectedFile });
      setTermPlanners(p => ({ ...p, [term]: { ...selectedFile, url: file_url } }));
      toast.success(`Term ${term} planner uploaded!`);
    } catch (e) {
      toast.error('Upload failed. Please try again.');
    }
    setUploading(false);
  }, []);

  const handleFile = useCallback(async (selectedFile) => {
    if (!selectedFile) return;
    setFile(selectedFile);
    setUploading(true);
    try {
      const { file_url } = await api.integrations.Core.UploadFile({ file: selectedFile });
      setFileUrl(file_url);
      toast.success('File uploaded! Extracting details...');

      // Auto-extract workbook metadata from the file
      const extracted = await api.integrations.Core.InvokeLLM({
        prompt: `Look at this workbook file and extract the following metadata. Return only what you can confidently identify from the cover page or content:
- week_module: The week number or title (e.g. "Week 2", "Term 1 Week 3")
- course_id: The course or class name if visible (e.g. "Grade 1 Life Skills")
- grade: One of: "Grade R", "Grade 1", "Grade 2", "Grade 3"
- subject: One of: "Life Skills", "Mathematics", "Home Language", "First Additional Language"
If you cannot determine a field, return an empty string for it.`,
        file_urls: [file_url],
        model: 'gemini_3_flash',
        response_json_schema: {
          type: "object",
          properties: {
            week_module: { type: "string" },
            course_id: { type: "string" },
            grade: { type: "string" },
            subject: { type: "string" },
          }
        }
      });

      setForm(prev => ({
        week_module: extracted.week_module || prev.week_module,
        course_id: extracted.course_id || prev.course_id,
        grade: extracted.grade || prev.grade,
        subject: extracted.subject || prev.subject,
      }));
      toast.success('Details auto-filled from workbook!');
      setStep(1);
    } catch (e) {
      toast.error('Upload failed. Please try again.');
    }
    setUploading(false);
  }, []);

  const handleDrop = (e) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files[0];
    if (dropped) handleFile(dropped);
  };

  const handleAnalyze = async () => {
    if (isCurriculum('CAPS') && !fileUrl) { 
      toast.error('Please upload a file first.'); 
      return; 
    }
    setAnalyzing(true);

    try {
      if (isCurriculum('CAPS')) {
        // CAPS workflow: single ATP file
        const record = await api.entities.WeeklyUpload.create({
          ...form,
          file_url: fileUrl,
          file_name: file?.name || 'workbook',
          status: 'analyzing',
          analysis_summary: '',
          generated_quizzes: [],
        });

        navigate(`/quiz-builder/weekly/${record.id}`);

        api.functions.invoke('analyzeWorkbook', {
          upload_id: record.id,
          file_url: fileUrl,
          form,
        }).catch((e) => console.error('analyzeWorkbook failed:', e));
      } else {
        // Cambridge/Special Needs workflow: multiple term planners
        const plannerFiles = Object.entries(termPlanners)
          .filter(([_, file]) => file !== null)
          .map(([term, file]) => ({ term: parseInt(term), url: file.url, name: file.name }));

        const record = await api.entities.WeeklyUpload.create({
          curriculum_type: curriculum,
          subject: form.subject,
          year_level: form.grade,
          status: 'analyzing',
          analysis_summary: '',
          planner_files: plannerFiles,
          generated_quizzes: [],
        });

        navigate(`/quiz-builder/weekly/${record.id}`);

        api.functions.invoke('analyzeTermPlanners', {
          upload_id: record.id,
          curriculum_type: curriculum,
          planner_files: plannerFiles,
          subject: form.subject,
          year_level: form.grade,
        }).catch((e) => console.error('analyzeTermPlanners failed:', e));
      }
    } catch (e) {
      console.error('Submit error:', e);
      toast.error('Failed to start processing. Please try again.');
      setAnalyzing(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{isCambridgeOrSpecial ? 'Term Planner Upload' : 'Weekly Workbook Upload'}</h1>
        <p className="text-muted-foreground mt-1">
          {isCambridgeOrSpecial 
            ? 'Upload your term planners and AI will generate multiple Canvas-ready quizzes automatically'
            : 'Upload your weekly workbook and AI will generate multiple Canvas-ready quizzes automatically'}
        </p>
      </div>

      {/* Progress Steps */}
      <div className="flex items-center gap-0">
        {STEPS.map((s, i) => (
          <div key={s}>
            <div className="flex flex-col items-center gap-1">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                i < step ? 'bg-primary text-primary-foreground' :
                i === step ? 'bg-secondary text-secondary-foreground ring-2 ring-primary' :
                'bg-muted text-muted-foreground'
              }`}>
                {i < step ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
              </div>
              <span className={`text-[10px] font-medium ${i === step ? 'text-primary' : 'text-muted-foreground'}`}>{s}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-0.5 mx-1 mb-4 ${i < step ? 'bg-primary' : 'bg-border'}`} />
            )}
          </div>
        ))}
      </div>

      {/* Step 0: Curriculum Selection */}
      {step === 0 && (
        <Card className="border-0 shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BookOpen className="w-5 h-5 text-primary" />
              Select Your Curriculum
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {['CAPS', 'Cambridge', 'Special Needs', 'Remedial'].map((cur) => (
                <button
                  key={cur}
                  onClick={() => setCurriculum(cur)}
                  className={`p-4 rounded-xl border-2 text-center transition-all ${
                    curriculum === cur
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <p className="font-semibold text-foreground">{cur}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {cur === 'CAPS' ? 'ATP-based' : 'Term Planner'}
                  </p>
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <Button
                onClick={() => setStep(1)}
                className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2 font-semibold"
              >
                Next: Upload <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 1: Upload */}
      {step === 1 && isCurriculum('CAPS') && (
        <Card className="border-0 shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Upload className="w-5 h-5 text-primary" />
              Upload Weekly Workbook
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors ${
                file ? 'border-primary bg-primary/5' : 'hover:border-primary/50'
              }`}
              onClick={() => !uploading && document.getElementById('wb-upload').click()}
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
            >
              {uploading ? (
                <div className="space-y-2">
                  <Loader2 className="w-10 h-10 mx-auto text-primary animate-spin" />
                  <p className="text-sm font-medium text-muted-foreground">
                    {fileUrl ? 'Reading workbook details...' : 'Uploading...'}
                  </p>
                  <p className="text-xs text-muted-foreground/60">
                    {fileUrl ? 'AI is extracting grade, subject & week info' : 'Please wait'}
                  </p>
                </div>
              ) : file && fileUrl ? (
                <div className="space-y-2">
                  <CheckCircle2 className="w-10 h-10 mx-auto text-primary" />
                  <p className="text-sm font-semibold text-primary">{file.name}</p>
                  <p className="text-xs text-muted-foreground">Ready to analyze</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <FileText className="w-10 h-10 mx-auto text-muted-foreground" />
                  <p className="text-sm font-semibold">Drop your workbook here or click to browse</p>
                  <p className="text-xs text-muted-foreground">PDF, PPTX, PNG, JPG — single weekly workbook file</p>
                </div>
              )}
              <input
                id="wb-upload"
                type="file"
                accept=".pdf,.pptx,.ppt,image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files[0])}
              />
            </div>
            <div className="flex justify-end">
              <Button
                disabled={!fileUrl || uploading}
                onClick={() => setStep(2)}
                className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2 font-semibold"
              >
                Next: Configure <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 1: Term Planner Upload (Cambridge/Special Needs) */}
      {step === 1 && isCambridgeOrSpecial && (
        <Card className="border-0 shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Upload className="w-5 h-5 text-primary" />
              Upload Term Planners
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((term) => (
                <div key={term} className="space-y-2">
                  <Label>Term {term} Planner {term !== 1 && term !== 2 && '(Optional)'}</Label>
                  <div
                    className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
                      termPlanners[term] ? 'border-primary bg-primary/5' : 'hover:border-primary/50'
                    }`}
                    onClick={() => !uploading && document.getElementById(`planner-${term}`).click()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleTermPlannerFile(term, e.dataTransfer.files[0]);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                  >
                    {uploading && termPlanners[term] ? (
                      <div className="space-y-1">
                        <Loader2 className="w-6 h-6 mx-auto text-primary animate-spin" />
                        <p className="text-xs text-muted-foreground">Uploading...</p>
                      </div>
                    ) : termPlanners[term] ? (
                      <div className="space-y-1">
                        <CheckCircle2 className="w-6 h-6 mx-auto text-primary" />
                        <p className="text-xs font-medium text-primary truncate">{termPlanners[term].name}</p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <FileText className="w-6 h-6 mx-auto text-muted-foreground" />
                        <p className="text-xs font-medium text-muted-foreground">Drop file</p>
                      </div>
                    )}
                    <input
                      id={`planner-${term}`}
                      type="file"
                      accept=".pdf,.docx,.xlsx"
                      className="hidden"
                      onChange={(e) => handleTermPlannerFile(term, e.target.files[0])}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(0)}>Back</Button>
              <Button
                disabled={!termPlanners[1] || uploading}
                onClick={() => setStep(2)}
                className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2 font-semibold"
              >
                Next: Configure <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Configure (Cambridge/Special Needs) */}
      {step === 2 && isCambridgeOrSpecial && (
        <Card className="border-0 shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BookOpen className="w-5 h-5 text-primary" />
              Term Planner Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label>Year Level *</Label>
              <Select value={form.grade} onValueChange={(v) => setForm(p => ({ ...p, grade: v }))}>
                <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
                <SelectContent>
                  {CAMBRIDGE_YEARS.map(yr => (
                    <SelectItem key={yr} value={yr}>{yr}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Subject *</Label>
              <Select value={form.subject} onValueChange={(v) => setForm(p => ({ ...p, subject: v }))}>
                <SelectTrigger><SelectValue placeholder="Select subject" /></SelectTrigger>
                <SelectContent>
                  {SUBJECTS.map(subj => (
                    <SelectItem key={subj} value={subj}>{subj}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="p-4 rounded-xl bg-secondary/10 border border-secondary/30 text-sm space-y-1">
              <p className="font-semibold text-foreground flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-secondary" />
                What happens next?
              </p>
              <p className="text-muted-foreground text-xs">
                Our AI will analyze your term planners, extract learning outcomes and topics, and generate
                Canvas-compatible quizzes — by week, term, or end-of-year comprehensive assessments.
              </p>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
              <Button
                disabled={!form.grade || !form.subject || analyzing}
                onClick={handleAnalyze}
                className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2 font-semibold"
              >
                {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {analyzing ? 'Starting...' : 'Analyze & Generate Quizzes'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Configure (CAPS) */}
      {step === 2 && isCurriculum('CAPS') && (
        <Card className="border-0 shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BookOpen className="w-5 h-5 text-primary" />
              Workbook Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="p-3 bg-primary/5 rounded-lg flex items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span className="text-primary font-medium truncate">{file?.name}</span>
              </div>
              {(form.grade || form.subject || form.week_module) && (
                <Badge className="bg-secondary text-secondary-foreground text-xs shrink-0 gap-1">
                  <Sparkles className="w-3 h-3" /> Auto-filled
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Week</Label>
                <Input
                  placeholder="e.g., Week 2"
                  value={form.week_module}
                  onChange={(e) => setForm(p => ({ ...p, week_module: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Course / Class Name</Label>
                <Input
                  placeholder="e.g., Grade 1 Life Skills"
                  value={form.course_id}
                  onChange={(e) => setForm(p => ({ ...p, course_id: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Grade Level *</Label>
                <Select value={form.grade} onValueChange={(v) => setForm(p => ({ ...p, grade: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select grade" /></SelectTrigger>
                  <SelectContent>
                    {CAPS_GRADES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Subject *</Label>
                <Select value={form.subject} onValueChange={(v) => setForm(p => ({ ...p, subject: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select subject" /></SelectTrigger>
                  <SelectContent>
                    {SUBJECTS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-secondary/10 border border-secondary/30 text-sm space-y-1">
              <p className="font-semibold text-foreground flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-secondary" />
                What happens next?
              </p>
              <p className="text-muted-foreground text-xs">
                Our AI will read your workbook, identify each day's activities, and generate multiple
                Canvas-compatible quizzes — one per activity — with questions, audio scripts, and feedback.
              </p>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
              <Button
                disabled={!form.grade || !form.subject || !form.week_module || analyzing}
                onClick={handleAnalyze}
                className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2 font-semibold"
              >
                {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {analyzing ? 'Starting...' : 'Analyze & Generate Quizzes'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}


    </div>
  );
}