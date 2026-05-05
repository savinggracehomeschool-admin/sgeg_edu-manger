import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { UserPlus, UserMinus, ArrowRightLeft, FolderInput, Loader2 } from 'lucide-react';

export default function BulkActionBar({ selectedCount, teachers, subAccounts, onExecute, isExecuting, disabled }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [action, setAction] = useState(null);
  const [teacherId, setTeacherId] = useState('');
  const [newTeacherId, setNewTeacherId] = useState('');
  const [subAccountId, setSubAccountId] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');

  const openDialog = (act) => {
    setAction(act);
    setTeacherId('');
    setNewTeacherId('');
    setSubAccountId('');
    setTeacherSearch('');
    setDialogOpen(true);
  };

  const handleConfirm = () => {
    onExecute({ action, teacher_id: teacherId, new_teacher_id: newTeacherId, subaccount_id: subAccountId });
    setDialogOpen(false);
  };

  const isValid = () => {
    if (action === 'assign') return !!teacherId;
    if (action === 'remove') return !!teacherId;
    if (action === 'replace') return !!teacherId && !!newTeacherId;
    if (action === 'move') return !!subAccountId;
    return false;
  };

  const actionLabels = {
    assign: 'Assign Teacher',
    remove: 'Remove Teacher',
    replace: 'Replace Teacher',
    move: 'Move Sub-Account',
  };

  const filteredTeachers = teachers.filter(t => {
    if (!teacherSearch) return true;
    const q = teacherSearch.toLowerCase();
    return (t.user_name || '').toLowerCase().includes(q) || (t.user_email || '').toLowerCase().includes(q);
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-muted-foreground mr-2">
          {selectedCount} selected
        </span>
        <Button size="sm" variant="outline" disabled={selectedCount === 0 || disabled} onClick={() => openDialog('assign')}>
          <UserPlus className="w-4 h-4 mr-1" /> Assign
        </Button>
        <Button size="sm" variant="outline" disabled={selectedCount === 0 || disabled} onClick={() => openDialog('remove')}>
          <UserMinus className="w-4 h-4 mr-1" /> Remove
        </Button>
        <Button size="sm" variant="outline" disabled={selectedCount === 0 || disabled} onClick={() => openDialog('replace')}>
          <ArrowRightLeft className="w-4 h-4 mr-1" /> Replace
        </Button>
        <Button size="sm" variant="outline" disabled={selectedCount === 0 || disabled} onClick={() => openDialog('move')}>
          <FolderInput className="w-4 h-4 mr-1" /> Move
        </Button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{actionLabels[action]} — {selectedCount} course{selectedCount !== 1 ? 's' : ''}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {(action === 'assign' || action === 'remove' || action === 'replace') && (
              <div>
                <label className="text-sm font-medium mb-1 block">
                  {action === 'replace' ? 'Current Teacher' : 'Teacher'}
                </label>
                <Input
                  placeholder="Search teachers..."
                  value={teacherSearch}
                  onChange={e => setTeacherSearch(e.target.value)}
                  className="mb-2"
                />
                <Select value={teacherId} onValueChange={setTeacherId}>
                  <SelectTrigger><SelectValue placeholder="Select teacher" /></SelectTrigger>
                  <SelectContent>
                    {filteredTeachers.map(t => (
                      <SelectItem key={t.user_id} value={t.user_id}>
                        {t.user_name || t.user_email} {t.user_id ? `(${t.user_id})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {action === 'replace' && (
              <div>
                <label className="text-sm font-medium mb-1 block">New Teacher</label>
                <Select value={newTeacherId} onValueChange={setNewTeacherId}>
                  <SelectTrigger><SelectValue placeholder="Select new teacher" /></SelectTrigger>
                  <SelectContent>
                    {teachers.map(t => (
                      <SelectItem key={t.user_id} value={t.user_id}>
                        {t.user_name || t.user_email} {t.user_id ? `(${t.user_id})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {action === 'move' && (
              <div>
                <label className="text-sm font-medium mb-1 block">Target Sub-Account</label>
                <Select value={subAccountId} onValueChange={setSubAccountId}>
                  <SelectTrigger><SelectValue placeholder="Select sub-account" /></SelectTrigger>
                  <SelectContent>
                    {subAccounts.map(sa => (
                      <SelectItem key={sa.account_id} value={sa.account_id}>{sa.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleConfirm} disabled={!isValid() || isExecuting}>
              {isExecuting ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Running...</> : `Confirm ${actionLabels[action]}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}