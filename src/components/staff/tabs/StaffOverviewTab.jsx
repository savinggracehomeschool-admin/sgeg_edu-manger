import React from 'react';
import { Badge } from '@/components/ui/badge';

export default function StaffOverviewTab({ staff }) {
  const curricula = [...new Set(staff.courses?.flatMap(c => c.curriculum || []).filter(Boolean) || [])];
  const phases = [...new Set(staff.courses?.flatMap(c => c.phase || []).filter(Boolean) || [])];
  const grades = [...new Set(staff.courses?.flatMap(c => c.grade || []).filter(Boolean) || [])];

  return (
    <div className="space-y-6">
      <div className="bg-slate-50 rounded-lg p-4">
        <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-3">Teaching Load Summary</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-2xl font-bold text-blue-600">{staff.courses?.length || 0}</p>
            <p className="text-xs text-slate-600 mt-1">Courses</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-purple-600">{curricula.length}</p>
            <p className="text-xs text-slate-600 mt-1">Curriculum{curricula.length !== 1 ? 's' : ''}</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-green-600">{phases.length}</p>
            <p className="text-xs text-slate-600 mt-1">Phase{phases.length !== 1 ? 's' : ''}</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-orange-600">{grades.length}</p>
            <p className="text-xs text-slate-600 mt-1">Grade{grades.length !== 1 ? 's' : ''}</p>
          </div>
        </div>
      </div>

      {curricula.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-3">Teaches</h3>
          <div className="flex flex-wrap gap-2">
            {curricula.map(c => (
              <div key={c} className="bg-purple-50 text-purple-700 px-3 py-2 rounded-lg text-sm font-medium">
                {c}
              </div>
            ))}
          </div>
        </div>
      )}

      {phases.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-3">Phases</h3>
          <div className="flex flex-wrap gap-2">
            {phases.map(p => (
              <div key={p} className="bg-green-50 text-green-700 px-3 py-2 rounded-lg text-sm font-medium">
                {p}
              </div>
            ))}
          </div>
        </div>
      )}

      {grades.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-3">Grades Taught</h3>
          <div className="flex flex-wrap gap-2">
            {grades.sort((a, b) => (parseInt(a) || 0) - (parseInt(b) || 0)).map(g => (
              <div key={g} className="bg-orange-50 text-orange-700 px-3 py-2 rounded-lg text-sm font-medium">
                Grade {g}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}