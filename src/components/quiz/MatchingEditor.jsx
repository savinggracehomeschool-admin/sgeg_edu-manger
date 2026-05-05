import React from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Plus, Trash2, ArrowRight } from 'lucide-react';

export default function MatchingEditor({ question, onChange }) {
  const matches = question.matches || [];

  const addMatch = () => {
    onChange({
      ...question,
      matches: [...matches, { text: '', match_text: '', match_id: matches.length + 1 }],
    });
  };

  const updateMatch = (index, field, value) => {
    const updated = [...matches];
    updated[index] = { ...updated[index], [field]: value };
    onChange({ ...question, matches: updated });
  };

  const removeMatch = (index) => {
    const updated = matches.filter((_, i) => i !== index);
    onChange({ ...question, matches: updated });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-medium">Match Pairs</Label>
        <Button type="button" variant="outline" size="sm" onClick={addMatch} className="gap-1 text-xs">
          <Plus className="w-3.5 h-3.5" />
          Add Pair
        </Button>
      </div>

      {matches.length === 0 && (
        <div className="text-center py-8 text-muted-foreground text-sm border-2 border-dashed rounded-xl">
          Add matching pairs for learners to connect
        </div>
      )}

      <div className="space-y-3">
        {matches.map((match, i) => (
          <div key={i} className="flex items-center gap-2 p-3 bg-muted rounded-lg">
            <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-xs font-bold text-primary-foreground shrink-0">
              {i + 1}
            </div>
            <Input
              placeholder="Item (e.g., Hot Pot)"
              value={match.text}
              onChange={(e) => updateMatch(i, 'text', e.target.value)}
              className="flex-1 bg-background"
            />
            <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
            <Input
              placeholder="Match (e.g., Stove)"
              value={match.match_text}
              onChange={(e) => updateMatch(i, 'match_text', e.target.value)}
              className="flex-1 bg-background"
            />
            <Button type="button" variant="ghost" size="sm" onClick={() => removeMatch(i)} className="h-8 w-8 p-0 text-destructive shrink-0">
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}