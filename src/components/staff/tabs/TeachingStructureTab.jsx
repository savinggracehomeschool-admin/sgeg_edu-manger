import React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function TeachingStructureTab({ staff, selectedTermNumber }) {
  // Build curriculum → phase → grade structure
  const structure = {};

  staff.courses?.forEach(course => {
    const curriculum = course.curriculum || 'Unassigned';
    const phase = course.phase || 'Unassigned';
    const grade = course.grade || 'Unassigned';

    if (!structure[curriculum]) structure[curriculum] = {};
    if (!structure[curriculum][phase]) structure[curriculum][phase] = {};
    if (!structure[curriculum][phase][grade]) structure[curriculum][phase][grade] = [];
    structure[curriculum][phase][grade].push(course);
  });

  if (Object.keys(structure).length === 0) {
    return <p className="text-sm text-muted-foreground">No teaching allocation found.</p>;
  }

  return (
    <div className="space-y-4">
      {Object.entries(structure).map(([curriculum, phases]) => (
        <div key={curriculum} className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-slate-50 px-4 py-3 border-b border-slate-200">
            <p className="text-sm font-semibold text-slate-900">{curriculum}</p>
          </div>
          <div className="p-4 space-y-4">
            {Object.entries(phases).map(([phase, grades]) => (
              <div key={`${curriculum}-${phase}`} className="space-y-2">
                <p className="text-xs font-medium text-slate-600 uppercase tracking-wide">{phase}</p>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(grades).map(([grade, courses]) => (
                    <div
                      key={`${curriculum}-${phase}-${grade}`}
                      className="border border-slate-200 rounded px-3 py-2"
                    >
                      <p className="text-xs font-semibold text-slate-900">Grade {grade}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {courses.length} course{courses.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}