import React, { useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, ChevronUp, Trash2, MousePointerClick, Layers, ListChecks, Image } from 'lucide-react';
import HotSpotEditor from './HotSpotEditor';
import MatchingEditor from './MatchingEditor';

const COGNITIVE_COLORS = {
  lower: 'bg-green-100 text-green-700',
  middle: 'bg-yellow-100 text-yellow-700',
  higher: 'bg-red-100 text-red-700',
};

function MultipleChoiceEditor({ question, onChange }) {
  const choices = question.choices || [
    { label: 'A', text: '' },
    { label: 'B', text: '' },
    { label: 'C', text: '' },
    { label: 'D', text: '' },
  ];

  const updateChoice = (idx, text) => {
    const updated = [...choices];
    updated[idx] = { ...updated[idx], text };
    onChange({ ...question, choices: updated });
  };

  return (
    <div className="space-y-3">
      {/* Story / passage */}
      <div className="space-y-1.5">
        <Label className="text-xs">Story / Reading Passage (optional)</Label>
        <Textarea
          placeholder="Paste a short paragraph that learners must read, then answer questions about..."
          value={question.story || ''}
          onChange={(e) => onChange({ ...question, story: e.target.value })}
          rows={3}
          className="text-sm bg-blue-50/50 border-blue-200"
        />
      </div>

      {/* Image URL */}
      <div className="space-y-1.5">
        <Label className="text-xs flex items-center gap-1">
          <Image className="w-3 h-3" />
          Image URL (optional)
        </Label>
        <Input
          placeholder="https://..."
          value={question.image_url || ''}
          onChange={(e) => onChange({ ...question, image_url: e.target.value })}
          className="text-xs"
        />
        {question.image_url && (
          <img src={question.image_url} alt="Question" className="rounded border max-h-32 object-cover" />
        )}
      </div>

      {/* Choices */}
      <div className="space-y-2">
        <Label className="text-xs">Answer Choices</Label>
        {choices.map((ch, idx) => (
          <div key={ch.label} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...question, correct_answer: ch.label })}
              className={`w-8 h-8 rounded-full font-bold text-sm shrink-0 border-2 transition-all ${
                question.correct_answer === ch.label
                  ? 'bg-green-500 text-white border-green-500 scale-110'
                  : 'bg-muted text-muted-foreground border-transparent hover:border-green-300'
              }`}
              title="Click to mark as correct answer"
            >
              {ch.label}
            </button>
            <Input
              placeholder={`Option ${ch.label}`}
              value={ch.text}
              onChange={(e) => updateChoice(idx, e.target.value)}
              className="flex-1 text-sm"
            />
            {question.correct_answer === ch.label && (
              <Badge className="bg-green-100 text-green-700 text-[10px] shrink-0">Correct</Badge>
            )}
          </div>
        ))}
        <p className="text-[10px] text-muted-foreground">Click the letter button to mark the correct answer.</p>
      </div>
    </div>
  );
}

export default function QuestionEditor({ question, index, onChange, onDelete, imageUrl }) {
  const [open, setOpen] = useState(true);

  const handleChange = (field, value) => {
    onChange({ ...question, [field]: value });
  };

  const cogBadge = question.cognitive_level ? (
    <Badge className={`text-[9px] px-1 py-0 ${COGNITIVE_COLORS[question.cognitive_level] || 'bg-muted text-muted-foreground'}`}>
      {question.cognitive_level}
    </Badge>
  ) : null;

  return (
    <Card className="border shadow-sm">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CardHeader className="p-4 pb-3">
          <div className="flex items-center justify-between">
            <CollapsibleTrigger className="flex items-center gap-3 flex-1 text-left">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-sm font-bold text-primary-foreground shrink-0">
                {index + 1}
              </div>
              <div className="flex-1 min-w-0 space-y-0.5">
                <p className="font-semibold text-sm truncate">
                  {question.question_text || 'New Question'}
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground capitalize">
                    {question.type?.replace('_', ' ') || 'No type'}
                  </span>
                  {cogBadge}
                  {question.correct_answer && (
                    <Badge variant="outline" className="text-[9px] px-1 py-0">
                      ✓ {question.correct_answer}
                    </Badge>
                  )}
                </div>
              </div>
              {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </CollapsibleTrigger>
            <Button type="button" variant="ghost" size="sm" onClick={onDelete} className="h-8 w-8 p-0 text-destructive ml-2">
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="p-4 pt-0 space-y-4">
            {/* Question Type */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Question Type</Label>
                <Select value={question.type || ''} onValueChange={(v) => handleChange('type', v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="multiple_choice">
                      <span className="flex items-center gap-2">
                        <ListChecks className="w-4 h-4" />
                        Multiple Choice (A-D)
                      </span>
                    </SelectItem>
                    <SelectItem value="matching">
                      <span className="flex items-center gap-2">
                        <Layers className="w-4 h-4" />
                        Matching
                      </span>
                    </SelectItem>
                    <SelectItem value="hot_spot">
                      <span className="flex items-center gap-2">
                        <MousePointerClick className="w-4 h-4" />
                        Hot Spot
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Cognitive Level</Label>
                <Select
                  value={question.cognitive_level || ''}
                  onValueChange={(v) => handleChange('cognitive_level', v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="lower">🟢 Lower Order</SelectItem>
                    <SelectItem value="middle">🟡 Middle Order</SelectItem>
                    <SelectItem value="higher">🔴 Higher Order</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Question Text */}
            {question.type !== 'multiple_choice' && (
              <div className="space-y-1.5">
                <Label className="text-xs">Question Text</Label>
                <Textarea
                  placeholder='e.g., "What is the main idea of the passage?"'
                  value={question.question_text || ''}
                  onChange={(e) => handleChange('question_text', e.target.value)}
                  rows={2}
                />
              </div>
            )}

            {/* Multiple Choice editor */}
            {question.type === 'multiple_choice' && (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs">Question Text</Label>
                  <Textarea
                    placeholder='e.g., "Based on the passage, what does the word &quot;anxious&quot; mean?"'
                    value={question.question_text || ''}
                    onChange={(e) => handleChange('question_text', e.target.value)}
                    rows={2}
                  />
                </div>
                <MultipleChoiceEditor question={question} onChange={onChange} />
              </>
            )}

            {/* Audio Prompt (for non-MC types) */}
            {question.type !== 'multiple_choice' && (
              <div className="space-y-1.5">
                <Label className="text-xs">🎤 Audio Prompt Script</Label>
                <Textarea
                  placeholder='e.g., "Hi learner, can you find the hot pot on the stove? Tap it!"'
                  value={question.audio_prompt || ''}
                  onChange={(e) => handleChange('audio_prompt', e.target.value)}
                  rows={2}
                  className="bg-primary/5 border-primary/20"
                />
              </div>
            )}

            {/* Type-specific editors */}
            {question.type === 'hot_spot' && (
              <HotSpotEditor question={question} onChange={onChange} imageUrl={imageUrl} />
            )}
            {question.type === 'matching' && (
              <MatchingEditor question={question} onChange={onChange} />
            )}

            {/* Feedback */}
            {question.type !== 'multiple_choice' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">✅ Success Feedback</Label>
                  <Input
                    placeholder="🌟 Well done!"
                    value={question.success_feedback || ''}
                    onChange={(e) => handleChange('success_feedback', e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">🔄 Try Again Feedback</Label>
                  <Input
                    placeholder="Almost! Try again."
                    value={question.try_again_feedback || ''}
                    onChange={(e) => handleChange('try_again_feedback', e.target.value)}
                  />
                </div>
              </div>
            )}

            {/* Points */}
            <div className="w-24 space-y-1.5">
              <Label className="text-xs">Points</Label>
              <Input
                type="number"
                min={0}
                value={question.points || 1}
                onChange={(e) => handleChange('points', parseInt(e.target.value) || 1)}
              />
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
