import React from 'react';
import { api } from '@/api/apiClient';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, FileText, HelpCircle, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import EmptyState from '../components/shared/EmptyState';

const assignmentStatusColors = {
  pending: 'bg-amber-100 text-amber-700',
  submitted: 'bg-blue-100 text-blue-700',
  graded: 'bg-emerald-100 text-emerald-700',
  late: 'bg-orange-100 text-orange-700',
  missing: 'bg-red-100 text-red-700'
};

const quizStatusColors = {
  not_started: 'bg-slate-100 text-slate-600',
  in_progress: 'bg-amber-100 text-amber-700',
  completed: 'bg-emerald-100 text-emerald-700'
};

export default function EnrollmentDetail() {
  const { id: studentId, enrollmentId } = useParams();
  const navigate = useNavigate();

  const { data: enrollment, isLoading: loadingEnrollment } = useQuery({
    queryKey: ['enrollment', enrollmentId],
    queryFn: async () => {
      const list = await api.entities.Enrollment.filter({ id: enrollmentId });
      return list[0];
    },
    enabled: !!enrollmentId
  });

  const { data: student } = useQuery({
    queryKey: ['student', studentId],
    queryFn: async () => {
      const list = await api.entities.Student.filter({ id: studentId });
      return list[0];
    },
    enabled: !!studentId
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ['assignments', enrollmentId],
    queryFn: () => api.entities.Assignment.filter({ enrollment_id: enrollmentId }),
    enabled: !!enrollmentId
  });

  const { data: quizzes = [] } = useQuery({
    queryKey: ['quizzes', enrollmentId],
    queryFn: () => api.entities.Quiz.filter({ enrollment_id: enrollmentId }),
    enabled: !!enrollmentId
  });

  if (loadingEnrollment) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!enrollment) return <EmptyState title="Enrollment not found" />;

  const avgAssignmentScore = assignments.filter(a => a.score != null).length > 0
    ? Math.round(assignments.filter(a => a.score != null).reduce((s, a) => s + (a.score / (a.max_score || 100)) * 100, 0) / assignments.filter(a => a.score != null).length)
    : null;

  const avgQuizScore = quizzes.filter(q => q.score != null).length > 0
    ? Math.round(quizzes.filter(q => q.score != null).reduce((s, q) => s + (q.score / (q.max_score || 100)) * 100, 0) / quizzes.filter(q => q.score != null).length)
    : null;

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate(`/students/${studentId}`)} className="mb-6 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to {student?.full_name || 'Student'}
      </Button>

      {/* Course Header */}
      <div className="bg-card rounded-2xl border border-border p-6 mb-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6 text-primary" />
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-bold">{enrollment.course_title}</h1>
            <p className="text-sm text-muted-foreground mt-1">Student: {enrollment.student_name}</p>
            <div className="flex flex-wrap gap-3 mt-3">
              <Badge className={cn("text-xs", enrollment.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700')}>
                {enrollment.status?.replace('_', ' ')}
              </Badge>
              <Badge className="text-xs bg-slate-100 text-slate-700">Grade: {enrollment.grade || 'N/A'}</Badge>
            </div>
          </div>
        </div>
      </div>

      {/* Progress Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <Card className="rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-3">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium">Overall Progress</span>
            </div>
            <p className="text-3xl font-bold">{enrollment.progress_percent || 0}%</p>
            <Progress value={enrollment.progress_percent || 0} className="h-2 mt-3" />
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-3">
              <FileText className="w-4 h-4 text-accent" />
              <span className="text-sm font-medium">Avg. Assignment Score</span>
            </div>
            <p className="text-3xl font-bold">{avgAssignmentScore != null ? `${avgAssignmentScore}%` : '—'}</p>
            <p className="text-xs text-muted-foreground mt-2">{assignments.length} assignment{assignments.length !== 1 ? 's' : ''}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-3">
              <HelpCircle className="w-4 h-4 text-amber-500" />
              <span className="text-sm font-medium">Avg. Quiz Score</span>
            </div>
            <p className="text-3xl font-bold">{avgQuizScore != null ? `${avgQuizScore}%` : '—'}</p>
            <p className="text-xs text-muted-foreground mt-2">{quizzes.length} quiz{quizzes.length !== 1 ? 'zes' : ''}</p>
          </CardContent>
        </Card>
      </div>

      {/* Assignments Table */}
      <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <FileText className="w-4 h-4 text-primary" /> Assignments
      </h2>
      {assignments.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-8 text-center text-sm text-muted-foreground mb-8">No assignments yet.</div>
      ) : (
        <div className="bg-card rounded-2xl border border-border overflow-hidden mb-8">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Title</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Score</TableHead>
                <TableHead className="hidden md:table-cell">Feedback</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.map(a => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium text-sm">{a.title}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{a.due_date ? format(new Date(a.due_date), 'MMM d, yyyy') : '—'}</TableCell>
                  <TableCell><Badge className={cn("text-xs", assignmentStatusColors[a.status])}>{a.status}</Badge></TableCell>
                  <TableCell className="text-sm font-medium">{a.score != null ? `${a.score}/${a.max_score || 100}` : '—'}</TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-muted-foreground max-w-xs truncate">{a.feedback || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Quizzes Table */}
      <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <HelpCircle className="w-4 h-4 text-amber-500" /> Quizzes
      </h2>
      {quizzes.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-8 text-center text-sm text-muted-foreground">No quizzes yet.</div>
      ) : (
        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Title</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Score</TableHead>
                <TableHead className="hidden md:table-cell">Completed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quizzes.map(q => (
                <TableRow key={q.id}>
                  <TableCell className="font-medium text-sm">{q.title}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{q.due_date ? format(new Date(q.due_date), 'MMM d, yyyy') : '—'}</TableCell>
                  <TableCell><Badge className={cn("text-xs", quizStatusColors[q.status])}>{q.status?.replace('_', ' ')}</Badge></TableCell>
                  <TableCell className="text-sm font-medium">{q.score != null ? `${q.score}/${q.max_score || 100}` : '—'}</TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-muted-foreground">{q.completed_date ? format(new Date(q.completed_date), 'MMM d, yyyy') : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}