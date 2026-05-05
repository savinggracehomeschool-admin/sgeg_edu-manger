import React, { useState } from 'react';
import { ChevronDown, ChevronUp, BookOpen, Clock, FileText, CheckCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { format, formatDistanceToNow } from 'date-fns';
import StaffCourseRow from './StaffCourseRow';

export default function StaffMemberCard({ staffMember }) {
  const [expanded, setExpanded] = useState(true);

  const totalRecentChanges = staffMember.courses.reduce((sum, c) => sum + c.recent_changes.length, 0);
  const initials = staffMember.full_name
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <Card className="rounded-2xl overflow-hidden border border-border">
      {/* Header */}
      <button
        className="w-full flex items-center gap-4 px-5 py-4 hover:bg-muted/40 transition-colors text-left"
        onClick={() => setExpanded(prev => !prev)}
      >
        {/* Avatar */}
        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold shrink-0">
          {staffMember.avatar_url ? (
            <img src={staffMember.avatar_url} alt={staffMember.full_name} className="w-10 h-10 rounded-full object-cover" />
          ) : initials}
        </div>

        {/* Name & email */}
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm">{staffMember.full_name}</p>
          <p className="text-xs text-muted-foreground truncate">{staffMember.email}</p>
        </div>

        {/* Stats */}
        <div className="hidden sm:flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            {staffMember.courses.length} course{staffMember.courses.length !== 1 ? 's' : ''}
          </span>
          {totalRecentChanges > 0 && (
            <Badge className="bg-amber-100 text-amber-700 text-xs font-medium px-2 py-0.5">
              {totalRecentChanges} recent change{totalRecentChanges !== 1 ? 's' : ''}
            </Badge>
          )}
        </div>

        {expanded ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {/* Expanded courses */}
      {expanded && (
        <div className="border-t border-border">
          {staffMember.courses.length === 0 ? (
            <p className="text-sm text-muted-foreground px-5 py-4">No courses found for this term.</p>
          ) : (
            <div className="divide-y divide-border">
              {staffMember.courses.map(course => (
                <StaffCourseRow key={course.id} course={course} />
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}