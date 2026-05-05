import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/apiClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ArrowRight, BookOpen, Upload, Sparkles, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

export default function CreateQuiz() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [workbookFile, setWorkbookFile] = useState(null);
  const [workbookUrl, setWorkbookUrl] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [autoFilled, setAutoFilled] = useState(false);
  const [form, setForm] = useState({
    title: '',
    grade: '',
    subject: '',
    learning_goal: '',
    workbook_page: '',
  });

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleWorkbookUpload = async (file) => {
    if (!file) return;
    setWorkbookFile(file);
    setExtracting(true);
    try {
      const { file_url } = await api.integrations.Core.UploadFile({ file });
      setWorkbookUrl(file_url);

      const extracted = await api.integrations.Core.InvokeLLM({
        prompt: `Analyze this workbook page/file and extract quiz metadata. Return:
- title: A short descriptive quiz title based on the main topic/activity (e.g. "Kitchen Safety Quiz")
- grade: One of: "Grade R", "Grade 1", "Grade 2", "Grade 3" — infer from content difficulty
- subject: One of: "Life Skills", "Mathematics", "Home Language", "First Additional Language"
- learning_goal: A one-sentence learning objective (e.g. "Identify loud vs. soft sounds")
- workbook_page: Page number or topic reference if visible (e.g. "Page 12 - Kitchen Safety")
Return empty string for fields you cannot determine.`,
        file_urls: [file_url],
        response_json_schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            grade: { type: "string" },
            subject: { type: "string" },
            learning_goal: { type: "string" },
            workbook_page: { type: "string" },
          }
        }
      });

      setForm(prev => ({
        title: extracted.title || prev.title,
        grade: extracted.grade || prev.grade,
        subject: extracted.subject || prev.subject,
        learning_goal: extracted.learning_goal || prev.learning_goal,
        workbook_page: extracted.workbook_page || prev.workbook_page,
      }));
      setAutoFilled(true);
      toast.success('Quiz details auto-filled from workbook!');
    } catch (e) {
      toast.error('Could not read workbook. Please fill in details manually.');
    }
    setExtracting(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    let workbook_image_url = '';
    if (imageFile) {
      const { file_url } = await api.integrations.Core.UploadFile({ file: imageFile });
      workbook_image_url = file_url;
    }

    const quiz = await api.entities.Quiz.create({
      ...form,
      workbook_image_url,
      status: 'draft',
      questions: [],
    });

    navigate(`/quiz-builder/edit/${quiz.id}`);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Create New Quiz</h1>
        <p className="text-muted-foreground mt-1">Set up your quiz details and upload the workbook page</p>
      </div>

      <form onSubmit={handleSubmit}>
        {/* Workbook Upload for Auto-fill */}
        <Card className="border-0 shadow-md mb-5">
          <CardContent className="pt-5 pb-4">
            <div
              className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                workbookFile ? 'border-primary bg-primary/5' : 'hover:border-primary/50'
              }`}
              onClick={() => !extracting && document.getElementById('workbook-upload').click()}
              onDrop={(e) => { e.preventDefault(); handleWorkbookUpload(e.dataTransfer.files[0]); }}
              onDragOver={(e) => e.preventDefault()}
            >
              {extracting ? (
                <div className="space-y-1">
                  <Loader2 className="w-8 h-8 mx-auto text-primary animate-spin" />
                  <p className="text-sm font-medium text-muted-foreground">Reading workbook & auto-filling details...</p>
                </div>
              ) : workbookFile ? (
                <div className="flex items-center justify-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-primary" />
                  <span className="text-sm font-medium text-primary truncate">{workbookFile.name}</span>
                  {autoFilled && <Badge className="bg-secondary text-secondary-foreground gap-1 text-xs"><Sparkles className="w-3 h-3" />Auto-filled</Badge>}
                </div>
              ) : (
                <div className="space-y-1">
                  <Sparkles className="w-8 h-8 mx-auto text-muted-foreground" />
                  <p className="text-sm font-semibold">Upload workbook to auto-fill quiz details</p>
                  <p className="text-xs text-muted-foreground/60">PDF, PPTX, PNG, JPG — AI will extract title, grade, subject & more</p>
                </div>
              )}
              <input
                id="workbook-upload"
                type="file"
                accept=".pdf,.pptx,.ppt,image/*"
                className="hidden"
                onChange={(e) => handleWorkbookUpload(e.target.files[0])}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-lg">
              <BookOpen className="w-5 h-5 text-primary" />
              Quiz Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="title">Quiz Title *</Label>
              <Input
                id="title"
                placeholder="e.g., Safety in the Kitchen"
                value={form.title}
                onChange={(e) => handleChange('title', e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Grade Level *</Label>
                <Select value={form.grade} onValueChange={(v) => handleChange('grade', v)} required>
                  <SelectTrigger>
                    <SelectValue placeholder="Select grade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Grade R">Grade R</SelectItem>
                    <SelectItem value="Grade 1">Grade 1</SelectItem>
                    <SelectItem value="Grade 2">Grade 2</SelectItem>
                    <SelectItem value="Grade 3">Grade 3</SelectItem>
                    <SelectItem value="Grade 4">Grade 4</SelectItem>
                    <SelectItem value="Grade 5">Grade 5</SelectItem>
                    <SelectItem value="Grade 6">Grade 6</SelectItem>
                    <SelectItem value="Grade 7">Grade 7</SelectItem>
                    <SelectItem value="Grade 8">Grade 8</SelectItem>
                    <SelectItem value="Grade 9">Grade 9</SelectItem>
                    <SelectItem value="Grade 10">Grade 10</SelectItem>
                    <SelectItem value="Grade 11">Grade 11</SelectItem>
                    <SelectItem value="Grade 12">Grade 12</SelectItem>
                    <SelectItem value="Year 7">Year 7</SelectItem>
                    <SelectItem value="Year 8">Year 8</SelectItem>
                    <SelectItem value="Year 9">Year 9</SelectItem>
                    <SelectItem value="Year 10">Year 10</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Subject *</Label>
                <Select value={form.subject} onValueChange={(v) => handleChange('subject', v)} required>
                  <SelectTrigger>
                    <SelectValue placeholder="Select subject" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Life Skills">Life Skills</SelectItem>
                    <SelectItem value="Mathematics">Mathematics</SelectItem>
                    <SelectItem value="Home Language">Home Language</SelectItem>
                    <SelectItem value="First Additional Language">First Additional Language (FAL)</SelectItem>
                    <SelectItem value="English">English</SelectItem>
                    <SelectItem value="Afrikaans">Afrikaans</SelectItem>
                    <SelectItem value="Natural Sciences">Natural Sciences</SelectItem>
                    <SelectItem value="Social Sciences">Social Sciences</SelectItem>
                    <SelectItem value="Technology">Technology</SelectItem>
                    <SelectItem value="Business Studies">Business Studies</SelectItem>
                    <SelectItem value="Entrepreneurship">Entrepreneurship</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="learning_goal">Learning Goal</Label>
              <Textarea
                id="learning_goal"
                placeholder="e.g., Identify loud vs. soft sounds"
                value={form.learning_goal}
                onChange={(e) => handleChange('learning_goal', e.target.value)}
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="workbook_page">Workbook Page / Topic Reference</Label>
              <Input
                id="workbook_page"
                placeholder="e.g., Page 12 - Kitchen Safety"
                value={form.workbook_page}
                onChange={(e) => handleChange('workbook_page', e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Workbook Page Image</Label>
              <div
                className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => document.getElementById('image-upload').click()}
              >
                <Upload className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
                <p className="text-sm font-medium text-muted-foreground">
                  {imageFile ? imageFile.name : 'Click to upload workbook page image'}
                </p>
                <p className="text-xs text-muted-foreground/60 mt-1">PNG, JPG up to 10MB</p>
                <input
                  id="image-upload"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setImageFile(e.target.files[0])}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end mt-6">
          <Button
            type="submit"
            disabled={!form.title || !form.grade || !form.subject || saving}
            className="bg-secondary text-secondary-foreground hover:bg-secondary/90 font-semibold gap-2 shadow-md px-6"
          >
            {saving ? 'Creating...' : 'Continue to Questions'}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}