import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ChevronRight, Search, Users, BookOpen, Loader2, ArrowLeft } from 'lucide-react';

const CURRICULUM_ICONS = {
  'CAPS': '📘', 'Cambridge': '📗', 'Special Needs': '📙',
  'Special Needs CAPS': '📕', 'Remedial': '📒',
};

const PHASE_ICONS = {
  'Foundation Phase': '🌱', 'Intermediate Phase': '🌿',
  'Senior Phase': '🌲', 'FET': '🎓', 'Primary': '🌱',
  'IGCSE': '🎓', 'Other': '📋',
};

export default function GroupedStudentPicker({
  curricula = [],
  selectedStudent,
  onSelectStudent,
  loading,
}) {
  const [drillCurriculum, setDrillCurriculum] = useState(null);
  const [drillPhase, setDrillPhase] = useState(null);
  const [search, setSearch] = useState('');

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        <span className="ml-2 text-sm text-muted-foreground">Loading students...</span>
      </div>
    );
  }

  if (curricula.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p className="text-sm">No curriculum data found. Make sure sub-accounts and courses are synced from Canvas.</p>
      </div>
    );
  }

  // Level 1: Curriculum list
  if (!drillCurriculum) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground mb-4">Select a curriculum to find the student.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {curricula.map(c => {
            const totalStudents = c.phases.reduce((sum, p) => sum + p.student_count, 0);
            return (
              <button
                key={c.name}
                onClick={() => setDrillCurriculum(c.name)}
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

  const currData = curricula.find(c => c.name === drillCurriculum);

  // Level 2: Phase list
  if (!drillPhase) {
    const phases = currData?.phases || [];
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <button onClick={() => setDrillCurriculum(null)} className="flex items-center gap-1 text-xs text-primary hover:underline">
            <ArrowLeft className="w-3 h-3" /> All Curricula
          </button>
          <ChevronRight className="w-3 h-3 text-muted-foreground" />
          <span className="text-sm font-semibold">{drillCurriculum}</span>
        </div>
        <p className="text-sm text-muted-foreground mb-2">Select a phase.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {phases.map(p => (
            <button
              key={p.name}
              onClick={() => setDrillPhase(p.name)}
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

  // Level 3: Student list
  const phaseData = currData?.phases?.find(p => p.name === drillPhase);
  const students = phaseData?.students || [];
  const filtered = search
    ? students.filter(s =>
        s.name?.toLowerCase().includes(search.toLowerCase()) ||
        s.email?.toLowerCase().includes(search.toLowerCase())
      )
    : students;

  return (
    <div className="space-y-3">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 mb-2 flex-wrap">
        <button onClick={() => { setDrillCurriculum(null); setDrillPhase(null); }} className="text-xs text-primary hover:underline">All Curricula</button>
        <ChevronRight className="w-3 h-3 text-muted-foreground" />
        <button onClick={() => setDrillPhase(null)} className="text-xs text-primary hover:underline">{drillCurriculum}</button>
        <ChevronRight className="w-3 h-3 text-muted-foreground" />
        <span className="text-sm font-semibold">{drillPhase}</span>
        <Badge className="bg-muted text-muted-foreground text-xs ml-1">{students.length} students</Badge>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search student..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="pl-9 rounded-xl"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm">No students found.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-hidden max-h-80 overflow-y-auto">
          {filtered.map((s, idx) => (
            <button
              key={s.id}
              className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/30 transition-colors ${
                selectedStudent?.id === s.id ? 'bg-primary/10 border-l-4 border-primary' : ''
              } ${idx !== filtered.length - 1 ? 'border-b border-border' : ''}`}
              onClick={() => onSelectStudent({ ...s, curriculum: drillCurriculum, phase: drillPhase })}
            >
              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                {(s.name || '?')[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.email}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}