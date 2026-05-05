import React from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function BulkCourseTable({ rows, selectedIds, onToggle, onToggleAll }) {
  const allSelected = rows.length > 0 && rows.every(r => selectedIds.has(r.course_id));

  return (
    <div className="border rounded-xl overflow-auto bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <Checkbox checked={allSelected} onCheckedChange={onToggleAll} />
            </TableHead>
            <TableHead>Course Name</TableHead>
            <TableHead>Teacher(s)</TableHead>
            <TableHead>Sub-Account</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground py-12">
                No courses found
              </TableCell>
            </TableRow>
          ) : (
            rows.map(row => (
              <TableRow key={row.course_id} className="cursor-pointer hover:bg-muted/50" onClick={() => onToggle(row.course_id)}>
                <TableCell onClick={e => e.stopPropagation()}>
                  <Checkbox checked={selectedIds.has(row.course_id)} onCheckedChange={() => onToggle(row.course_id)} />
                </TableCell>
                <TableCell className="font-medium">{row.course_name}</TableCell>
                <TableCell>
                  {row.teachers.length > 0
                    ? row.teachers.map(t => t.user_name || t.user_email).join(', ')
                    : <span className="text-muted-foreground italic">None</span>
                  }
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.sub_account_name || row.sub_account_id || '—'}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}