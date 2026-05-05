import React from 'react';
import { Calendar, BookOpen, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function CourseOverviewCard({ course }) {
  if (!course) return null;

  const startDate = course.start_date ? new Date(course.start_date).toLocaleDateString() : 'Not set';
  const endDate = course.end_date ? new Date(course.end_date).toLocaleDateString() : 'Not set';
  const isPublished = course.status === 'active';
  const moduleCount = (course.modules || []).length;
  const totalItems = (course.modules || []).reduce((sum, m) => sum + (m.items?.length || 0), 0);
  const publishedItems = (course.modules || []).reduce((sum, m) => 
    sum + (m.items?.filter(i => i.published)?.length || 0), 0
  );

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-slate-200 px-6 py-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl font-bold text-slate-900">{course.title}</h2>
            {course.description && (
              <p className="text-slate-600 text-sm mt-2">{course.description}</p>
            )}
          </div>
          <div className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ml-4 ${
            isPublished 
              ? 'bg-green-100 text-green-700'
              : 'bg-gray-100 text-gray-700'
          }`}>
            {isPublished ? 'Published' : 'Draft'}
          </div>
        </div>

        {/* Timeline */}
        <div className="flex items-center gap-6 pt-4 border-t border-slate-200/50">
          <div className="flex items-center gap-2 text-slate-700">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span className="text-sm">
              <span className="font-semibold">{startDate}</span>
              <span className="text-slate-400 mx-2">→</span>
              <span className="font-semibold">{endDate}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 px-6 py-5 bg-slate-50 border-b border-slate-200">
        <div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Modules</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{moduleCount}</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Total Items</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{totalItems}</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Published</p>
          <p className="text-xl font-bold text-green-700 mt-1">{publishedItems}</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Draft</p>
          <p className="text-xl font-bold text-orange-700 mt-1">{totalItems - publishedItems}</p>
        </div>
      </div>

      {/* Actions */}
      <div className="px-6 py-4 flex gap-2 bg-white">
        <Button variant="default" size="sm" className="bg-blue-600 hover:bg-blue-700">
          View Course
        </Button>
        <Button variant="outline" size="sm">
          Edit Course
        </Button>
        {!isPublished && (
          <Button variant="outline" size="sm" className="text-green-600 border-green-300">
            Publish
          </Button>
        )}
      </div>
    </div>
  );
}