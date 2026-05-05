import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, FileText, AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { format, formatDistanceToNow } from 'date-fns';

const statusConfig = {
  active: { label: 'Active', className: 'bg-emerald-100 text-emerald-700' },
  completed: { label: 'Completed', className: 'bg-slate-100 text-slate-600' },
  archived: { label: 'Archived', className: 'bg-slate-100 text-slate-500' },
};

export default function StaffCourseRow({ course }) {
  const [showChanges, setShowChanges] = useState(false);
  const hasChanges = course.recent_changes.length > 0;
  const status = statusConfig[course.status] || statusConfig.archived;

  return (
    <div className="px-5 py-3.5">
      <div className="flex items-start gap-3">
        {/* Course info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-medium">{course.title}</p>
            <Badge className={cn('text-xs px-1.5 py-0', status.className)}>{status.label}</Badge>
            {course.term && (
              <Badge variant="outline" className="text-xs px-1.5 py-0 text-muted-foreground">{course.term.name}</Badge>
            )}
          </div>
          <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
            <span>{course.course_code}</span>
            <span>·</span>
            <span>{course.total_assignments} assignment{course.total_assignments !== 1 ? 's' : ''}</span>
            {course.start_date && (
              <>
                <span>·</span>
                <span>{course.start_date}{course.end_date ? ` → ${course.end_date}` : ''}</span>
              </>
            )}
          </div>
        </div>

        {/* Recent changes badge + toggle */}
        {hasChanges && (
          <button
            onClick={() => setShowChanges(p => !p)}
            className="flex items-center gap-1.5 text-xs text-amber-600 font-medium bg-amber-50 hover:bg-amber-100 transition-colors px-2.5 py-1 rounded-lg shrink-0"
          >
            <Clock className="w-3.5 h-3.5" />
            {course.recent_changes.length} change{course.recent_changes.length !== 1 ? 's' : ''}
            {showChanges ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>

      {/* Recent changes list */}
      {showChanges && hasChanges && (
        <div className="mt-3 space-y-2 pl-2">
          {course.recent_changes.map(change => {
            const isNew = change.created_at && change.updated_at &&
              new Date(change.updated_at).getTime() - new Date(change.created_at).getTime() < 60000;
            const changeDate = new Date(change.updated_at || change.created_at);
            return (
              <div key={change.id} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-muted/40">
                <div className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5',
                  isNew ? 'bg-emerald-100 text-emerald-600' : 'bg-blue-50 text-blue-500'
                )}>
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs font-medium">{change.title}</p>
                    <Badge className={cn(
                      'text-xs px-1.5 py-0',
                      isNew ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                    )}>
                      {isNew ? 'New' : 'Updated'}
                    </Badge>
                    {!change.published && (
                      <Badge className="bg-slate-100 text-slate-500 text-xs px-1.5 py-0">Draft</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                    <span>{formatDistanceToNow(changeDate, { addSuffix: true })}</span>
                    {change.due_date && (
                      <>
                        <span>·</span>
                        <span>Due: {format(new Date(change.due_date), 'MMM d, yyyy')}</span>
                      </>
                    )}
                    {change.points_possible != null && (
                      <>
                        <span>·</span>
                        <span>{change.points_possible} pts</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}