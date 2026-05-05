import React from 'react';
import { format, isToday, isYesterday, isThisWeek } from 'date-fns';

const TYPE_CONFIG = {
  page:         { strip: '#3B82F6', label: 'Page' },
  assignment:   { strip: '#22C55E', label: 'Assignment' },
  module:       { strip: '#8B5CF6', label: 'Module' },
  module_item:  { strip: '#8B5CF6', label: 'Module Item' },
  video:        { strip: '#92400E', label: 'Video / Tool' },
  file:         { strip: '#F97316', label: 'File' },
  external_url: { strip: '#F97316', label: 'External Link' },
  quiz:         { strip: '#EF4444', label: 'Quiz' },
  discussion:   { strip: '#0D9488', label: 'Discussion' },
};

function friendlyAction(activity) {
  const t = activity.title || 'Untitled';
  const m = activity.moduleName ? ` in module "${activity.moduleName}"` : '';
  switch (activity.type) {
    case 'page':
      return activity.action?.toLowerCase().includes('creat')
        ? `Created a new page called "${t}"`
        : `Edited the page "${t}"`;
    case 'assignment':
      return activity.action?.toLowerCase().includes('creat')
        ? `Created a new assignment: ${t}`
        : `Updated an assignment: ${t}`;
    case 'file':
      return `Uploaded a file: ${t}`;
    case 'quiz':
      return activity.action?.toLowerCase().includes('creat')
        ? `Created a quiz called "${t}"`
        : `Edited the quiz "${t}"`;
    case 'module':
      return activity.action?.toLowerCase().includes('creat')
        ? `Created a new module: "${t}"`
        : `Updated the module: "${t}"`;
    case 'video':
      return `Added a video${m}: "${t}"`;
    case 'external_url':
      return `Added an external link${m}: "${t}"`;
    case 'module_item':
      return `Added "${t}" to module${activity.moduleName ? ` "${activity.moduleName}"` : ''}`;
    case 'discussion':
      return `Added a discussion${m}: "${t}"`;
    default:
      return `${activity.action || 'Updated'}: ${t}`;
  }
}

function friendlyTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  const timeStr = format(d, 'h:mm a');
  if (isToday(d)) return `Today at ${timeStr}`;
  if (isYesterday(d)) return `Yesterday at ${timeStr}`;
  if (isThisWeek(d)) return `${format(d, 'EEEE')} at ${timeStr}`;
  return format(d, 'dd MMM yyyy') + ` at ${timeStr}`;
}

function initials(name) {
  if (!name) return '?';
  return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
}

export default function ActivityCard({ activity }) {
  const config = TYPE_CONFIG[activity.type] || TYPE_CONFIG['module_item'];

  return (
    <div className="flex rounded-2xl bg-white shadow-sm overflow-hidden border border-gray-100">
      {/* Colour strip */}
      <div className="w-1.5 shrink-0" style={{ backgroundColor: config.strip }} />

      <div className="flex-1 p-5">
        <div className="flex items-start gap-4">
          {/* Avatar */}
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
            style={{ backgroundColor: '#0A2240' }}
          >
            {initials(activity.teacherName)}
          </div>

          <div className="flex-1 min-w-0">
            {/* Teacher name */}
            <p className="font-bold text-lg leading-tight" style={{ color: '#0A2240' }}>
              {activity.teacherName || 'Unknown Teacher'}
            </p>
            {/* Course */}
            <p className="text-sm font-medium mt-0.5" style={{ color: '#007A87' }}>
              {activity.courseName}
            </p>
            {/* Action description */}
            <p className="text-gray-700 text-base mt-2 leading-snug">
              {friendlyAction(activity)}
            </p>
            {/* Time + type badge */}
            <div className="flex flex-wrap items-center gap-3 mt-3">
              <span className="text-gray-400 text-sm">🕐 {friendlyTime(activity.timestamp)}</span>
              <span
                className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                style={{ backgroundColor: config.strip + '20', color: config.strip }}
              >
                {config.label}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}