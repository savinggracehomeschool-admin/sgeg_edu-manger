import React from 'react';
import { ChevronRight, BookOpen, GraduationCap, Users, Loader2 } from 'lucide-react';

const CURRICULUM_ICONS = {
  'CAPS': '📘',
  'Cambridge': '📗',
  'Special Needs': '📙',
  'Special Needs CAPS': '📕',
  'Remedial': '📒',
};

const PHASE_ICONS = {
  'Foundation Phase': '🌱',
  'Intermediate Phase': '🌿',
  'Senior Phase': '🌲',
  'FET': '🎓',
  'Other': '📋',
};

export default function CurriculumPhaseSelector({ 
  curricula = [], 
  selectedCurriculum, 
  selectedPhase, 
  onSelectCurriculum, 
  onSelectPhase,
  loading 
}) {
  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        <span className="ml-2 text-sm text-muted-foreground">Loading curriculum structure...</span>
      </div>
    );
  }

  if (curricula.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p className="text-sm">No curriculum data found. Make sure sub-accounts are synced from Canvas.</p>
      </div>
    );
  }

  // Show curriculum selection
  if (!selectedCurriculum) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground mb-4">Select a curriculum to view its students.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {curricula.map(c => {
            const totalStudents = c.phases.reduce((sum, p) => sum + p.student_count, 0);
            return (
              <button
                key={c.name}
                onClick={() => onSelectCurriculum(c.name)}
                className="flex items-center gap-4 p-4 rounded-xl bg-card border border-border hover:border-primary/40 hover:bg-primary/5 transition-all text-left group"
              >
                <span className="text-2xl">{CURRICULUM_ICONS[c.name] || '📚'}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.phases.length} phase{c.phases.length !== 1 ? 's' : ''} · {totalStudents} student{totalStudents !== 1 ? 's' : ''}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Show phase selection for selected curriculum
  const currData = curricula.find(c => c.name === selectedCurriculum);
  if (!currData || !selectedPhase) {
    const phases = currData?.phases || [];
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <button onClick={() => onSelectCurriculum(null)} className="text-xs text-primary hover:underline">All Curricula</button>
          <ChevronRight className="w-3 h-3 text-muted-foreground" />
          <span className="text-sm font-semibold">{selectedCurriculum}</span>
        </div>
        <p className="text-sm text-muted-foreground mb-2">Select a phase.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {phases.map(p => (
            <button
              key={p.name}
              onClick={() => onSelectPhase(p.name)}
              className="flex items-center gap-4 p-4 rounded-xl bg-card border border-border hover:border-primary/40 hover:bg-primary/5 transition-all text-left group"
            >
              <span className="text-2xl">{PHASE_ICONS[p.name] || '📋'}</span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm">{p.name}</p>
                <p className="text-xs text-muted-foreground">{p.student_count} student{p.student_count !== 1 ? 's' : ''}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  return null;
}