import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { ArrowLeft, FileText, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import EmptyState from '../components/shared/EmptyState';

const statusConfig = {
  graded:    { label: 'Graded',                 class: 'bg-emerald-100 text-emerald-700', icon: CheckCircle2 },
  submitted: { label: 'Submitted (Not Graded)', class: 'bg-blue-100 text-blue-700',       icon: FileText },
  late:      { label: 'Late',                   class: 'bg-orange-100 text-orange-700',   icon: Clock },
  missing:   { label: 'Missing',                class: 'bg-red-100 text-red-700',         icon: XCircle },
};

function SummaryCard({ icon: Icon, label, count, colorClass }) {
  return (
    <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3">
      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", colorClass)}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-2xl font-bold">{count}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export default function StudentCourseDetail() {
  const { studentId, courseId } = useParams();
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.search);
  const courseName = params.get('name') || 'Course';
  const studentName = params.get('student') || 'Student';
  const highlight = params.get('highlight') || null;

  const { data, isLoading, error } = useQuery({
    queryKey: ['student-course-assignments', studentId, courseId],
    queryFn: async () => {
      const res = await api.functions.invoke('getCanvasStudentCourseAssignments', {
        student_id: studentId,
        course_id: courseId,
      });
      return res.data;
    },
    enabled: !!studentId && !!courseId
  });

  const assignments = data?.assignments || [];
  const summary = data?.summary || {};

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate(-1)} className="mb-4 -ml-2 text-muted-foreground">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back
      </Button>

      <div className="mb-6">
        <h1 className="text-2xl font-bold">{courseName}</h1>
        <p className="text-sm text-muted-foreground mt-1">Assignment overview for {studentName}</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        <SummaryCard icon={CheckCircle2} label="Graded"                 count={summary.graded || 0}    colorClass="bg-emerald-100 text-emerald-600" />
        <SummaryCard icon={FileText}     label="Submitted (Not Graded)" count={summary.submitted || 0} colorClass="bg-blue-100 text-blue-600" />
        <SummaryCard icon={Clock}        label="Late"                   count={summary.late || 0}      colorClass="bg-orange-100 text-orange-600" />
        <SummaryCard icon={XCircle}      label="Missing"                count={summary.missing || 0}   colorClass="bg-red-100 text-red-600" />
      </div>

      {/* Assignments Table */}
      {isLoading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
        </div>
      ) : error ? (
        <EmptyState title="Could not load assignments" description={error.message} icon={FileText} />
      ) : assignments.length === 0 ? (
        <EmptyState title="No assignments" description="No assignments found for this course." icon={FileText} />
      ) : (
        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Assignment</TableHead>
                <TableHead className="hidden sm:table-cell">Due Date</TableHead>
                <TableHead className="hidden md:table-cell">Submitted</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.map(a => {
                const cfg = statusConfig[a.status] || statusConfig.missing;
                const StatusIcon = cfg.icon;
                return (
                  <TableRow key={a.id} className={highlight && a.title === highlight ? 'bg-yellow-50 border-l-4 border-yellow-400' : ''}>
                    <TableCell className="font-medium text-sm">{a.title}</TableCell>
                    <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                      {a.due_date ? format(new Date(a.due_date), 'MMM d, yyyy') : '—'}
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                      {a.submitted_at ? (
                        <span className={a.status === 'late' ? 'text-orange-600 font-medium' : ''}>
                          {format(new Date(a.submitted_at), 'MMM d, yyyy')}
                          {a.status === 'late' && ' (late)'}
                        </span>
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge className={cn("text-xs flex items-center gap-1 w-fit", cfg.class)}>
                        <StatusIcon className="w-3 h-3" />
                        {cfg.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-sm font-medium">
                      {a.score != null && a.points_possible != null
                        ? `${a.score} / ${a.points_possible}`
                        : a.score != null ? a.score : '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}