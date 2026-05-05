import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Download, Upload, Trash2, Plus, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const statusColors = {
  draft:     'bg-amber-100 text-amber-700',
  complete:  'bg-blue-100 text-blue-700',
  published: 'bg-emerald-100 text-emerald-700',
};

function StudentRow({ row, onUpload, onDelete, onCreate, actionLoading }) {
  const navigate = useNavigate();
  const name = row.student?.name || row.student?.full_name || '—';
  const { report } = row;
  const isAction = (id, key) => actionLoading[`${id}_${key}`];

  return (
    <div className="grid grid-cols-12 gap-2 items-center px-5 py-3 border-b border-border/30 last:border-b-0 hover:bg-gray-50/50">
      {/* Student */}
      <div className="col-span-4 flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
          {name[0]?.toUpperCase() || '?'}
        </div>
        <div className="min-w-0">
          <p className="font-medium text-sm truncate">{name}</p>
          <p className="text-xs text-muted-foreground truncate">{row.student?.email || ''}</p>
        </div>
      </div>

      {/* Latest report label */}
      <div className="col-span-3 text-sm text-muted-foreground">
        {report
          ? (report.report_label || `Term ${report.term} ${report.year}`)
          : (row.reportCount > 0 ? `${row.reportCount} report${row.reportCount !== 1 ? 's' : ''}` : <span className="text-xs italic">None</span>)
        }
      </div>

      {/* Status */}
      <div className="col-span-1">
        {report ? (
          <Badge className={cn('text-xs', statusColors[report.status] || 'bg-slate-100 text-slate-500')}>
            {report.status}
          </Badge>
        ) : (
          <Badge className="text-xs bg-slate-100 text-slate-400">—</Badge>
        )}
      </div>

      {/* Actions */}
      <div className="col-span-4 flex justify-end gap-1.5">
        {report ? (
          <>
            <Button variant="ghost" size="icon" onClick={() => navigate(`/reports/${report.id}`)} title="View Report">
              <Eye className="w-4 h-4" />
            </Button>
            {report.pdf_url && (
              <Button variant="ghost" size="icon" onClick={() => window.open(report.pdf_url, '_blank')} title="Download PDF">
                <Download className="w-4 h-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onUpload(report)}
              disabled={!report.pdf_url || isAction(report.id, 'upload')}
              title="Upload to Canvas"
            >
              {isAction(report.id, 'upload')
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Upload className="w-4 h-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => onDelete(report)} title="Delete" className="text-destructive hover:text-destructive">
              <Trash2 className="w-4 h-4" />
            </Button>
          </>
        ) : (
          <Button size="sm" variant="outline" onClick={() => onCreate(row)} className="gap-1.5 text-xs h-8">
            <Plus className="w-3.5 h-3.5" /> Create Report
          </Button>
        )}
      </div>
    </div>
  );
}

export default function ReportGroupTable({ groups, onUpload, onDelete, onCreate, actionLoading }) {
  const [collapsed, setCollapsed] = useState({});

  const toggle = (key) => setCollapsed(prev => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-4 mb-10">
      {groups.map((group) => {
        const key = `${group.curriculum}|${group.phase}`;
        const isCollapsed = collapsed[key];
        const studentCount = group.rows.length;
        const reportCount = group.rows.filter(r => r.report).length;

        return (
          <div key={key} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            {/* Group header */}
            <button
              onClick={() => toggle(key)}
              className="w-full flex items-center gap-3 px-5 py-3.5 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
            >
              {isCollapsed ? <ChevronRight className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="font-semibold text-sm" style={{ color: '#0A2240' }}>{group.curriculum}</span>
                <span className="text-muted-foreground text-xs">›</span>
                <span className="font-medium text-sm text-muted-foreground">{group.phase}</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground shrink-0">
                <span>{studentCount} student{studentCount !== 1 ? 's' : ''}</span>
                {reportCount > 0 && (
                  <Badge className="bg-emerald-50 text-emerald-700 text-xs">{reportCount} report{reportCount !== 1 ? 's' : ''}</Badge>
                )}
              </div>
            </button>

            {/* Student rows */}
            {!isCollapsed && (
              <div>
                {/* Table header */}
                <div className="grid grid-cols-12 gap-2 px-5 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wide border-b border-gray-200 bg-gray-50/50">
                  <span className="col-span-4">Student</span>
                  <span className="col-span-3">Latest Report</span>
                  <span className="col-span-1">Status</span>
                  <span className="col-span-4 text-right">Actions</span>
                </div>
                {group.rows.map((row) => (
                  <StudentRow
                    key={row.studentId}
                    row={row}
                    onUpload={onUpload}
                    onDelete={onDelete}
                    onCreate={onCreate}
                    actionLoading={actionLoading}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}