import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { BookOpen, ChevronRight } from 'lucide-react';

const statusColors = {
  enrolled: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-amber-100 text-amber-700',
  completed: 'bg-emerald-100 text-emerald-700',
  dropped: 'bg-red-100 text-red-700'
};

const gradeColors = {
  A: 'bg-emerald-100 text-emerald-700',
  B: 'bg-blue-100 text-blue-700',
  C: 'bg-amber-100 text-amber-700',
  D: 'bg-orange-100 text-orange-700',
  F: 'bg-red-100 text-red-700',
  'N/A': 'bg-slate-100 text-slate-600'
};

export default function EnrollmentCourseCard({ enrollment, onClick }) {
  return (
    <div
      onClick={onClick}
      className="bg-card border border-border rounded-2xl p-5 hover:shadow-md hover:border-primary/30 transition-all cursor-pointer group"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-sm">{enrollment.course_title || 'Untitled Course'}</h3>
            <Badge className={cn("text-xs mt-1", statusColors[enrollment.status])}>{enrollment.status?.replace('_', ' ')}</Badge>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
      </div>

      <div className="space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-muted-foreground">Progress</span>
            <span className="font-medium">{enrollment.progress_percent || 0}%</span>
          </div>
          <Progress value={enrollment.progress_percent || 0} className="h-2" />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Grade</span>
          <Badge className={cn("text-xs", gradeColors[enrollment.grade || 'N/A'])}>{enrollment.grade || 'N/A'}</Badge>
        </div>
      </div>
    </div>
  );
}