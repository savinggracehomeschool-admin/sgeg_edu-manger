import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Plus, X } from 'lucide-react';

const EMPTY = {
  full_name: '', email: '', phone: '', status: 'active',
  dob: '', sis_id: '', curriculum: '', phase: '', grade: '',
  enrollment_date: '', notes: '', custom_fields: {},
};

const PHASES = ['Foundation', 'Intermediate', 'Senior', 'FET'];

export default function StudentFormDialog({ open, onOpenChange, student, onSave, isSaving }) {
  const [form, setForm] = useState(EMPTY);
  const [customRows, setCustomRows] = useState([]);

  useEffect(() => {
    if (student) {
      const cf = student.custom_fields || {};
      setForm({
        ...EMPTY,
        ...student,
        dob: student.dob ? String(student.dob).slice(0, 10) : '',
        enrollment_date: student.enrollment_date ? String(student.enrollment_date).slice(0, 10) : '',
        custom_fields: cf,
      });
      setCustomRows(Object.entries(cf).map(([k, v]) => ({ k, v: String(v) })));
    } else {
      setForm(EMPTY);
      setCustomRows([]);
    }
  }, [student, open]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const custom_fields = customRows.reduce((acc, { k, v }) => { if (k.trim()) acc[k.trim()] = v; return acc; }, {});
    const payload = { ...form, custom_fields, dob: form.dob || null, enrollment_date: form.enrollment_date || null };
    onSave(payload);
  };

  const setField = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const addCustomRow = () => setCustomRows(r => [...r, { k: '', v: '' }]);
  const updateCustomRow = (i, key, val) => setCustomRows(r => r.map((row, idx) => idx === i ? { ...row, [key]: val } : row));
  const removeCustomRow = (i) => setCustomRows(r => r.filter((_, idx) => idx !== i));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{student ? 'Edit Student' : 'Add Student'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2 col-span-2">
              <Label>Full Name *</Label>
              <Input value={form.full_name} onChange={e => setField('full_name', e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Email *</Label>
              <Input type="email" value={form.email} onChange={e => setField('email', e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={e => setField('phone', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Date of Birth</Label>
              <Input type="date" value={form.dob} onChange={e => setField('dob', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>SIS ID</Label>
              <Input value={form.sis_id} onChange={e => setField('sis_id', e.target.value)} placeholder="School/Canvas SIS ID" />
            </div>
            <div className="space-y-2">
              <Label>Curriculum</Label>
              <Input value={form.curriculum} onChange={e => setField('curriculum', e.target.value)} placeholder="CAPS / Cambridge / IEB" />
            </div>
            <div className="space-y-2">
              <Label>Phase</Label>
              <Select value={form.phase || undefined} onValueChange={v => setField('phase', v)}>
                <SelectTrigger><SelectValue placeholder="Select phase" /></SelectTrigger>
                <SelectContent>
                  {PHASES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Grade</Label>
              <Input value={form.grade} onChange={e => setField('grade', e.target.value)} placeholder="R, 1, 2 ... 12" />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setField('status', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="graduated">Graduated</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Enrollment Date</Label>
              <Input type="date" value={form.enrollment_date} onChange={e => setField('enrollment_date', e.target.value)} />
            </div>
            <div className="space-y-2 col-span-2">
              <Label>Notes</Label>
              <Textarea value={form.notes || ''} onChange={e => setField('notes', e.target.value)} rows={2} />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t">
            <div className="flex items-center justify-between">
              <Label>Custom Fields</Label>
              <Button type="button" variant="ghost" size="sm" onClick={addCustomRow} className="gap-1 h-7">
                <Plus className="w-3 h-3" /> Add field
              </Button>
            </div>
            {customRows.length === 0 ? (
              <p className="text-xs text-muted-foreground">No custom fields. Add anything you need on the report (e.g. parent_name, medical_notes).</p>
            ) : (
              <div className="space-y-2">
                {customRows.map((row, i) => (
                  <div key={i} className="flex gap-2">
                    <Input placeholder="Field name" value={row.k} onChange={e => updateCustomRow(i, 'k', e.target.value)} className="flex-1" />
                    <Input placeholder="Value" value={row.v} onChange={e => updateCustomRow(i, 'v', e.target.value)} className="flex-1" />
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={() => removeCustomRow(i)}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isSaving}>{isSaving ? 'Saving...' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
