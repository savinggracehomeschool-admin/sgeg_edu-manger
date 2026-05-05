import React, { useState } from 'react';
import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Save, Clock, UserPlus, Trash2, Users, Zap, KeyRound } from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import PageVisibilityCard from '../components/settings/PageVisibilityCard';

const INTERVAL_OPTIONS = [
  { value: '30',   label: 'Every 30 minutes' },
  { value: '60',   label: 'Every 1 hour' },
  { value: '120',  label: 'Every 2 hours' },
  { value: '240',  label: 'Every 4 hours' },
  { value: '1440', label: 'Once daily' },
];

// ── User Management Card ──────────────────────────────────────────────────────
function UserManagementCard() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [newEmail, setNewEmail]       = useState('');
  const [newName, setNewName]         = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole]         = useState('viewer');
  const [resetId, setResetId]         = useState(null);
  const [resetPassword, setResetPassword] = useState('');

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['app-users'],
    queryFn: async () => {
      const res = await fetch('/api/auth/users', {
        headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
      });
      if (!res.ok) throw new Error('Failed to load users');
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      const res = await fetch('/api/auth/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('auth_token')}`,
        },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create user');
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['app-users'] });
      setNewEmail(''); setNewName(''); setNewPassword(''); setNewRole('viewer');
      toast({ title: 'User created', description: `${newEmail} can now log in.`, duration: 3000 });
    },
    onError: (err) => toast({ title: 'Failed', description: err.message, variant: 'destructive', duration: 4000 }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const res = await fetch(`/api/auth/users/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to delete user');
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['app-users'] });
      toast({ title: 'User removed', duration: 2000 });
    },
    onError: (err) => toast({ title: 'Failed', description: err.message, variant: 'destructive', duration: 4000 }),
  });

  const resetMutation = useMutation({
    mutationFn: async ({ id, password }) => {
      const res = await fetch(`/api/auth/users/${id}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('auth_token')}`,
        },
        body: JSON.stringify({ password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to reset password');
      return json;
    },
    onSuccess: () => {
      setResetId(null); setResetPassword('');
      toast({ title: 'Password updated', duration: 2000 });
    },
    onError: (err) => toast({ title: 'Failed', description: err.message, variant: 'destructive', duration: 4000 }),
  });

  const handleCreate = () => {
    if (!newEmail.trim() || !newPassword.trim()) return;
    createMutation.mutate({ email: newEmail.trim(), password: newPassword, full_name: newName.trim(), role: newRole });
  };

  return (
    <Card className="rounded-2xl bg-white border-gray-100 shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="w-5 h-5" />
          App Users
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground -mt-2">
          Only accounts you create here can log in. Users cannot self-register.
        </p>

        {/* Existing users */}
        {isLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-2">
            {users.map(u => (
              <div key={u.id} className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{u.full_name || '—'}</p>
                    <p className="text-xs text-gray-400 truncate">{u.email} · {u.role}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setResetId(resetId === u.id ? null : u.id)}
                      className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-gray-700 transition-colors"
                      title="Reset password"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(u.id)}
                      disabled={deleteMutation.isPending}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600 transition-colors"
                      title="Remove user"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {resetId === u.id && (
                  <div className="flex gap-2 mt-2 pt-2 border-t border-gray-200">
                    <Input
                      type="password"
                      placeholder="New password"
                      value={resetPassword}
                      onChange={e => setResetPassword(e.target.value)}
                      className="text-xs h-8"
                    />
                    <Button
                      size="sm"
                      className="h-8 text-xs shrink-0"
                      disabled={!resetPassword || resetMutation.isPending}
                      onClick={() => resetMutation.mutate({ id: u.id, password: resetPassword })}
                    >
                      {resetMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Update'}
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {users.length === 0 && (
              <p className="text-sm text-muted-foreground italic">No users yet.</p>
            )}
          </div>
        )}

        {/* Add new user */}
        <div className="pt-2 border-t space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Add new user</p>
          <div className="flex gap-2 flex-wrap">
            <Input
              placeholder="Full name"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="flex-1 min-w-32"
            />
            <Input
              placeholder="Email"
              type="email"
              value={newEmail}
              onChange={e => setNewEmail(e.target.value)}
              className="flex-1 min-w-40"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            <Input
              placeholder="Password"
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              className="flex-1 min-w-32"
              onKeyDown={e => e.key === 'Enter' && handleCreate()}
            />
            <Select value={newRole} onValueChange={setNewRole}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="viewer">Viewer</SelectItem>
              </SelectContent>
            </Select>
            <Button
              onClick={handleCreate}
              disabled={!newEmail || !newPassword || createMutation.isPending}
              className="gap-2 shrink-0"
            >
              {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              Add User
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main Settings page ────────────────────────────────────────────────────────
export default function Settings() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [syncIntervalMinutes, setSyncIntervalMinutes] = useState('60');
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [monitoredStaff, setMonitoredStaff] = useState([]);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffId, setNewStaffId] = useState('');

  const { data: settings, isLoading } = useQuery({
    queryKey: ['sync-settings'],
    queryFn: async () => {
      const res = await api.functions.invoke('getSettings', {});
      return res.data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data) => {
      return await api.functions.invoke('updateSettings', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sync-settings'] });
      toast({ title: 'Settings saved', description: 'Sync schedule updated.', duration: 3000 });
    },
    onError: (err) => {
      toast({ title: 'Failed to save', description: err.message, variant: 'destructive' });
    },
  });

  React.useEffect(() => {
    if (settings) {
      setSyncIntervalMinutes(String(settings.sync_interval_minutes ?? 60));
      setSyncEnabled(settings.enabled !== false);
      setMonitoredStaff(settings.monitored_staff || []);
    }
  }, [settings]);

  const handleAddStaff = () => {
    if (!newStaffName.trim() || !newStaffId.trim()) return;
    if (monitoredStaff.some(s => String(s.canvasId) === newStaffId.trim())) return;
    setMonitoredStaff(prev => [...prev, { canvasId: newStaffId.trim(), name: newStaffName.trim() }]);
    setNewStaffName('');
    setNewStaffId('');
  };

  const handleRemoveStaff = (canvasId) => {
    setMonitoredStaff(prev => prev.filter(s => String(s.canvasId) !== String(canvasId)));
  };

  const handleSave = () => {
    updateMutation.mutate({
      sync_interval_minutes: Number(syncIntervalMinutes),
      enabled: syncEnabled,
      monitored_staff: monitoredStaff,
    });
  };

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Manage users, sync schedules, and app preferences."
      />

      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <div className="max-w-2xl space-y-6">

          {/* User Management */}
          <UserManagementCard />

          {/* Sync Schedule */}
          <Card className="rounded-2xl bg-white border-gray-100 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="w-5 h-5" />
                Automatic Sync Schedule
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-foreground">Enable automatic sync</p>
                      <p className="text-sm text-muted-foreground">
                        Automatically sync staff courses from Canvas every 30 minutes via Render cron.
                      </p>
                    </div>
                    <Switch checked={syncEnabled} onCheckedChange={setSyncEnabled} />
                  </div>

                  {syncEnabled && (
                    <div className="space-y-4 pt-4 border-t">
                      <div className="space-y-2">
                        <p className="font-semibold text-foreground">Sync frequency</p>
                        <Select value={syncIntervalMinutes} onValueChange={setSyncIntervalMinutes}>
                          <SelectTrigger className="w-52">
                            <SelectValue placeholder="Select frequency" />
                          </SelectTrigger>
                          <SelectContent>
                            {INTERVAL_OPTIONS.map(opt => (
                              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {settings?.last_run_at && (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          Last sync: {new Date(settings.last_run_at).toLocaleString()}
                        </div>
                      )}
                    </div>
                  )}

                  <Button onClick={handleSave} disabled={updateMutation.isPending} className="gap-2">
                    {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {updateMutation.isPending ? 'Saving...' : 'Save Settings'}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          {/* Monitored Staff */}
          <Card className="rounded-2xl bg-white border-gray-100 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                Monitored Staff
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Only these staff members are synced from Canvas. Add their Canvas User ID and display name.
                  </p>
                  <div className="space-y-2">
                    {monitoredStaff.length === 0 && (
                      <p className="text-sm text-muted-foreground italic">No staff configured — add at least one to enable sync.</p>
                    )}
                    {monitoredStaff.map(s => (
                      <div key={s.canvasId} className="flex items-center justify-between p-3 rounded-lg border border-gray-100 bg-gray-50">
                        <div>
                          <span className="font-medium text-sm">{s.name}</span>
                          <span className="text-xs text-muted-foreground ml-2">Canvas ID: {s.canvasId}</span>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => handleRemoveStaff(s.canvasId)} className="text-destructive hover:text-destructive">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-2 border-t">
                    <Input placeholder="Canvas User ID" value={newStaffId} onChange={e => setNewStaffId(e.target.value)} className="w-36" />
                    <Input placeholder="Display name" value={newStaffName} onChange={e => setNewStaffName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddStaff()} />
                    <Button variant="outline" onClick={handleAddStaff} className="gap-2 shrink-0">
                      <UserPlus className="w-4 h-4" /> Add
                    </Button>
                  </div>
                  <Button onClick={handleSave} disabled={updateMutation.isPending} className="gap-2">
                    {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {updateMutation.isPending ? 'Saving...' : 'Save Staff List'}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          <PageVisibilityCard />
        </div>
      </div>
    </div>
  );
}
