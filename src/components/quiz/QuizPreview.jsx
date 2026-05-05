import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MousePointerClick, Layers, Volume2 } from 'lucide-react';

export default function QuizPreview({ quiz }) {
  const questions = quiz.questions || [];

  if (questions.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm">
        No questions to preview yet. Add some questions first!
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {questions.map((q, i) => (
        <Card key={q.id || i} className="border shadow-sm overflow-hidden">
          <div className="bg-primary px-4 py-2 flex items-center justify-between">
            <span className="text-primary-foreground text-sm font-semibold">
              Question {i + 1}
            </span>
            <div className="flex items-center gap-2">
              <Badge className="bg-primary-foreground/20 text-primary-foreground text-xs">
                {q.type === 'hot_spot' ? (
                  <><MousePointerClick className="w-3 h-3 mr-1" />Hot Spot</>
                ) : (
                  <><Layers className="w-3 h-3 mr-1" />Matching</>
                )}
              </Badge>
              <Badge className="bg-secondary text-secondary-foreground text-xs">
                {q.points || 1} pt
              </Badge>
            </div>
          </div>
          <CardContent className="p-4 space-y-3">
            <p className="text-lg font-medium">
              {q.emoji} {q.question_text}
            </p>

            {q.audio_prompt && (
              <div className="flex items-start gap-2 p-3 bg-primary/5 rounded-lg text-sm">
                <Volume2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-medium text-primary mb-0.5">Audio Script:</p>
                  <p className="text-muted-foreground italic">"{q.audio_prompt}"</p>
                </div>
              </div>
            )}

            {q.type === 'hot_spot' && (q.hot_spots || []).length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Target spots:</p>
                {q.hot_spots.map((s, j) => (
                  <div key={j} className="flex items-center gap-2 text-sm">
                    <div className="w-5 h-5 rounded-full bg-secondary flex items-center justify-center text-[10px] font-bold text-primary">
                      {j + 1}
                    </div>
                    <span>{s.label}</span>
                    <span className="text-muted-foreground text-xs">(x:{s.x}%, y:{s.y}%)</span>
                  </div>
                ))}
              </div>
            )}

            {q.type === 'matching' && (q.matches || []).length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Match pairs:</p>
                {q.matches.map((m, j) => (
                  <div key={j} className="flex items-center gap-2 text-sm">
                    <span className="font-medium px-2 py-0.5 bg-muted rounded">{m.text}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-medium px-2 py-0.5 bg-secondary/30 rounded">{m.match_text}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-4 pt-2 border-t text-xs">
              {q.success_feedback && (
                <div className="flex-1">
                  <span className="text-green-600 font-medium">✅ </span>
                  <span className="text-muted-foreground">{q.success_feedback}</span>
                </div>
              )}
              {q.try_again_feedback && (
                <div className="flex-1">
                  <span className="text-amber-600 font-medium">🔄 </span>
                  <span className="text-muted-foreground">{q.try_again_feedback}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}