import React, { useState, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Loader2, RefreshCw } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import PageHeader from '../components/shared/PageHeader';
import EmptyState from '../components/shared/EmptyState';
import StudentTable from '../components/students/StudentTable';
import StudentFormDialog from '../components/students/StudentFormDialog';
import { useNavigate } from 'react-router-dom';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

const GRADES = ['R', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const CURRIC_ORDER = ['CAPS', 'Cambridge', 'Special Needs CAPS', 'Special Needs', 'Remedial', 'Uncategorised'];

export default function Students() {
  const [showForm, setShowForm] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [deletingStudent, setDeletingStudent] = useState(null);
  const [search, setSearch] = useState('');
  const [curriculumTab, setCurriculumTab] = useState('all');
  const [phaseTab, setPhaseTab] = useState('all');
  const [gradeFilter, setGradeFilter] = useState('all');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: students = [], isLoading, error } = useQuery({
    queryKey: ['students-local'],
    queryFn: () => api.entities.Student.list('full_name', 1000),
  });

  // Pull all subject marks once and compute an average per canvas_id (student_id).
  const { data: allMarks = [] } = useQuery({
    queryKey: ['subject-marks-all'],
    queryFn: () => api.entities.SubjectMark.list('-created_at', 10000),
    staleTime: 30_000,
  });
  const averages = useMemo(() => {
    const sums = new Map();
    for (const m of allMarks) {
      if (m.score == null) continue;
      const key = String(m.student_id);
      const cur = sums.get(key) || { sum: 0, count: 0 };
      cur.sum += Number(m.score); cur.count += 1;
      sums.set(key, cur);
    }
    const out = new Map();
    for (const [k, v] of sums) out.set(k, { avg: Math.round(v.sum / v.count), count: v.count });
    return out;
  }, [allMarks]);

  const syncMutation = useMutation({
    mutationFn: () => api.functions.invoke('syncCanvasStudents', {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['students-local'] });
      const d = res.data || {};
      toast({ title: 'Synced', description: `${d.upserted || 0} students · ${d.tagged_with_curriculum_phase || 0} curriculum tags applied.`, duration: 4000 });
    },
    onError: (err) => toast({ title: 'Sync failed', description: err.message, variant: 'destructive', duration: 5000 }),
  });

  const createMutation = useMutation({
    mutationFn: data => api.entities.Student.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['students-local'] }); setShowForm(false); },
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => api.entities.Student.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['students-local'] }); setShowForm(false); setEditingStudent(null); },
  });

  // Quick inline updates from the table (e.g. DOB cell)
  const quickUpdate = async (id, data) => {
    try {
      await api.entities.Student.update(id, data);
      queryClient.invalidateQueries({ queryKey: ['students-local'] });
      toast({ title: 'Saved', duration: 1500 });
    } catch (err) {
      toast({ title: 'Update failed', description: err.message, variant: 'destructive', duration: 4000 });
    }
  };
  const deleteMutation = useMutation({
    mutationFn: id => api.entities.Student.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['students-local'] }); setDeletingStudent(null); },
  });

  const { curriculumTabs, phaseTabs, gradesPresent } = useMemo(() => {
    const cMap = new Map();
    const pMap = new Map();
    const g = new Set();
    for (const s of students) {
      const c = s.curriculum || 'Uncategorised';
      cMap.set(c, (cMap.get(c) || 0) + 1);
      const inCurriculum = curriculumTab === 'all' || (curriculumTab === 'Uncategorised' ? !s.curriculum : s.curriculum === curriculumTab);
      if (inCurriculum) {
        const p = s.phase || 'No phase';
        pMap.set(p, (pMap.get(p) || 0) + 1);
        if (s.grade) g.add(s.grade);
      }
    }
    const sortKey = (order, name) => {
      const i = order.indexOf(name);
      return i === -1 ? order.length + name.charCodeAt(0) : i;
    };
    const curriculumTabs = [...cMap.entries()].sort((a, b) => sortKey(CURRIC_ORDER, a[0]) - sortKey(CURRIC_ORDER, b[0]));
    const phaseTabs = [...pMap.entries()].sort((a, b) => b[1] - a[1]);
    return { curriculumTabs, phaseTabs, gradesPresent: g };
  }, [students, curriculumTab]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return students.filter(s => {
      if (curriculumTab !== 'all') {
        const matches = curriculumTab === 'Uncategorised' ? !s.curriculum : s.curriculum === curriculumTab;
        if (!matches) return false;
      }
      if (phaseTab !== 'all') {
        const matches = phaseTab === 'No phase' ? !s.phase : s.phase === phaseTab;
        if (!matches) return false;
      }
      if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
      if (!q) return true;
      return (s.full_name || '').toLowerCase().includes(q)
          || (s.email || '').toLowerCase().includes(q)
          || (s.sis_id || '').toLowerCase().includes(q);
    });
  }, [students, search, curriculumTab, phaseTab, gradeFilter]);

  const handleSave = (data) => {
    if (editingStudent) updateMutation.mutate({ id: editingStudent.id, data });
    else createMutation.mutate(data);
  };

  const description = `${filtered.length} of ${students.length}${curriculumTab !== 'all' ? ` · ${curriculumTab}` : ''}${phaseTab !== 'all' ? ` · ${phaseTab}` : ''}${gradeFilter !== 'all' ? ` · Grade ${gradeFilter}` : ''}`;

  return (
    <div>
      <PageHeader
        title="Students"
        description={description}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} className="gap-2">
              {syncMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Sync from Canvas
            </Button>
            <Button onClick={() => { setEditingStudent(null); setShowForm(true); }} className="gap-2" style={{ backgroundColor: '#007A87' }}>
              <Plus className="w-4 h-4" /> Add Student
            </Button>
          </div>
        }
      />

      <div className="max-w-6xl mx-auto px-4 md:px-6">
        {/* Curriculum tabs */}
        <div className="border-b border-gray-200 mb-3 -mx-4 md:-mx-6 px-4 md:px-6">
          <div className="flex gap-1 overflow-x-auto">
            <TabBtn label={`All (${students.length})`} active={curriculumTab === 'all'} onClick={() => { setCurriculumTab('all'); setPhaseTab('all'); }} />
            {curriculumTabs.map(([name, count]) => (
              <TabBtn
                key={name}
                label={`${name} (${count})`}
                active={curriculumTab === name}
                onClick={() => { setCurriculumTab(name); setPhaseTab('all'); }}
              />
            ))}
          </div>
        </div>

        {/* Phase sub-tabs */}
        {curriculumTab !== 'all' && phaseTabs.length > 1 && (
          <div className="flex gap-1 overflow-x-auto mb-3">
            <PillBtn label="All phases" active={phaseTab === 'all'} onClick={() => setPhaseTab('all')} />
            {phaseTabs.map(([name, count]) => (
              <PillBtn key={name} label={`${name} (${count})`} active={phaseTab === name} onClick={() => setPhaseTab(name)} />
            ))}
          </div>
        )}

        {/* Grade filter */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="text-xs uppercase tracking-wide text-muted-foreground mr-1">Grade</span>
          <PillBtn label="All" active={gradeFilter === 'all'} onClick={() => setGradeFilter('all')} />
          {GRADES.map(g => (
            <PillBtn
              key={g}
              label={g}
              active={gradeFilter === g}
              onClick={() => setGradeFilter(g)}
              dim={!gradesPresent.has(g)}
            />
          ))}
        </div>

        {/* Search */}
        <div className="mb-6">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search name, email, SIS ID..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-xl bg-white border-gray-200" />
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-10 h-10 animate-spin" style={{ color: '#007A87' }} /></div>
        ) : error ? (
          <EmptyState title="Could not load students" description={error.message || 'Server error.'} />
        ) : filtered.length === 0 ? (
          <EmptyState title="No students match" description="Try clearing tabs or filters above." />
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <StudentTable
              students={filtered}
              averages={averages}
              onSelect={s => navigate(`/students/${s.id}`)}
              onEdit={s => { setEditingStudent(s); setShowForm(true); }}
              onDelete={s => setDeletingStudent(s)}
              onUpdate={quickUpdate}
            />
          </div>
        )}
      </div>

      <StudentFormDialog
        open={showForm}
        onOpenChange={setShowForm}
        student={editingStudent}
        onSave={handleSave}
        isSaving={createMutation.isPending || updateMutation.isPending}
      />

      <AlertDialog open={!!deletingStudent} onOpenChange={() => setDeletingStudent(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Student</AlertDialogTitle>
            <AlertDialogDescription>Delete {deletingStudent?.full_name}? This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteMutation.mutate(deletingStudent.id)} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function TabBtn({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors -mb-px ${
        active ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
      }`}
    >
      {label}
    </button>
  );
}

function PillBtn({ label, active, onClick, dim }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
        active
          ? 'bg-primary text-primary-foreground'
          : dim
            ? 'bg-muted/40 text-muted-foreground/50 hover:bg-muted'
            : 'bg-muted text-muted-foreground hover:bg-muted/70'
      }`}
    >
      {label}
    </button>
  );
}
