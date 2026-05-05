import React, { useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pencil, Trash2, Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const statusStyles = {
  active: 'bg-emerald-100 text-emerald-700',
  inactive: 'bg-slate-100 text-slate-600',
  graduated: 'bg-blue-100 text-blue-700',
  suspended: 'bg-red-100 text-red-700',
};

function fmtDate(v) {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d)) return v;
  return d.toLocaleDateString('en-ZA', { year: 'numeric', month: '2-digit', day: '2-digit' });
}
function isoOnly(v) {
  if (!v) return '';
  return String(v).slice(0, 10);
}

function DobCell({ student, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(isoOnly(student.dob));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (value === isoOnly(student.dob)) { setEditing(false); return; }
    setSaving(true);
    try {
      await onUpdate(student.id, { dob: value || null });
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
        <Input
          type="date"
          value={value}
          onChange={e => setValue(e.target.value)}
          className="h-7 text-xs px-2 w-32"
          autoFocus
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { setValue(isoOnly(student.dob)); setEditing(false); } }}
        />
        <Button variant="ghost" size="icon" className="h-6 w-6" disabled={saving} onClick={save}><Check className="w-3.5 h-3.5 text-emerald-600" /></Button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setValue(isoOnly(student.dob)); setEditing(false); }}><X className="w-3.5 h-3.5" /></Button>
      </div>
    );
  }
  return (
    <button
      onClick={(e) => { e.stopPropagation(); setEditing(true); }}
      className="text-sm text-left hover:bg-muted/50 rounded px-1.5 py-0.5 -mx-1.5 transition-colors"
    >
      {student.dob ? fmtDate(student.dob) : <span className="text-muted-foreground italic">add DOB</span>}
    </button>
  );
}

function levelColour(avg) {
  if (avg == null) return 'text-muted-foreground';
  if (avg >= 70) return 'text-emerald-600';
  if (avg >= 50) return 'text-foreground';
  if (avg >= 40) return 'text-amber-600';
  return 'text-destructive';
}

export default function StudentTable({ students, averages, onSelect, onEdit, onDelete, onUpdate }) {
  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>Name</TableHead>
              <TableHead className="text-right w-24">Average</TableHead>
              <TableHead className="hidden md:table-cell">DOB</TableHead>
              <TableHead className="hidden lg:table-cell">Curriculum</TableHead>
              <TableHead className="hidden xl:table-cell">Phase</TableHead>
              <TableHead className="hidden md:table-cell">Email</TableHead>
              <TableHead className="hidden sm:table-cell">Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {students.map(student => {
              const stat = averages?.get(String(student.canvas_id || student.id));
              return (
              <TableRow key={student.id} className="cursor-pointer hover:bg-muted/30 transition-colors" onClick={() => onSelect(student)}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold shrink-0">
                      {student.full_name?.[0]?.toUpperCase() || '?'}
                    </div>
                    <div>
                      <p className="font-medium text-sm">{student.full_name}</p>
                      <p className="text-xs text-muted-foreground md:hidden">{student.email}</p>
                      {student.sis_id && <p className="text-xs text-muted-foreground font-mono">{student.sis_id}</p>}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  {stat ? (
                    <div className={`font-mono font-semibold text-sm ${levelColour(stat.avg)}`}>
                      {stat.avg}%
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-normal">{stat.count} mark{stat.count !== 1 ? 's' : ''}</div>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground italic">no marks</span>
                  )}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <DobCell student={student} onUpdate={onUpdate} />
                </TableCell>
                <TableCell className="hidden lg:table-cell text-sm">{student.curriculum || '—'}</TableCell>
                <TableCell className="hidden xl:table-cell text-sm">{student.phase || '—'}</TableCell>
                <TableCell className="hidden md:table-cell text-sm text-muted-foreground">{student.email}</TableCell>
                <TableCell className="hidden sm:table-cell">
                  <Badge className={cn("text-xs font-medium", statusStyles[student.status])}>{student.status}</Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={e => { e.stopPropagation(); onEdit(student); }}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={e => { e.stopPropagation(); onDelete(student); }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
