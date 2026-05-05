import React from 'react';
import { AlertTriangle, CheckCircle } from 'lucide-react';

export default function StaffCoursesTab({ staff, viewMode, selectedTermNumber }) {
  if (!staff.courses || staff.courses.length === 0) {
    return <p className="text-sm text-slate-500">No courses found.</p>;
  }

  return (
    <div className="overflow-x-auto border border-slate-200 rounded-lg">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50">
            <th className="text-left px-4 py-3 font-semibold text-slate-900">Course Name</th>
            <th className="text-left px-4 py-3 font-semibold text-slate-900">Curriculum</th>
            <th className="text-left px-4 py-3 font-semibold text-slate-900">Phase</th>
            <th className="text-center px-4 py-3 font-semibold text-slate-900">Grade</th>
            <th className="text-center px-4 py-3 font-semibold text-slate-900">Status</th>
            <th className="text-center px-4 py-3 font-semibold text-slate-900">Issues</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {staff.courses.map(course => {
            const errorCount = course.blockErrors?.length || 0;
            return (
              <tr key={course.id} className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{course.title}</p>
                </td>
                <td className="px-4 py-3">
                  <span className="text-slate-600">{course.curriculum || '—'}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="text-slate-600">{course.phase || '—'}</span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="inline-block bg-slate-100 text-slate-700 px-2 py-1 rounded text-xs font-medium">
                    {course.grade || '—'}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${
                    course.status === 'active'
                      ? 'bg-green-100 text-green-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {course.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  {errorCount > 0 ? (
                    <div className="flex items-center justify-center gap-1 text-red-600">
                      <AlertTriangle className="w-4 h-4" />
                      <span className="text-xs font-medium">{errorCount}</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-1 text-green-600">
                      <CheckCircle className="w-4 h-4" />
                      <span className="text-xs font-medium">OK</span>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}