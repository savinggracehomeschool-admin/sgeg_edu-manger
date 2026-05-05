import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ChevronRight, Search, Users } from 'lucide-react';

export default function StudentPickerList({ students = [], selectedStudent, onSelect, curriculum, phase, onBack }) {
  const [search, setSearch] = useState('');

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
        <button onClick={() => onBack('curriculum')} className="text-xs text-primary hover:underline">All Curricula</button>
        <ChevronRight className="w-3 h-3 text-muted-foreground" />
        <button onClick={() => onBack('phase')} className="text-xs text-primary hover:underline">{curriculum}</button>
        <ChevronRight className="w-3 h-3 text-muted-foreground" />
        <span className="text-sm font-semibold">{phase}</span>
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
              onClick={() => onSelect(s)}
            >
              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                {(s.name || '?')[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.email}</p>
              </div>
              <span className="text-xs text-muted-foreground">{s.course_count} course{s.course_count !== 1 ? 's' : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}