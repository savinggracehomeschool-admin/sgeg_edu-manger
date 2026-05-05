import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Loader2, EyeOff } from 'lucide-react';
import { TOGGLEABLE_PAGES, usePageVisibility, useUpdatePageVisibility } from '@/lib/pageVisibility';
import { useToast } from '@/components/ui/use-toast';

export default function PageVisibilityCard() {
  const { data, isLoading } = usePageVisibility();
  const updateMutation = useUpdatePageVisibility();
  const { toast } = useToast();

  const hidden = new Set(data?.hidden_pages || []);

  const handleToggle = (key, visible) => {
    const next = new Set(hidden);
    if (visible) next.delete(key); else next.add(key);
    updateMutation.mutate(Array.from(next), {
      onSuccess: () => toast({ title: 'Saved', description: 'Sidebar updated.', duration: 2000 }),
      onError: (err) => toast({ title: 'Failed', description: err.message, variant: 'destructive' }),
    });
  };

  return (
    <Card className="rounded-2xl bg-white border-gray-100 shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <EyeOff className="w-5 h-5" />
          Sidebar Pages
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground -mt-2 mb-2">
          Turn a page off to hide it from the sidebar. The page route stays active — this only affects visibility.
        </p>
        {isLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          TOGGLEABLE_PAGES.map((p) => {
            const isVisible = !hidden.has(p.key);
            return (
              <div key={p.key} className="flex items-center justify-between py-1.5">
                <div>
                  <p className="font-medium text-foreground">{p.label}</p>
                  <p className="text-xs text-muted-foreground">{p.path}</p>
                </div>
                <Switch
                  checked={isVisible}
                  onCheckedChange={(checked) => handleToggle(p.key, checked)}
                  disabled={updateMutation.isPending}
                />
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}