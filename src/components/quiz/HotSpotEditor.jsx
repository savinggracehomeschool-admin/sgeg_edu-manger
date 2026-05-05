import React, { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2, MousePointerClick } from 'lucide-react';

export default function HotSpotEditor({ question, onChange, imageUrl }) {
  const imgRef = useRef(null);
  const [placingSpot, setPlacingSpot] = useState(false);
  const [newLabel, setNewLabel] = useState('');

  const handleImageClick = (e) => {
    if (!placingSpot || !newLabel.trim()) return;

    const rect = imgRef.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);

    const newSpot = { label: newLabel.trim(), x, y, radius: 5 };
    onChange({
      ...question,
      hot_spots: [...(question.hot_spots || []), newSpot],
    });
    setNewLabel('');
    setPlacingSpot(false);
  };

  const removeSpot = (index) => {
    const updated = [...(question.hot_spots || [])];
    updated.splice(index, 1);
    onChange({ ...question, hot_spots: updated });
  };

  return (
    <div className="space-y-4">
      {/* Image with hot spots */}
      {imageUrl && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Input
              placeholder="Label for spot (e.g., Hot Pot)"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="flex-1"
            />
            <Button
              type="button"
              variant={placingSpot ? 'default' : 'outline'}
              onClick={() => setPlacingSpot(!placingSpot)}
              disabled={!newLabel.trim()}
              className="gap-2 shrink-0"
            >
              <MousePointerClick className="w-4 h-4" />
              {placingSpot ? 'Click image...' : 'Place Spot'}
            </Button>
          </div>

          <div
            className={`relative rounded-xl overflow-hidden border-2 ${placingSpot ? 'border-secondary cursor-crosshair' : 'border-border'}`}
            onClick={handleImageClick}
          >
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Workbook page"
              className="w-full"
              draggable={false}
            />
            {(question.hot_spots || []).map((spot, i) => (
              <div
                key={i}
                className="absolute w-8 h-8 -ml-4 -mt-4 rounded-full bg-secondary/80 border-2 border-primary flex items-center justify-center text-[10px] font-bold text-primary shadow-lg"
                style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                title={spot.label}
              >
                {i + 1}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Spot list */}
      {(question.hot_spots || []).length > 0 && (
        <div className="space-y-2">
          <Label className="text-sm font-medium">Hot Spots</Label>
          {(question.hot_spots || []).map((spot, i) => (
            <div key={i} className="flex items-center gap-3 p-3 bg-muted rounded-lg">
              <div className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center text-xs font-bold text-primary shrink-0">
                {i + 1}
              </div>
              <span className="text-sm font-medium flex-1">{spot.label}</span>
              <span className="text-xs text-muted-foreground">x:{spot.x}% y:{spot.y}%</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => removeSpot(i)} className="h-7 w-7 p-0 text-destructive">
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {!imageUrl && (
        <div className="text-center py-8 text-muted-foreground text-sm">
          Upload a workbook image on the quiz to place hot spots
        </div>
      )}
    </div>
  );
}