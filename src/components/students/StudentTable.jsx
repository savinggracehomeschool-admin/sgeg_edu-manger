import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const statusStyles = {
  active: 'bg-emerald-100 text-emerald-700',
  inactive: 'bg-slate-100 text-slate-600',
  graduated: 'bg-blue-100 text-blue-700',
  suspended: 'bg-red-100 text-red-700'
};

function fmtDate(v) {
  if (!v) return '—';
  const d = new Date(v);
  return isNaN(d) ? v : d.toLocaleDateString('en-ZA', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export default function StudentTable({ students, onSelect, onEdit, onDelete }) {
  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>Name</TableHead>
              <TableHead className="hidden lg:table-cell">DOB</TableHead>
              <TableHead className="hidden lg:table-cell">Curriculum</TableHead>
              <TableHead className="hidden xl:table-cell">Phase</TableHead>
              <TableHead className="hidden md:table-cell">Email</TableHead>
              <TableHead className="hidden sm:table-cell">Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {students.map(student => (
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
                <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">{fmtDate(student.dob)}</TableCell>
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
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
