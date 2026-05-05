import React, { useState } from 'react';
import { api } from '@/api/apiClient';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Sparkles, Loader2, Image as ImageIcon, ChevronDown, ChevronUp } from 'lucide-react';
import { toast } from 'sonner';

const ANSWER_LETTERS = ['A', 'B', 'C', 'D'];

// Ensure no answer letter repeats more than twice consecutively
function fixAnswerDistribution(questions) {
  const result = [...questions];
  for (let i = 2; i < result.length; i++) {
    const prev2 = result[i - 2].correct_answer;
    const prev1 = result[i - 1].correct_answer;
    if (result[i].correct_answer === prev2 && result[i].correct_answer === prev1) {
      // Rotate choices so correct_answer changes but meaning is preserved
      const q = { ...result[i] };
      const choices = [...(q.choices || [])];
      const currCorrectIdx = choices.findIndex(c => c.label === q.correct_answer);
      // Swap with next available that doesn't create a third repeat
      const forbidden = prev1;
      let newCorrectLabel = null;
      for (const letter of ANSWER_LETTERS) {
        if (letter !== forbidden) {
          newCorrectLabel = letter;
          break;
        }
      }
      if (newCorrectLabel && currCorrectIdx !== -1) {
        const newCorrectIdx = choices.findIndex(c => c.label === newCorrectLabel);
        if (newCorrectIdx !== -1 && newCorrectIdx !== currCorrectIdx) {
          // Swap the two choices
          const temp = choices[currCorrectIdx].text;
          choices[currCorrectIdx] = { ...choices[currCorrectIdx], text: choices[newCorrectIdx].text };
          choices[newCorrectIdx] = { ...choices[newCorrectIdx], text: temp };
          q.choices = choices;
          q.correct_answer = newCorrectLabel;
        }
      }
      result[i] = q;
    }
  }
  return result;
}

function makeImagePrompt(questionText, story) {
  const context = story
    ? `${story.substring(0, 150)} — ${questionText.substring(0, 100)}`
    : questionText.substring(0, 200);
  return `South African school educational illustration. ${context}. Child-friendly, colorful, no text, clean simple style.`;
}

async function generateImageWithTogetherAI(apiKey, imagePrompt) {
  const response = await fetch('https://api.together.xyz/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'black-forest-labs/FLUX.1-schnell',
      prompt: imagePrompt,
      width: 512,
      height: 512,
      steps: 4,
      n: 1,
      response_format: 'b64_json',
    }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Together AI ${response.status}: ${err}`);
  }
  const data = await response.json();
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new Error('No image data returned from Together AI');
  return `data:image/jpeg;base64,${b64}`;
}

export default function AIQuestionGenerator({ quiz, onGenerate }) {
  const [generating, setGenerating] = useState(false);
  const [count, setCount] = useState(10);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [generateImages, setGenerateImages] = useState(false);
  const [customTopics, setCustomTopics] = useState('');
  const [language, setLanguage] = useState('english');
  const [cognitiveMode, setCognitiveMode] = useState('balanced');
  const [togetherApiKey, setTogetherApiKey] = useState(
    () => localStorage.getItem('together_api_key') || ''
  );

  const handleApiKeyChange = (value) => {
    setTogetherApiKey(value);
    if (value) localStorage.setItem('together_api_key', value);
    else localStorage.removeItem('together_api_key');
  };

  const cognitiveModes = {
    balanced: { lower: 10, middle: 50, higher: 40, label: '10% / 50% / 40%' },
    easy: { lower: 40, middle: 40, higher: 20, label: '40% / 40% / 20%' },
    hard: { lower: 5, middle: 30, higher: 65, label: '5% / 30% / 65%' },
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const cm = cognitiveModes[cognitiveMode];
      const lowerCount = Math.max(1, Math.round((count * cm.lower) / 100));
      const middleCount = Math.max(1, Math.round((count * cm.middle) / 100));
      const higherCount = Math.max(1, count - lowerCount - middleCount);
      const lang = language === 'afrikaans' ? 'Afrikaans' : 'English';
      const isSpecialNeeds = quiz.grade?.toLowerCase().includes('special') || quiz.curriculum === 'Special Needs';

      const prompt = `You are an expert South African ${quiz.curriculum || 'CAPS'} curriculum assessment designer for ${quiz.grade || 'Grade 5'}.

Create exactly ${count} multiple-choice questions (A-D) for a formal test in ${lang}.
Subject: ${quiz.subject || 'English First Additional Language'}
Grade: ${quiz.grade || 'Grade 5'}
${customTopics ? `Topics to cover: ${customTopics}` : `Learning Goal: ${quiz.learning_goal || 'General language skills'}`}
${isSpecialNeeds ? 'Note: This is a Special Needs curriculum. Use clear, simple language but still test genuine comprehension and thinking skills.' : ''}

COGNITIVE LEVEL DISTRIBUTION (strictly follow this):
- Lower order (knowledge/recall): ${lowerCount} question(s) — direct recall, definitions
- Middle order (comprehension/application): ${middleCount} question(s) — understanding, using in context
- Higher order (analysis/evaluation/synthesis): ${higherCount} question(s) — infer, compare, evaluate, critique

CRITICAL REQUIREMENTS:
1. Create at least 2-3 READING COMPREHENSION questions with a short story/passage (3-6 sentences). Place the passage in the "story" field and the question in "question_text".
2. Questions must NOT be trivial. Test genuine understanding, inference, and critical thinking.
3. Spread the correct answer EVENLY across A, B, C, D — roughly equal distribution. NEVER repeat the same answer letter more than twice consecutively.
4. All 4 answer choices must be plausible — no obviously wrong distractors.
5. Cover different topics from the curriculum (vocabulary, grammar, comprehension, writing skills, language use).
6. For ${lang} — write ALL content in ${lang}.

QUESTION TYPES to include (vary them):
- Story/passage comprehension (infer meaning, author's purpose, character motivation)
- Vocabulary in context (what does the word mean in this sentence?)
- Grammar in use (fill the blank / identify the error in context)
- Language function (why did the character say this?)
- Synonym/antonym in context
- Cause and effect reasoning

Return a JSON object with a "questions" array. Each question must have:
- question_text: the question (string)
- story: optional passage/context paragraph (string, or empty string)
- choices: array of {label: "A"|"B"|"C"|"D", text: choice text}
- correct_answer: "A"|"B"|"C"|"D"
- cognitive_level: "lower"|"middle"|"higher"
- points: 1
- type: "multiple_choice"`;

      const schema = {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question_text: { type: 'string' },
                story: { type: 'string' },
                choices: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      text: { type: 'string' },
                    },
                    required: ['label', 'text'],
                  },
                },
                correct_answer: { type: 'string' },
                cognitive_level: { type: 'string' },
                points: { type: 'number' },
                type: { type: 'string' },
              },
              required: ['question_text', 'choices', 'correct_answer'],
            },
          },
        },
      };

      const result = await api.integrations.Core.InvokeLLM({
        prompt,
        response_json_schema: schema,
      });

      let generated = (result.questions || []).map((q, i) => ({
        ...q,
        id: `gen_${Date.now()}_${i}`,
        type: 'multiple_choice',
        choices: q.choices?.length === 4 ? q.choices : [
          { label: 'A', text: q.choices?.[0]?.text || 'Option A' },
          { label: 'B', text: q.choices?.[1]?.text || 'Option B' },
          { label: 'C', text: q.choices?.[2]?.text || 'Option C' },
          { label: 'D', text: q.choices?.[3]?.text || 'Option D' },
        ],
        correct_answer: q.correct_answer || 'A',
        points: 1,
        story: q.story || '',
        image_url: '',
      }));

      // Fix answer distribution
      generated = fixAnswerDistribution(generated);

      // Generate images via Together AI FLUX if key provided
      if (generateImages && togetherApiKey) {
        toast.info(`Generating images with Together AI FLUX (${generated.length} questions)...`);
        let succeeded = 0;
        const withImages = await Promise.all(
          generated.map(async (q, idx) => {
            try {
              const prompt = makeImagePrompt(q.question_text, q.story);
              const dataUrl = await generateImageWithTogetherAI(togetherApiKey, prompt);
              succeeded++;
              return { ...q, image_url: dataUrl };
            } catch (e) {
              console.warn(`Image Q${idx + 1} failed:`, e.message);
              return q;
            }
          })
        );
        generated = withImages;
        if (succeeded > 0) toast.success(`Generated ${succeeded}/${generated.length} images!`);
        else toast.warning('Images could not be generated — check your Together AI API key.');
      }

      onGenerate(generated);
      toast.success(`Generated ${generated.length} questions!`);
    } catch (e) {
      console.error(e);
      toast.error('Generation failed. Please try again.');
    }
    setGenerating(false);
  };

  return (
    <Card className="border-secondary/50 bg-secondary/5">
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="text-xs font-medium flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-secondary" />
              AI Question Generator
            </Label>
            <p className="text-xs text-muted-foreground">
              Generates multiple-choice (A-D) questions with stories and critical thinking
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="gap-1 text-xs text-muted-foreground h-8"
          >
            Advanced {showAdvanced ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </Button>
        </div>

        {/* Basic options */}
        <div className="flex items-end gap-2 flex-wrap">
          <div className="space-y-1">
            <Label className="text-[10px]">Questions</Label>
            <Input
              type="number"
              min={1}
              max={30}
              value={count}
              onChange={(e) => setCount(parseInt(e.target.value) || 1)}
              className="w-20 h-9"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px]">Language</Label>
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger className="w-32 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="english">English</SelectItem>
                <SelectItem value="afrikaans">Afrikaans</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px]">Cognitive Levels</Label>
            <Select value={cognitiveMode} onValueChange={setCognitiveMode}>
              <SelectTrigger className="w-40 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="balanced">
                  <span className="flex items-center gap-1.5">
                    Balanced
                    <Badge className="text-[9px] px-1 py-0 bg-secondary/20 text-secondary-foreground">10/50/40</Badge>
                  </span>
                </SelectItem>
                <SelectItem value="easy">Easier (40/40/20)</SelectItem>
                <SelectItem value="hard">Harder (5/30/65)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={handleGenerate}
            disabled={generating}
            className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-1.5 h-9"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {generating ? 'Generating...' : 'Generate'}
          </Button>
        </div>

        {/* Advanced options */}
        {showAdvanced && (
          <div className="space-y-3 pt-2 border-t border-secondary/20">
            <div className="space-y-1.5">
              <Label className="text-[10px]">Custom Topics / Term Content</Label>
              <Textarea
                placeholder="e.g., Term 1 topics: short stories, vocabulary, grammar (nouns, verbs), reading comprehension, letter writing"
                value={customTopics}
                onChange={(e) => setCustomTopics(e.target.value)}
                rows={2}
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] flex items-center gap-1">
                <ImageIcon className="w-3 h-3" />
                Together AI Image Generation (optional)
              </Label>
              <Input
                type="password"
                placeholder="Paste your Together AI API key..."
                value={togetherApiKey}
                onChange={(e) => handleApiKeyChange(e.target.value)}
                className="text-xs font-mono h-8"
              />
              {togetherApiKey ? (
                <>
                  <Button
                    size="sm"
                    variant={generateImages ? 'default' : 'outline'}
                    onClick={() => setGenerateImages(!generateImages)}
                    className="h-8 text-xs"
                  >
                    {generateImages ? '✓ Generate Images On' : 'Enable Image Generation'}
                  </Button>
                  {generateImages && (
                    <p className="text-[10px] text-muted-foreground">
                      FLUX.1-schnell-Free will generate an illustration per question. Images are embedded directly into the QTI ZIP for Canvas.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-[10px] text-muted-foreground">
                  Enter your Together AI API key to enable FLUX image generation. Key is saved locally in your browser.
                </p>
              )}
            </div>

            <div className="p-3 rounded-lg bg-secondary/10 text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground">Cognitive level distribution:</p>
              <div className="flex gap-3">
                <span>🟢 Lower order: {cognitiveModes[cognitiveMode].lower}%</span>
                <span>🟡 Middle order: {cognitiveModes[cognitiveMode].middle}%</span>
                <span>🔴 Higher order: {cognitiveModes[cognitiveMode].higher}%</span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
