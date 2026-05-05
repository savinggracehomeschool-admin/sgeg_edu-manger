import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Plus, Save, Eye, Download, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import QuestionEditor from '@/components/quiz/QuestionEditor';
import QuizPreview from '@/components/quiz/QuizPreview';
import ExportPanel from '@/components/quiz/ExportPanel';
import AIQuestionGenerator from '@/components/quiz/AIQuestionGenerator';

export default function QuizEditor() {
  const { id: quizId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('edit');

  const { data: quiz, isLoading } = useQuery({
    queryKey: ['quiz', quizId],
    queryFn: async () => {
      const quizzes = await api.entities.Quiz.filter({ id: quizId });
      return quizzes[0];
    },
    enabled: !!quizId,
  });

  const [questions, setQuestions] = useState(null);

  // Sync questions from server data when it loads
  useEffect(() => {
    if (quiz && questions === null) {
      setQuestions(quiz.questions || []);
    }
  }, [quiz]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      await api.entities.Quiz.update(quizId ?? '', { questions });
      return true;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quiz', quizId] });
      toast.success('Quiz saved!');
    },
  });

  const markReadyMutation = useMutation({
    mutationFn: async () => {
      await api.entities.Quiz.update(quizId ?? '', { questions, status: 'ready' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quiz', quizId] });
      toast.success('Quiz marked as ready!');
    },
  });

  if (isLoading || !quiz) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const currentQuestions = questions || [];

  const addQuestion = () => {
    setQuestions([
      ...currentQuestions,
      {
        id: `q_${Date.now()}`,
        type: 'hot_spot',
        question_text: '',
        emoji: '👁️',
        audio_prompt: '',
        hot_spots: [],
        matches: [],
        success_feedback: '🌟 Well done! You got it right!',
        try_again_feedback: 'Almost! Try again, you can do it!',
        points: 1,
      },
    ]);
  };

  const updateQuestion = (index, updated) => {
    const newQuestions = [...currentQuestions];
    newQuestions[index] = updated;
    setQuestions(newQuestions);
  };

  const deleteQuestion = (index) => {
    setQuestions(currentQuestions.filter((_, i) => i !== index));
  };

  const handleAIGenerate = (generated) => {
    setQuestions([...currentQuestions, ...generated]);
    toast.success(`Added ${generated.length} AI-generated questions`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/quiz-builder">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{quiz.title}</h1>
              <Badge variant="outline">{quiz.status || 'draft'}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {quiz.grade} · {quiz.subject}
              {quiz.learning_goal && ` · ${quiz.learning_goal}`}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="gap-2"
          >
            {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save
          </Button>
          <Button
            onClick={() => markReadyMutation.mutate()}
            disabled={markReadyMutation.isPending}
            className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2"
          >
            Mark Ready
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-muted">
          <TabsTrigger value="edit" className="gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            Edit
          </TabsTrigger>
          <TabsTrigger value="preview" className="gap-1.5">
            <Eye className="w-3.5 h-3.5" />
            Preview
          </TabsTrigger>
          <TabsTrigger value="export" className="gap-1.5">
            <Download className="w-3.5 h-3.5" />
            Export
          </TabsTrigger>
        </TabsList>

        <TabsContent value="edit" className="space-y-4 mt-4">
          {/* AI Generator */}
          <AIQuestionGenerator quiz={quiz} onGenerate={handleAIGenerate} />

          {/* Questions */}
          {currentQuestions.map((q, i) => (
            <QuestionEditor
              key={q.id || i}
              question={q}
              index={i}
              onChange={(updated) => updateQuestion(i, updated)}
              onDelete={() => deleteQuestion(i)}
              imageUrl={quiz.workbook_image_url}
            />
          ))}

          <Button
            variant="outline"
            onClick={addQuestion}
            className="w-full border-dashed border-2 h-14 gap-2 text-muted-foreground hover:text-foreground"
          >
            <Plus className="w-5 h-5" />
            Add Question
          </Button>
        </TabsContent>

        <TabsContent value="preview" className="mt-4">
          <QuizPreview quiz={{ ...quiz, questions: currentQuestions }} />
        </TabsContent>

        <TabsContent value="export" className="mt-4">
          <ExportPanel quiz={{ ...quiz, questions: currentQuestions }} />
        </TabsContent>
      </Tabs>
    </div>
  );
}