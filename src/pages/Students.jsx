import React, { useState } from 'react';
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

export default function Students() {
  const [showForm, setShowForm] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [deletingStudent, setDeletingStudent] = useState(null);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: students = [], isLoading, error } = useQuery({
    queryKey: ['students-local'],
    queryFn: () => api.entities.Student.list('full_name', 1000),
  });

  const syncMutation = useMutation({
    mutationFn: () => api.functions.invoke('syncCanvasStudents', {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['students-local'] });
      toast({ title: 'Synced', description: `${res.data?.upserted || 0} students from Canvas.`, duration: 3000 });
    },
    onError: (err) => {
      toast({ title: 'Sync failed', description: err.message, variant: 'destructive', duration: 5000 });
    },
  });

  const createMutation = useMutation({
    mutationFn: data => api.entities.Student.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['students-local'] }); setShowForm(false); }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => api.entities.Student.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['students-local'] }); setShowForm(false); setEditingStudent(null); }
  });

  const deleteMutation = useMutation({
    mutationFn: id => api.entities.Student.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['students-local'] }); setDeletingStudent(null); }
  });

  const filtered = students.filter(s => {
    const q = search.toLowerCase();
    return (s.full_name || '').toLowerCase().includes(q)
        || (s.email || '').toLowerCase().includes(q)
        || (s.curriculum || '').toLowerCase().includes(q)
        || (s.phase || '').toLowerCase().includes(q);
  });

  const handleSave = (data) => {
    if (editingStudent) updateMutation.mutate({ id: editingStudent.id, data });
    else createMutation.mutate(data);
  };

  const withDob = students.filter(s => s.dob).length;

  return (
    <div>
      <PageHeader
        title="Students"
        description={`${students.length} total · ${withDob} with DOB`}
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
        <div className="mb-6">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search name, email, curriculum, phase..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-xl bg-white border-gray-200" />
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-10 h-10 animate-spin" style={{ color: '#007A87' }} /></div>
        ) : error ? (
          <EmptyState title="Could not load students" description={error.message || 'Server error.'} />
        ) : filtered.length === 0 ? (
          <EmptyState title="No students yet" description='Click "Sync from Canvas" to pull all students from your Canvas account.' />
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <StudentTable
              students={filtered}
              onSelect={s => navigate(`/students/${s.id}`)}
              onEdit={s => { setEditingStudent(s); setShowForm(true); }}
              onDelete={s => setDeletingStudent(s)}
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
