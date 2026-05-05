import React, { useState } from 'react';
import { ChevronDown, ChevronUp, FileText, AlertTriangle, CheckCircle, File, ExternalLink, Link } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatDistanceToNow, format } from 'date-fns';

// ── Phase & curriculum colour maps ────────────────────────────────────────────
const PHASE_COLORS = {
  'Foundation Phase':   'bg-yellow-100 text-yellow-800',
  'Intermediate Phase': 'bg-orange-100 text-orange-800',
  'Senior Phase':       'bg-blue-100 text-blue-800',
  'FET':                'bg-indigo-100 text-indigo-800',
};

const CURRICULUM_COLORS = {
  'CAPS':               'bg-emerald-100 text-emerald-800',
  'Cambridge':          'bg-purple-100 text-purple-800',
  'Remedial':           'bg-pink-100 text-pink-800',
  'Special Needs':      'bg-rose-100 text-rose-800',
  'Special Needs CAPS': 'bg-rose-100 text-rose-800',
};

// ── Helpers ────────────────────────────────────────────────────────────────────
function CheckItem({ ok, label }) {
  return (
    <span className={cn(
      'inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium',
      ok ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
    )}>
      {ok ? <CheckCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
      {label}
    </span>
  );
}

function ItemTypeIcon({ type }) {
  const t = (type || '').toLowerCase();
  if (t === 'externalurl') return <ExternalLink className="w-3.5 h-3.5 text-blue-500 shrink-0" />;
  if (t === 'externaltool') return <Link className="w-3.5 h-3.5 text-purple-500 shrink-0" />;
  if (t === 'file') return <File className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
  if (t === 'assignment' || t === 'quiz') return <FileText className="w-3.5 h-3.5 text-green-500 shrink-0" />;
  return <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />;
}

function ItemRow({ item }) {
  const liveUrl = item.html_url || item.url || item.external_url || '';
  return (
    <div className="flex items-start gap-2 px-4 py-2">
      <ItemTypeIcon type={item.type} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium">{item.title || '(untitled)'}</span>
          <span className="text-xs text-muted-foreground">{item.type}</span>
          {!item.published && <Badge className="bg-slate-100 text-slate-500 text-xs px-1.5 py-0">Draft</Badge>}
          {liveUrl && (
            <a href={liveUrl} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium">
              <ExternalLink className="w-3 h-3" />Live View
            </a>
          )}
        </div>
        {item.updated_at && (
          <p className="text-xs text-muted-foreground mt-0.5">
            Updated {formatDistanceToNow(new Date(item.updated_at), { addSuffix: true })}
          </p>
        )}
      </div>
    </div>
  );
}

// ── Module list (non-language courses) ───────────────────────────────────────
function ModuleStructureView({ modules, selectedTermNumber }) {
  const [openModules, setOpenModules] = useState({});
  const toggle = (id) => setOpenModules(prev => ({ ...prev, [id]: !prev[id] }));

  const visibleModules = selectedTermNumber === 'all'
    ? modules
    : modules.filter(m => m.termNumber === null || m.termNumber === selectedTermNumber);

  if (!visibleModules || visibleModules.length === 0) {
    return <p className="text-xs text-muted-foreground italic mt-2">No modules found for this term.</p>;
  }

  return (
    <div className="space-y-1.5 mt-2">
      {visibleModules.map(mod => (
        <div key={mod.id} className="rounded-xl border border-border overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-muted/40 transition-colors"
            onClick={() => toggle(mod.id)}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold truncate">{mod.name}</span>
              <span className="text-xs text-muted-foreground shrink-0">{mod.items_count} item{mod.items_count !== 1 ? 's' : ''}</span>
              {!mod.published && <Badge className="bg-slate-100 text-slate-500 text-xs px-1.5 py-0 shrink-0">Unpublished</Badge>}
            </div>
            {openModules[mod.id]
              ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            }
          </button>

          {openModules[mod.id] && (
            <div className="border-t border-border divide-y divide-border/50 bg-muted/20">
              {mod.items.length === 0
                ? <p className="text-xs text-muted-foreground italic px-4 py-2">No items</p>
                : mod.items.map(item => <ItemRow key={item.id} item={item} />)
              }
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Language blocks view ──────────────────────────────────────────────────────
function LanguageBlockList({ blocks, isFoundationPhase, selectedTermNumber }) {
  const [openBlocks, setOpenBlocks] = useState({});
  const toggle = (key) => setOpenBlocks(prev => ({ ...prev, [key]: !prev[key] }));

  const visibleBlocks = selectedTermNumber === 'all'
    ? blocks
    : blocks.filter(b => b.termNumber === null || b.termNumber === selectedTermNumber);

  if (!visibleBlocks || visibleBlocks.length === 0) {
    return <p className="text-xs text-muted-foreground italic mt-2">No blocks found for this term.</p>;
  }

  return (
    <div className="space-y-2 mt-2">
      {visibleBlocks.map(block => (
        <div key={block.key} className={cn(
          'rounded-xl border overflow-hidden',
          block.errors.length > 0 ? 'border-red-200' : 'border-emerald-200'
        )}>
          <button
            className={cn(
              'w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors hover:opacity-90',
              block.errors.length > 0 ? 'bg-red-50/60' : 'bg-emerald-50/40'
            )}
            onClick={() => toggle(block.key)}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold">{block.label}</span>
              {block.complete
                ? <span className="text-xs text-emerald-600 flex items-center gap-1"><CheckCircle className="w-3 h-3" />Complete</span>
                : <span className="text-xs text-red-600 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{block.errors.length} issue{block.errors.length !== 1 ? 's' : ''}</span>
              }
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex flex-wrap gap-1">
                <CheckItem ok={block.hasLanguageVideo} label="Language" />
                <CheckItem ok={block.hasNovelVideo} label="Novel" />
                <CheckItem ok={block.hasPoemVideo} label="Poems" />
                {isFoundationPhase && <CheckItem ok={block.hasPdf} label="PDF" />}
              </div>
              {openBlocks[block.key]
                ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
                : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
              }
            </div>
          </button>

          {openBlocks[block.key] && (
            <div className="border-t border-inherit divide-y divide-border/50 bg-white/60">
              {(!block.items || block.items.length === 0)
                ? <p className="text-xs text-muted-foreground italic px-4 py-2">No items in this block.</p>
                : block.items.map(item => <ItemRow key={item.id} item={item} />)
              }
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Recent changes view ───────────────────────────────────────────────────────
function RecentChangesView({ recent_changes, selectedTermNumber }) {
  const visible = selectedTermNumber === 'all'
    ? recent_changes
    : recent_changes.filter(c => c.termNumber === null || c.termNumber === selectedTermNumber);

  if (!visible || visible.length === 0) {
    return <p className="text-xs text-muted-foreground italic mt-2">No recent changes{selectedTermNumber !== 'all' ? ' for this term' : ''} in the last 30 days.</p>;
  }

  return (
    <div className="space-y-2 mt-2">
      {visible.map((change, i) => {
        const isNew = change.created_at && change.updated_at &&
          new Date(change.updated_at).getTime() - new Date(change.created_at).getTime() < 60000;
        const changeDate = new Date(change.updated_at || change.created_at);
        return (
          <div key={`${change.id}-${i}`} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-muted/40">
            <div className={cn('w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5',
              isNew ? 'bg-emerald-100 text-emerald-600' : 'bg-blue-50 text-blue-500'
            )}>
              <FileText className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs font-medium">{change.title}</p>
                {(change.html_url || change.url || change.external_url) && (
                  <a href={change.html_url || change.url || change.external_url} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium">
                    <ExternalLink className="w-3 h-3" />Live View
                  </a>
                )}
                <Badge className={cn('text-xs px-1.5 py-0', isNew ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700')}>
                  {isNew ? 'New' : 'Updated'}
                </Badge>
                {change.change_type === 'module_item' && change.module_name && (
                  <span className="text-xs text-muted-foreground">in {change.module_name}</span>
                )}
                {!change.published && <Badge className="bg-slate-100 text-slate-500 text-xs px-1.5 py-0">Draft</Badge>}
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                <span>{formatDistanceToNow(changeDate, { addSuffix: true })}</span>
                {change.due_date && <><span>·</span><span>Due: {format(new Date(change.due_date), 'MMM d, yyyy')}</span></>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Course dropdown ───────────────────────────────────────────────────────────
function CourseDropdown({ course, viewMode, selectedTermNumber }) {
  const [open, setOpen] = useState(false);
  const errorCount = course.blockErrors?.length || 0;

  return (
    <div className="border-b border-border last:border-0">
      <button
        className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-muted/40 transition-colors text-left"
        onClick={() => setOpen(p => !p)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-medium">{course.title}</p>
            <Badge className={cn('text-xs px-1.5 py-0',
              course.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
            )}>
              {course.status}
            </Badge>

            {/* Phase badge */}
            {course.phase && (
              <Badge className={cn('text-xs px-1.5 py-0', PHASE_COLORS[course.phase] || 'bg-slate-100 text-slate-600')}>
                {course.phase}
              </Badge>
            )}

            {/* Curriculum badge */}
            {course.curriculum && (
              <Badge className={cn('text-xs px-1.5 py-0', CURRICULUM_COLORS[course.curriculum] || 'bg-slate-100 text-slate-600')}>
                {course.curriculum}
              </Badge>
            )}


          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {course.course_code}{course.term ? ` · ${course.term.name}` : ''}
            {` · ${course.totalModules} module${course.totalModules !== 1 ? 's' : ''}`}
          </p>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>

      {open && (
      <div className="px-5 pb-4">
      {viewMode === 'progress' ? (
        <ModuleStructureView
          modules={course.modules || []}
          selectedTermNumber={selectedTermNumber}
        />
      ) : (
            <RecentChangesView
              recent_changes={course.recent_changes || []}
              selectedTermNumber={selectedTermNumber}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Staff card ────────────────────────────────────────────────────────────────
export default function StaffProgressCard({ staffMember, viewMode, selectedTermNumber, selectedTermLabel }) {
  const [expanded, setExpanded] = useState(true);

  const initials = staffMember.full_name
    .split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

  const totalErrors = staffMember.courses?.reduce((sum, c) => sum + (c.blockErrors?.length || 0), 0) || 0;
  const totalChanges = staffMember.courses?.reduce((sum, c) => sum + (c.recent_changes?.length || 0), 0) || 0;

  return (
    <Card className="rounded-2xl overflow-hidden border border-border">
      <button
        className="w-full flex items-center gap-4 px-5 py-4 hover:bg-muted/40 transition-colors text-left"
        onClick={() => setExpanded(p => !p)}
      >
        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden">
          {staffMember.avatar_url
            ? <img src={staffMember.avatar_url} alt={staffMember.full_name} className="w-full h-full object-cover" />
            : initials}
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm">{staffMember.full_name}</p>
          <p className="text-xs text-muted-foreground truncate">{staffMember.email}</p>
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <Badge className="bg-muted text-muted-foreground text-xs">{staffMember.courses?.length || 0} courses</Badge>
          {totalErrors > 0 && (
            <Badge className="bg-red-100 text-red-700 text-xs flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />{totalErrors} error{totalErrors !== 1 ? 's' : ''}
            </Badge>
          )}
          {viewMode === 'changes' && totalChanges > 0 && (
            <Badge className="bg-amber-100 text-amber-700 text-xs">{totalChanges} change{totalChanges !== 1 ? 's' : ''}</Badge>
          )}
        </div>

        {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>

      {expanded && (
        <div className="border-t border-border">
          {!staffMember.courses || staffMember.courses.length === 0 ? (
            <p className="text-sm text-muted-foreground px-5 py-4">No courses found.</p>
          ) : (
            staffMember.courses.map(course => (
              <CourseDropdown
                key={course.id}
                course={course}
                viewMode={viewMode}
                selectedTermNumber={selectedTermNumber}
              />
            ))
          )}
        </div>
      )}
    </Card>
  );
}