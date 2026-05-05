import React, { useState } from 'react';
import CanvasPublishModal from '@/components/canvas/CanvasPublishModal';
import { Link, useParams } from 'react-router-dom';
import { api } from '@/api/apiClient';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Link as RouterLink } from 'react-router-dom';
import {
  ArrowLeft, Download, Copy, Check, Volume2, MousePointerClick,
  Layers, LayoutGrid, FileJson, ChevronDown, ChevronUp, BookOpen, Play, Send, Loader2, Sparkles, Image
} from 'lucide-react';
import { toast } from 'sonner';

const TYPE_CONFIG = {
  hot_spot: { label: 'Hot Spot', icon: MousePointerClick, color: 'bg-orange-100 text-orange-700' },
  categorization: { label: 'Categorization', icon: LayoutGrid, color: 'bg-purple-100 text-purple-700' },
  matching: { label: 'Matching', icon: Layers, color: 'bg-blue-100 text-blue-700' },
};

function QuestionCard({ question, index }) {
  const [open, setOpen] = useState(index === 0);
  const typeConf = TYPE_CONFIG[question.question_type] || { label: question.question_type, color: 'bg-muted text-muted-foreground' };

  return (
    <div className="border rounded-xl overflow-hidden">
      <button
        className="w-full flex items-center gap-3 p-4 text-left hover:bg-muted/30 transition-colors"
        onClick={() => setOpen(!open)}
      >
        <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center text-xs font-bold text-primary-foreground shrink-0">
          {index + 1}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{question.question_text}</p>
          <p className="text-xs text-muted-foreground">{question.question_name} · {question.asset_reference}</p>
        </div>
        <Badge className={typeConf.color + ' text-xs shrink-0'}>{typeConf.label}</Badge>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3 border-t bg-muted/10">
          {/* Audio Script (mandatory for Foundation Phase) */}
          {(question.audio_script || question.audio_prompt) && (
            <div className="flex items-start gap-2 p-3 bg-primary/5 rounded-lg mt-3">
              <Volume2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <div>
                <p className="text-[11px] font-semibold text-primary mb-0.5">🎤 TTS Audio Script (read aloud to learners):</p>
                <p className="text-sm text-muted-foreground italic">"{question.audio_script || question.audio_prompt}"</p>
              </div>
            </div>
          )}

          {/* Visual Assets */}
          {question.visual_assets && (
            <div className="p-3 bg-secondary/10 rounded-lg border border-secondary/20 space-y-1.5">
              <p className="text-[11px] font-semibold text-foreground">🖼️ Visual Assets:</p>
              {question.visual_assets.background && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Background:</span>
                  <code className="bg-muted px-1.5 py-0.5 rounded font-mono">{question.visual_assets.background}</code>
                </div>
              )}
              {question.visual_assets.draggable_items?.length > 0 && (
                <div className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground shrink-0">Draggable items:</span>
                  <div className="flex flex-wrap gap-1">
                    {question.visual_assets.draggable_items.map((item, i) => (
                      <code key={i} className="bg-muted px-1.5 py-0.5 rounded font-mono">{item}</code>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Categorization */}
          {question.question_type === 'categorization' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-3">
                {(question.categories || []).map((cat, i) => (
                  <div key={i} className="p-2 bg-secondary/20 rounded-lg text-center text-sm font-semibold border border-secondary/40">
                    {cat}
                    {question.correct_mapping && (
                      <div className="flex flex-wrap gap-1 mt-1.5 justify-center">
                        {Object.entries(question.correct_mapping)
                          .filter(([, v]) => v === cat)
                          .map(([item]) => (
                            <span key={item} className="px-1.5 py-0.5 bg-white rounded text-[10px] border font-normal">{item}</span>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {!question.correct_mapping && (
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {(question.items || []).map((item, i) => (
                    <span key={i} className="px-2.5 py-1 bg-muted rounded-full text-xs font-medium border">{item}</span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Matching */}
          {question.question_type === 'matching' && (question.matches || []).length > 0 && (
            <div className="space-y-1.5">
              {question.matches.map((m, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <span className="px-2 py-1 bg-muted rounded font-medium min-w-0 flex-1 text-center">{m.text}</span>
                  <span className="text-muted-foreground">→</span>
                  <span className="px-2 py-1 bg-secondary/30 rounded font-medium min-w-0 flex-1 text-center">{m.match_text}</span>
                </div>
              ))}
            </div>
          )}

          {/* Hot Spot */}
          {question.question_type === 'hot_spot' && (question.hot_spot_targets || question.hot_spots || []).length > 0 && (
            <div className="space-y-1.5">
              {(question.hot_spot_targets || question.hot_spots).map((s, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <div className="w-5 h-5 rounded-full bg-secondary flex items-center justify-center text-[10px] font-bold text-primary">{i + 1}</div>
                  <span className="font-medium">👁️ {s.label}</span>
                  <Badge variant="outline" className="text-[10px]">{s.shape || 'circle'} · ({s.x},{s.y})</Badge>
                </div>
              ))}
            </div>
          )}

          {/* Feedback */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t text-xs">
            {question.success_feedback && (
              <div className="p-2 bg-green-50 rounded-lg">
                <span className="font-medium text-green-700">✅ </span>
                <span className="text-green-700">{question.success_feedback}</span>
              </div>
            )}
            {question.try_again_feedback && (
              <div className="p-2 bg-amber-50 rounded-lg">
                <span className="font-medium text-amber-700">🔄 </span>
                <span className="text-amber-700">{question.try_again_feedback}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function QuizCard({ quiz, index, uploadId }) {
  return (
    <Card className="border shadow-sm">
      <CardHeader className="p-4 pb-3 bg-primary text-primary-foreground rounded-t-xl">
        <div className="flex items-center justify-between">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-base">{quiz.quiz_title}</CardTitle>
            <p className="text-primary-foreground/70 text-xs mt-0.5">{quiz.instructions}</p>
          </div>
          <div className="flex items-center gap-2 ml-2 shrink-0">
            <Badge className="bg-secondary text-secondary-foreground text-xs">
              {quiz.page_reference || quiz.day_label}
            </Badge>
            <RouterLink to={`/play/${uploadId}/${index}`}>
              <Button size="sm" className="bg-secondary text-secondary-foreground hover:bg-secondary/80 gap-1 font-bold h-8 px-3">
                <Play className="w-3 h-3" /> Play
              </Button>
            </RouterLink>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        {quiz.page_image_url ? (
          <img
            src={quiz.page_image_url}
            alt={quiz.quiz_title}
            className="w-full rounded-lg border object-cover max-h-48"
          />
        ) : (
          <div className="w-full h-24 rounded-lg border bg-muted/40 flex items-center justify-center text-xs text-muted-foreground gap-2">
            <Loader2 className="w-3 h-3 animate-spin" /> Generating page image…
          </div>
        )}
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span>{quiz.questions?.length || 0} questions</span>
          <span>·</span>
          <span>{(quiz.questions || []).reduce((s, q) => s + (q.points || 1), 0)} pts total</span>
          <span>·</span>
          <div className="flex gap-1">
            {[...new Set((quiz.questions || []).map(q => q.question_type))].map(t => {
              const conf = TYPE_CONFIG[t];
              return conf ? (
                <Badge key={t} className={conf.color + ' text-[10px]'}>{conf.label}</Badge>
              ) : null;
            })}
          </div>
        </div>
        <div className="space-y-2">
          {(quiz.questions || []).map((q, i) => (
            <QuestionCard key={i} question={q} index={i} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function WeeklyResults() {
  const { id } = useParams();
  const [copied, setCopied] = useState(false);
  const [showPublish, setShowPublish] = useState(false);

  const { data: upload, isLoading } = useQuery({
    queryKey: ['weekly', id],
    queryFn: async () => {
      const items = await api.entities.WeeklyUpload.filter({ id });
      return items[0];
    },
    enabled: !!id,
    // Poll every 4 seconds while analyzing or while images are still loading
    refetchInterval: (data) => {
      if (data?.status === 'analyzing') return 4000;
      // Keep polling after ready if any quiz is missing a page_image_url
      if (data?.status === 'ready') {
        const quizzes = data.generated_quizzes || [];
        const missingImages = quizzes.length > 0 && quizzes.some(q => !q.page_image_url);
        if (missingImages) return 5000;
      }
      return false;
    },
  });

  if (isLoading || !upload) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  // Show error state
  if (upload.status === 'error') {
    return (
      <div className="max-w-xl mx-auto space-y-6 py-12">
        <div className="flex items-center gap-3">
          <Link to="/quiz-builder/weekly-upload">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <h1 className="text-xl font-bold">Processing Failed</h1>
        </div>
        <Card className="border-destructive shadow-md">
          <CardContent className="py-10 text-center space-y-4">
            <p className="text-4xl">⚠️</p>
            <p className="font-semibold text-lg">Something went wrong</p>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">{upload.analysis_summary}</p>
            <Link to="/quiz-builder/weekly-upload">
              <Button className="mt-2 gap-2">
                <ArrowLeft className="w-4 h-4" /> Try Again
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Show processing screen while background job runs
  if (upload.status === 'analyzing') {
    const steps = [
      'Reading workbook content',
      'Identifying daily activities',
      'Generating quiz questions & audio prompts',
      'Generating page images for Canvas',
      'Validating quiz data',
    ];
    return (
      <div className="max-w-xl mx-auto space-y-8 py-12">
        <div className="flex items-center gap-3">
          <Link to="/quiz-builder">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold">{upload.week_module}</h1>
            <p className="text-sm text-muted-foreground">{upload.grade} · {upload.subject}</p>
          </div>
        </div>

        <Card className="border-0 shadow-md">
          <CardContent className="py-14 text-center space-y-6">
            <div className="relative w-20 h-20 mx-auto">
              <div className="absolute inset-0 rounded-full bg-secondary/30 animate-ping" />
              <div className="relative w-20 h-20 rounded-full bg-secondary/20 flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-primary animate-pulse" />
              </div>
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold">AI is generating your quizzes…</h2>
              <p className="text-muted-foreground text-sm max-w-sm mx-auto">
                This runs in the background. You can safely leave and come back — this page will update automatically when done.
              </p>
            </div>
            <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
              {steps.map((s) => (
                <div key={s} className="flex items-center gap-2">
                  <Loader2 className="w-3 h-3 animate-spin text-primary" />
                  <span>{s}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground/60">Checking for updates every 5 seconds…</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const quizzes = upload.generated_quizzes || [];

  const fullJson = {
    phase: "Foundation",
    course_id: upload.course_id || `${upload.grade} ${upload.subject}`,
    week_module: upload.week_module,
    grade: upload.grade,
    subject: upload.subject,
    branding_colors: { primary: "#002d72", accent: "#ffde59" },
    analysis_summary: upload.analysis_summary,
    quizzes,
  };

  const jsonString = JSON.stringify(fullJson, null, 2);

  const copyJson = async () => {
    await navigator.clipboard.writeText(jsonString);
    setCopied(true);
    toast.success('JSON copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadJson = () => {
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${upload.week_module?.replace(/\s/g, '_') || 'week'}_quizzes.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('JSON file downloaded!');
  };

  return (
    <div className="space-y-6">
      {showPublish && <CanvasPublishModal uploadData={upload} onClose={() => setShowPublish(false)} />}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/quiz-builder">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{upload.week_module}</h1>
            <p className="text-sm text-muted-foreground">
              {upload.grade} · {upload.subject} · {upload.course_id}
            </p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={copyJson} className="gap-2">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            Copy JSON
          </Button>
          <Button variant="outline" onClick={downloadJson} className="gap-2">
            <Download className="w-4 h-4" />
            Download JSON
          </Button>
          <Button onClick={() => setShowPublish(true)} className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2 font-semibold">
            <Send className="w-4 h-4" />
            Publish to Canvas
          </Button>
        </div>
      </div>

      {/* Summary */}
      {upload.analysis_summary && (
        <div className="p-4 bg-primary/5 rounded-xl text-sm text-muted-foreground border border-primary/10 flex items-start gap-3">
          <BookOpen className="w-5 h-5 text-primary mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold text-foreground mb-0.5">Workbook Analysis</p>
            <p>{upload.analysis_summary}</p>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Quizzes Generated', value: quizzes.length },
          { label: 'Total Questions', value: quizzes.reduce((s, q) => s + (q.questions?.length || 0), 0) },
          { label: 'Total Points', value: quizzes.reduce((s, q) => s + (q.questions || []).reduce((ss, qq) => ss + (qq.points || 1), 0), 0) },
        ].map((stat) => (
          <Card key={stat.label} className="border-0 shadow-sm text-center">
            <CardContent className="p-4">
              <p className="text-3xl font-bold text-primary">{stat.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs: visual vs raw json */}
      <Tabs defaultValue="quizzes">
        <TabsList>
          <TabsTrigger value="quizzes">📋 Quiz Preview</TabsTrigger>
          <TabsTrigger value="json">
            <FileJson className="w-3.5 h-3.5 mr-1.5" />
            Raw JSON Export
          </TabsTrigger>
        </TabsList>

        <TabsContent value="quizzes" className="mt-4 space-y-4">
          {quizzes.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground text-sm">
              No quizzes found. Try re-analyzing the workbook.
            </div>
          ) : (
            quizzes.map((quiz, i) => (
              <QuizCard key={i} quiz={quiz} index={i} uploadId={id} />
            ))
          )}
        </TabsContent>

        <TabsContent value="json" className="mt-4">
          <Card className="border-0 shadow-sm">
            <CardHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FileJson className="w-4 h-4 text-primary" />
                  Canvas API — Nested Quiz JSON
                </CardTitle>
                <Badge variant="outline" className="text-xs">POST to Canvas API</Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Loop through <code className="bg-muted px-1 rounded">quizzes[]</code> and POST each to{' '}
                <code className="bg-muted px-1 rounded">/api/v1/courses/:id/quizzes</code>
              </p>
            </CardHeader>
            <CardContent className="p-4 pt-2">
              <pre className="bg-muted rounded-xl p-4 text-xs overflow-auto max-h-[600px] font-mono leading-relaxed">
                {jsonString}
              </pre>
              <div className="flex gap-2 mt-3">
                <Button size="sm" variant="outline" onClick={copyJson} className="gap-1.5 text-xs">
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy
                </Button>
                <Button size="sm" variant="outline" onClick={downloadJson} className="gap-1.5 text-xs">
                  <Download className="w-3.5 h-3.5" />
                  Download
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}