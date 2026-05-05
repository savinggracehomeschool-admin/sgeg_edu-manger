import React, { useState, useEffect, useMemo } from 'react';
import { api } from '@/api/apiClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, AlertTriangle } from 'lucide-react';

export default function GradingConfigDialog({ open, onClose, courseId, courseName, term, year }) {
  const [loading, setLoading]   = useState(false);
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState(null);
  const [groups, setGroups]     = useState([]); // [{ group_id, group_name, weight, included, group_weight (canvas default) }]

  useEffect(() => {
    if (!open || !courseId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [liveRes, savedRes] = await Promise.all([
          api.functions.invoke('getCourseAssignmentGroups', { course_id: courseId }),
          api.functions.invoke('getGradingConfig', { course_id: courseId, term, year }),
        ]);
        if (cancelled) return;
        const liveGroups = liveRes.data?.groups || [];
        const saved = new Map((savedRes.data?.config || []).map(c => [String(c.group_id), c]));
        const merged = liveGroups.map(g => {
          const s = saved.get(String(g.id));
          return {
            group_id: String(g.id),
            group_name: g.name,
            canvas_weight: g.group_weight,
            assignment_count: g.assignments.length,
            weight: s ? Number(s.weight) : Number(g.group_weight) || 0,
            included: s ? !!s.included : true,
          };
        });
        setGroups(merged);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, courseId, term, year]);

  const totalWeight = useMemo(() =>
    groups.filter(g => g.included).reduce((s, g) => s + (Number(g.weight) || 0), 0),
  [groups]);

  const setGroup = (id, patch) => setGroups(gs => gs.map(g => g.group_id === id ? { ...g, ...patch } : g));
  const normalise = () => {
    const incl = groups.filter(g => g.included);
    const sum = incl.reduce((s, g) => s + (Number(g.weight) || 0), 0);
    if (!sum) return;
    setGroups(gs => gs.map(g => g.included ? { ...g, weight: Math.round((Number(g.weight) / sum) * 100 * 10) / 10 } : g));
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.functions.invoke('setGradingConfig', {
        course_id: courseId,
        course_name: courseName,
        term, year,
        groups: groups.map(g => ({ group_id: g.group_id, group_name: g.group_name, weight: Number(g.weight) || 0, included: g.included })),
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => !saving && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Grading config — {courseName}</DialogTitle>
          <p className="text-xs text-muted-foreground">Term {term} · {year}. Set which assignment groups count toward the report mark and at what weight.</p>
        </DialogHeader>

        {loading ? (
          <div className="py-12 flex justify-center"><Loader2 className="w-8 h-8 animate-spin" /></div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-destructive/10 text-destructive flex items-start gap-2 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
          </div>
        ) : groups.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No assignment groups returned for this course.
          </div>
        ) : (
          <>
            <div className="border rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="text-left px-3 py-2 w-10">Use</th>
                    <th className="text-left px-3 py-2">Assignment Group</th>
                    <th className="text-right px-3 py-2 w-24">Canvas %</th>
                    <th className="text-right px-3 py-2 w-28">Weight (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map(g => (
                    <tr key={g.group_id} className={`border-t border-border ${!g.included ? 'opacity-40' : ''}`}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={g.included}
                          onChange={e => setGroup(g.group_id, { included: e.target.checked })}
                          className="h-4 w-4"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{g.group_name}</div>
                        <div className="text-xs text-muted-foreground">{g.assignment_count} assignment{g.assignment_count !== 1 ? 's' : ''}</div>
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-muted-foreground font-mono">{g.canvas_weight}</td>
                      <td className="px-3 py-2 text-right">
                        <Input
                          type="number" min={0} max={100} step={0.1}
                          value={g.weight}
                          onChange={e => setGroup(g.group_id, { weight: e.target.value })}
                          className="h-7 text-sm font-mono text-right"
                          disabled={!g.included}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className={totalWeight === 100 ? 'text-emerald-600' : 'text-amber-600'}>
                Total weight: <strong>{Math.round(totalWeight * 10) / 10}%</strong>
                {totalWeight !== 100 && ' (does not sum to 100)'}
              </span>
              <Button variant="ghost" size="sm" onClick={normalise} className="h-7">Normalise to 100%</Button>
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving || loading || groups.length === 0}>
            {saving ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Saving...</> : 'Save Config'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
