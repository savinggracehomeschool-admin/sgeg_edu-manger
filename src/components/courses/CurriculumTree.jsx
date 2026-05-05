import React, { useState } from 'react';
import { ChevronDown, ChevronRight, BookOpen, Folder, FolderOpen } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useNavigate } from 'react-router-dom';

const statusColors = {
  active: 'bg-emerald-100 text-emerald-700',
  upcoming: 'bg-blue-100 text-blue-700',
  completed: 'bg-slate-100 text-slate-600',
  archived: 'bg-amber-100 text-amber-700'
};

function CourseRow({ course }) {
  const navigate = useNavigate();
  return (
    <div
      className="flex items-center justify-between px-5 py-2.5 hover:bg-gray-50 cursor-pointer transition-colors group"
      onClick={() => navigate(`/courses/${course.id}`)}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(0,122,135,0.1)', color: '#007A87' }}>
          <BookOpen className="w-3.5 h-3.5" />
        </div>
        <div className="min-w-0">
          <p className="font-medium text-sm text-gray-900 truncate">{course.title}</p>
          {course.instructor && <p className="text-xs text-gray-500 truncate">{course.instructor}</p>}
        </div>
      </div>
      <div className="flex items-center gap-3 shrink-0 ml-4">
        <Badge className={cn("text-xs hidden sm:inline-flex", statusColors[course.status])}>{course.status}</Badge>
        <ChevronRight className="w-4 h-4 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </div>
  );
}

function PhaseSection({ phaseName, courses, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-l-2 border-gray-200 ml-4">
      <button
        className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-50 transition-colors text-left"
        onClick={() => setOpen(!open)}
      >
        {open ? <FolderOpen className="w-4 h-4 text-gray-500" /> : <Folder className="w-4 h-4 text-gray-400" />}
        {open ? <ChevronDown className="w-3 h-3 text-gray-400" /> : <ChevronRight className="w-3 h-3 text-gray-400" />}
        <span className="font-medium text-sm text-gray-700">{phaseName}</span>
        <Badge variant="secondary" className="text-xs ml-1">{courses.length}</Badge>
      </button>
      {open && (
        <div className="divide-y divide-gray-50 ml-2">
          {courses.map(c => <CourseRow key={c.id} course={c} />)}
        </div>
      )}
    </div>
  );
}

export default function CurriculumTree({ curriculumName, phases, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen);
  const totalCourses = Object.values(phases).reduce((sum, arr) => sum + arr.length, 0);
  const phaseOrder = [
    'Foundation Phase', 'Intermediate Phase', 'Senior Phase', 'FET Phase', 'FET',
    'Primary', 'Secondary', 'Upper Secondary', 'IGCSE',
    'Assessment Only', 'Other'
  ];
  const sortedPhases = Object.keys(phases).sort((a, b) => {
    const ai = phaseOrder.indexOf(a);
    const bi = phaseOrder.indexOf(b);
    if (ai === -1 && bi === -1) return a.localeCompare(b);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-5 py-3.5 bg-gray-50 hover:bg-gray-100 transition-colors"
        onClick={() => setOpen(!open)}
      >
        <div className="flex items-center gap-3">
          {open ? <ChevronDown className="w-4 h-4 text-gray-500" /> : <ChevronRight className="w-4 h-4 text-gray-500" />}
          <span className="font-bold text-sm text-gray-900">{curriculumName}</span>
          <Badge variant="secondary" className="text-xs">{totalCourses} courses</Badge>
        </div>
      </button>
      {open && (
        <div className="py-1">
          {sortedPhases.map(phase => (
            <PhaseSection
              key={phase}
              phaseName={phase}
              courses={phases[phase]}
              defaultOpen={sortedPhases.length === 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}