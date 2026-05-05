import React, { useState, useEffect } from 'react';
import { api } from '@/api/apiClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Loader2, CheckCircle2, XCircle, ExternalLink, Upload } from 'lucide-react';

export default function CanvasPublishModal({ uploadData, onClose }) {
  const [courseId, setCourseId] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');

  const quizzes = uploadData?.generated_quizzes || [];

  // Pass raw quiz data — backend handles all Canvas formatting
  const buildPayload = () => quizzes;

  const handlePublish = async () => {
    if (!courseId.trim()) { setError('Please enter a Canvas Course ID.'); return; }
    setError('');
    setPublishing(true);
    setResults(null);
    try {
      const response = await api.functions.invoke('publishToCanvas', {
        course_id: courseId.trim(),
        quizzes: buildPayload(),
      });
      if (response.data?.error) {
        setError(`Error: ${response.data.error}`);
      } else {
        setResults(response.data.results || []);
      }
    } catch (err) {
      setError(`Request failed: ${err?.response?.data?.error || err?.message || 'Unknown error'}`);
    }
    setPublishing(false);
  };

  const successCount = results?.filter(r => r.status === 'published').length || 0;
  const errorCount = results?.filter(r => r.status === 'error').length || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b flex items-center justify-between" style={{ background: '#002d72' }}>
          <div>
            <h2 className="text-lg font-black text-white">Publish to Canvas LMS</h2>
            <p className="text-white/60 text-xs mt-0.5">{quizzes.length} quizzes · {uploadData?.grade} · {uploadData?.subject}</p>
          </div>
          <button onClick={onClose} className="text-white/60 hover:text-white text-2xl leading-none">×</button>
        </div>

        <div className="p-6 space-y-5">
          {/* Course ID input */}
          {!results && (
            <>
              <div className="space-y-2">
                <Label htmlFor="course-id">Canvas Course ID</Label>
                <Input
                  id="course-id"
                  placeholder="e.g. 12345"
                  value={courseId}
                  onChange={e => setCourseId(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Find it in your Canvas course URL: <code className="bg-muted px-1 rounded">/courses/<strong>12345</strong></code>
                </p>
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              {/* Quiz list preview */}
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {quizzes.map((q, i) => (
                  <div key={i} className="flex items-center gap-3 p-2.5 bg-muted/50 rounded-lg text-sm">
                    <div className="w-6 h-6 rounded-md bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0">{i + 1}</div>
                    <span className="flex-1 truncate font-medium">{q.quiz_title}</span>
                    <Badge variant="outline" className="text-[10px] shrink-0">{q.page_reference || q.day_label}</Badge>
                    <span className="text-xs text-muted-foreground shrink-0">{q.questions?.length || 0}q</span>
                  </div>
                ))}
              </div>

              <Button
                onClick={handlePublish}
                disabled={publishing || !courseId.trim()}
                className="w-full h-11 font-bold gap-2 bg-secondary text-secondary-foreground hover:bg-secondary/90"
              >
                {publishing ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Publishing {quizzes.length} quizzes...</>
                ) : (
                  <><Upload className="w-4 h-4" /> Publish All to Canvas</>
                )}
              </Button>
            </>
          )}

          {/* Results */}
          {results && (
            <div className="space-y-4">
              <div className="flex gap-3">
                {successCount > 0 && (
                  <div className="flex-1 p-3 bg-green-50 border border-green-200 rounded-xl text-center">
                    <p className="text-2xl font-black text-green-700">{successCount}</p>
                    <p className="text-xs text-green-600 font-semibold">Published ✅</p>
                  </div>
                )}
                {errorCount > 0 && (
                  <div className="flex-1 p-3 bg-red-50 border border-red-200 rounded-xl text-center">
                    <p className="text-2xl font-black text-red-700">{errorCount}</p>
                    <p className="text-xs text-red-600 font-semibold">Failed ❌</p>
                  </div>
                )}
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {results.map((r, i) => (
                  <div key={i} className={`flex items-center gap-3 p-3 rounded-xl border text-sm ${r.status === 'published' ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                    {r.status === 'published'
                      ? <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                      : <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                    }
                    <span className="flex-1 font-medium truncate">{r.quiz_title}</span>
                    {r.url && (
                      <a href={r.url} target="_blank" rel="noreferrer" className="text-primary hover:underline flex items-center gap-1 text-xs shrink-0">
                        View <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {r.error && <span className="text-red-600 text-xs break-all">{r.error}</span>}
                  </div>
                ))}
              </div>

              <Button variant="outline" onClick={onClose} className="w-full">Done</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}