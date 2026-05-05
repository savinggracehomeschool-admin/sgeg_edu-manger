import React from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Upload, PlusCircle, BookOpen, Trash2, Eye, Download,
  GraduationCap, FileText, ArrowRight, Sparkles, Calendar
} from 'lucide-react';
import { format } from 'date-fns';

const statusColors = {
  draft: 'bg-muted text-muted-foreground',
  ready: 'bg-green-100 text-green-700',
  exported: 'bg-blue-100 text-blue-700',
  analyzing: 'bg-yellow-100 text-yellow-700',
  uploading: 'bg-muted text-muted-foreground',
};

export default function Dashboard() {
  const queryClient = useQueryClient();

  const { data: uploads = [], isLoading: uploadsLoading } = useQuery({
    queryKey: ['weekly-uploads'],
    queryFn: () => api.entities.WeeklyUpload.list('-created_date'),
  });

  const { data: quizzes = [], isLoading: quizzesLoading } = useQuery({
    queryKey: ['quizzes'],
    queryFn: () => api.entities.Quiz.list('-created_date'),
  });

  const deleteUploadMutation = useMutation({
    mutationFn: (id) => api.entities.WeeklyUpload.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['weekly-uploads'] }),
  });

  const deleteQuizMutation = useMutation({
    mutationFn: (id) => api.entities.Quiz.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['quizzes'] }),
  });

  const isLoading = uploadsLoading || quizzesLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const totalQuestions = uploads.reduce((s, u) =>
    s + (u.generated_quizzes || []).reduce((ss, q) => ss + (q.questions?.length || 0), 0), 0
  );

  return (
    <div className="space-y-8">
      {/* Hero CTA */}
      <div className="rounded-2xl bg-primary p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-md">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-secondary" />
            <span className="text-secondary font-semibold text-sm">AI-Powered</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-primary-foreground tracking-tight">
            Upload a Weekly Workbook
          </h1>
          <p className="text-primary-foreground/70 text-sm max-w-md">
            Drop in your weekly CAPS workbook and AI will automatically generate
            multiple Canvas-compatible quizzes — one per day or activity.
          </p>
        </div>
        <Link to="/quiz-builder/weekly-upload" className="shrink-0">
          <Button className="bg-secondary text-secondary-foreground hover:bg-secondary/90 font-bold gap-2 shadow-lg h-12 px-6 text-base">
            <Upload className="w-5 h-5" />
            Upload Workbook
          </Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Weekly Uploads', value: uploads.length, icon: Upload },
          { label: 'Quiz Batches', value: uploads.reduce((s, u) => s + (u.generated_quizzes?.length || 0), 0), icon: BookOpen },
          { label: 'Total Questions', value: totalQuestions, icon: GraduationCap },
          { label: 'Single Quizzes', value: quizzes.length, icon: FileText },
        ].map((stat) => (
          <Card key={stat.label} className="border-0 shadow-sm">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <stat.icon className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                <p className="text-xs text-muted-foreground">{stat.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Weekly Uploads */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Calendar className="w-5 h-5 text-primary" />
            Weekly Workbook Uploads
          </h2>
          <Link to="/quiz-builder/weekly-upload">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <Upload className="w-3.5 h-3.5" />
              New Upload
            </Button>
          </Link>
        </div>

        {uploads.length === 0 ? (
          <Card className="border-dashed border-2 shadow-none">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-14 h-14 rounded-2xl bg-secondary/30 flex items-center justify-center mb-4">
                <Upload className="w-7 h-7 text-primary" />
              </div>
              <h3 className="font-semibold mb-1">No weekly uploads yet</h3>
              <p className="text-muted-foreground text-sm mb-5 max-w-xs">
                Upload your first weekly workbook to auto-generate a full week of quizzes
              </p>
              <Link to="/quiz-builder/weekly-upload">
                <Button className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2">
                  <Upload className="w-4 h-4" />
                  Upload Workbook
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {uploads.map((upload) => {
              const quizCount = upload.generated_quizzes?.length || 0;
              const qCount = (upload.generated_quizzes || []).reduce((s, q) => s + (q.questions?.length || 0), 0);
              return (
                <Card key={upload.id} className="border-0 shadow-sm hover:shadow-md transition-shadow">
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-bold text-foreground">{upload.week_module}</h3>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <Badge variant="outline" className="text-xs">{upload.grade}</Badge>
                          <Badge variant="outline" className="text-xs">{upload.subject}</Badge>
                        </div>
                      </div>
                      <Badge className={statusColors[upload.status || 'ready'] + ' text-xs shrink-0'}>
                        {upload.status || 'ready'}
                      </Badge>
                    </div>

                    {upload.analysis_summary && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{upload.analysis_summary}</p>
                    )}

                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="font-semibold text-primary">{quizCount} quizzes</span>
                      <span>·</span>
                      <span>{qCount} questions</span>
                      {upload.created_date && (
                        <>
                          <span>·</span>
                          <span>{format(new Date(upload.created_date), 'MMM d')}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t">
                      <Link to={`/weekly/${upload.id}`}>
                        <Button size="sm" variant="outline" className="gap-1.5 text-xs h-8">
                          <Eye className="w-3.5 h-3.5" />
                          View & Export
                        </Button>
                      </Link>
                      <Button
                        size="sm" variant="ghost"
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        onClick={() => deleteUploadMutation.mutate(upload.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Single Quizzes */}
      {quizzes.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-primary" />
              Single Quizzes
            </h2>
            <Link to="/quiz-builder/create">
              <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                <PlusCircle className="w-3.5 h-3.5" />
                New Quiz
              </Button>
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {quizzes.map((quiz) => (
              <Card key={quiz.id} className="border-0 shadow-sm hover:shadow-md transition-shadow">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="space-y-1 flex-1 min-w-0">
                      <h3 className="font-semibold text-foreground truncate">{quiz.title}</h3>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-xs">{quiz.grade}</Badge>
                        <Badge variant="outline" className="text-xs">{quiz.subject}</Badge>
                      </div>
                    </div>
                    <Badge className={statusColors[quiz.status || 'draft'] + ' text-xs'}>
                      {quiz.status || 'draft'}
                    </Badge>
                  </div>
                  {quiz.learning_goal && (
                    <p className="text-sm text-muted-foreground line-clamp-2">{quiz.learning_goal}</p>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t">
                    <span className="text-xs text-muted-foreground">
                      {quiz.questions?.length || 0} questions
                      {quiz.created_date && ` · ${format(new Date(quiz.created_date), 'MMM d')}`}
                    </span>
                    <div className="flex gap-1">
                      <Link to={`/quiz/${quiz.id}`}>
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                          <Eye className="w-4 h-4" />
                        </Button>
                      </Link>
                      <Button
                        size="sm" variant="ghost"
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        onClick={() => deleteQuizMutation.mutate(quiz.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}