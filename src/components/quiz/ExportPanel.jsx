import React, { useState } from 'react';
import JSZip from 'jszip';
import { api } from '@/api/apiClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, Copy, Check, FileJson, FileText, Languages, Loader2, Package } from 'lucide-react';
import { toast } from 'sonner';

// ─── QTI 1.2 Canvas helpers ──────────────────────────────────────────────────

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildMultipleChoiceItem(q, index) {
  const ident = `item_${index + 1}`;
  const choices = q.choices || [];
  const correctIdent = q.correct_answer || 'A';
  const imageHtml = q.image_url
    ? `<img src="${escapeXml(q.image_url)}" alt="Question image" style="max-width:100%;margin-bottom:8px;" /><br/>`
    : '';
  const storyHtml = q.story
    ? `<blockquote style="background:#f5f5f5;padding:10px;border-left:4px solid #333;margin-bottom:12px;">${escapeXml(q.story)}</blockquote>`
    : '';

  const responseLabels = choices.map((ch) =>
    `          <response_label ident="${escapeXml(ch.label)}">
            <material>
              <mattext texttype="text/plain">${escapeXml(ch.text)}</mattext>
            </material>
          </response_label>`
  ).join('\n');

  return `    <item ident="${ident}" title="${escapeXml(q.question_text || `Question ${index + 1}`)}">
      <itemmetadata>
        <qtimetadata>
          <qtimetadatafield>
            <fieldlabel>question_type</fieldlabel>
            <fieldentry>multiple_choice_question</fieldentry>
          </qtimetadatafield>
          <qtimetadatafield>
            <fieldlabel>points_possible</fieldlabel>
            <fieldentry>${q.points || 1}</fieldentry>
          </qtimetadatafield>
          <qtimetadatafield>
            <fieldlabel>original_answer_ids</fieldlabel>
            <fieldentry>${choices.map(c => c.label).join(',')}</fieldentry>
          </qtimetadatafield>
        </qtimetadata>
      </itemmetadata>
      <presentation>
        <material>
          <mattext texttype="text/html"><![CDATA[${storyHtml}${imageHtml}<p>${escapeXml(q.question_text || '')}</p>]]></mattext>
        </material>
        <response_lid ident="response1" rcardinality="Single">
          <render_choice shuffle="No">
${responseLabels}
          </render_choice>
        </response_lid>
      </presentation>
      <resprocessing>
        <outcomes>
          <decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/>
        </outcomes>
        <respcondition continue="No">
          <conditionvar>
            <varequal respident="response1">${escapeXml(correctIdent)}</varequal>
          </conditionvar>
          <setvar action="Set" varname="SCORE">100</setvar>
        </respcondition>
      </resprocessing>
    </item>`;
}

function buildMatchingItem(q, index) {
  const ident = `item_${index + 1}`;
  const matches = q.matches || [];
  const storyHtml = q.story
    ? `<blockquote style="background:#f5f5f5;padding:10px;border-left:4px solid #333;margin-bottom:12px;">${escapeXml(q.story)}</blockquote>`
    : '';

  const responseLabels = matches.map((m, j) =>
    `          <response_label ident="L${j}">
            <material><mattext texttype="text/plain">${escapeXml(m.text)}</mattext></material>
          </response_label>`
  ).join('\n');

  const distractors = matches.map((m, j) =>
    `      <response_label ident="R${j}">
        <material><mattext texttype="text/plain">${escapeXml(m.match_text)}</mattext></material>
      </response_label>`
  ).join('\n');

  const conditions = matches.map((m, j) =>
    `        <respcondition>
          <conditionvar>
            <varequal respident="L${j}">R${j}</varequal>
          </conditionvar>
          <setvar action="Add" varname="SCORE">${Math.round(100 / matches.length)}</setvar>
        </respcondition>`
  ).join('\n');

  return `    <item ident="${ident}" title="${escapeXml(q.question_text || `Question ${index + 1}`)}">
      <itemmetadata>
        <qtimetadata>
          <qtimetadatafield>
            <fieldlabel>question_type</fieldlabel>
            <fieldentry>matching_question</fieldentry>
          </qtimetadatafield>
          <qtimetadatafield>
            <fieldlabel>points_possible</fieldlabel>
            <fieldentry>${q.points || 1}</fieldentry>
          </qtimetadatafield>
        </qtimetadata>
      </itemmetadata>
      <presentation>
        <material>
          <mattext texttype="text/html"><![CDATA[${storyHtml}<p>${escapeXml(q.question_text || '')}</p>]]></mattext>
        </material>
        <response_grp ident="response1" rcardinality="Multiple">
          <render_choice shuffle="No">
${responseLabels}
          </render_choice>
        </response_grp>
      </presentation>
      <matching_distractors>
${distractors}
      </matching_distractors>
      <resprocessing>
        <outcomes>
          <decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/>
        </outcomes>
${conditions}
      </resprocessing>
    </item>`;
}

function buildQtiXml(quiz, questions) {
  const assessId = `assessment_${Date.now()}`;
  const totalPoints = questions.reduce((s, q) => s + (q.points || 1), 0);

  const items = questions.map((q, i) => {
    if (q.type === 'matching') return buildMatchingItem(q, i);
    return buildMultipleChoiceItem(q, i);
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<questestinterop xmlns="http://www.imsglobal.org/xsd/ims_qtiasiv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/ims_qtiasiv1p2 http://www.imsglobal.org/xsd/ims_qtiasiv1p2p1.xsd">
  <assessment ident="${assessId}" title="${escapeXml(quiz.title || 'Quiz')}">
    <qtimetadata>
      <qtimetadatafield>
        <fieldlabel>cc_maxattempts</fieldlabel>
        <fieldentry>1</fieldentry>
      </qtimetadatafield>
    </qtimetadata>
    <section ident="root_section">
${items}
    </section>
  </assessment>
</questestinterop>`;
}

function buildManifest(quiz, assessId) {
  const manifestId = `manifest_${Date.now()}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${manifestId}"
  xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1"
  xmlns:lom="http://ltsc.ieee.org/xsd/imsccv1p1/LOM/resource"
  xmlns:imsmd="http://www.imsglobal.org/xsd/imsmd_rootv1p2p1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1 http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1.xsd">
  <metadata>
    <schema>IMS Content</schema>
    <schemaversion>1.1.3</schemaversion>
    <imsmd:lom>
      <imsmd:general>
        <imsmd:title>
          <imsmd:string>${escapeXml(quiz.title || 'Quiz')}</imsmd:string>
        </imsmd:title>
      </imsmd:general>
    </imsmd:lom>
  </metadata>
  <organizations/>
  <resources>
    <resource identifier="${assessId}" type="imsqti_xmlv1p2" href="${assessId}/${assessId}_qti.xml">
      <file href="${assessId}/${assessId}_qti.xml"/>
      <dependency identifierref="${assessId}_meta"/>
    </resource>
    <resource identifier="${assessId}_meta" type="associatedcontent/imscc_xmlv1p1/learning-application-resource" href="${assessId}/${assessId}_meta.xml">
      <file href="${assessId}/${assessId}_meta.xml"/>
    </resource>
  </resources>
</manifest>`;
}

function buildMetaXml(quiz, assessId) {
  const totalPoints = (quiz.questions || []).reduce((s, q) => s + (q.points || 1), 0);
  return `<?xml version="1.0" encoding="UTF-8"?>
<quiz identifier="${assessId}"
  xmlns="http://canvas.instructure.com/xsd/cccv1p0"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://canvas.instructure.com/xsd/cccv1p0 https://canvas.instructure.com/xsd/cccv1p0.xsd">
  <title>${escapeXml(quiz.title || 'Quiz')}</title>
  <description>${escapeXml(quiz.learning_goal || '')}</description>
  <points_possible>${totalPoints}</points_possible>
  <shuffle_answers>false</shuffle_answers>
  <quiz_type>assignment</quiz_type>
  <allowed_attempts>1</allowed_attempts>
  <scoring_policy>keep_highest</scoring_policy>
  <show_correct_answers>true</show_correct_answers>
  <anonymous_submissions>false</anonymous_submissions>
  <one_question_at_a_time>false</one_question_at_a_time>
</quiz>`;
}

async function generateCanvasQtiZip(quiz) {
  const questions = quiz.questions || [];
  const assessId = `assessment_${Date.now()}`;
  const zip = new JSZip();

  // Embed base64 data URL images into the ZIP and remap to relative paths
  const questionsForExport = questions.map((q, i) => {
    const imgUrl = q.image_url || '';
    if (imgUrl.startsWith('data:')) {
      const match = imgUrl.match(/^data:([^;]+);base64,(.+)$/s);
      if (match) {
        const [, mimeType, b64] = match;
        const ext = mimeType.includes('png') ? 'png' : 'jpg';
        zip.file(`${assessId}/images/q${i + 1}.${ext}`, b64, { base64: true });
        return { ...q, image_url: `images/q${i + 1}.${ext}` };
      }
    }
    return q;
  });

  const qtiXml = buildQtiXml(quiz, questionsForExport);
  const manifestXml = buildManifest(quiz, assessId);
  const metaXml = buildMetaXml(quiz, assessId);

  zip.file('imsmanifest.xml', manifestXml);
  zip.file(`${assessId}/${assessId}_qti.xml`, qtiXml);
  zip.file(`${assessId}/${assessId}_meta.xml`, metaXml);

  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}

// ─── Canvas JSON (API path) ───────────────────────────────────────────────────

function generateCanvasJSON(quiz) {
  return (quiz.questions || []).map((q, i) => {
    const base = {
      question_name: `Q${i + 1}`,
      points_possible: q.points || 1,
      question_text: `${q.story ? q.story + '\n\n' : ''}${q.question_text || ''}`,
    };

    if (q.type === 'multiple_choice') {
      return {
        question: {
          ...base,
          question_type: 'multiple_choice_question',
          answers: (q.choices || []).map((ch) => ({
            text: ch.text,
            weight: ch.label === q.correct_answer ? 100 : 0,
          })),
        },
      };
    }

    if (q.type === 'matching') {
      return {
        question: {
          ...base,
          question_type: 'matching_question',
          matches: (q.matches || []).map((m) => ({
            text: m.text,
            match_text: m.match_text,
            match_id: m.match_id,
          })),
        },
      };
    }

    return { question: base };
  });
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ExportPanel({ quiz }) {
  const [copied, setCopied] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [translatedQuiz, setTranslatedQuiz] = useState(null);
  const [generatingZip, setGeneratingZip] = useState(false);
  const [generatingTranslatedZip, setGeneratingTranslatedZip] = useState(false);

  const activeQuiz = translatedQuiz || quiz;
  const canvasJSON = generateCanvasJSON(activeQuiz);

  const copyToClipboard = async (text, type) => {
    await navigator.clipboard.writeText(text);
    setCopied(type);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopied(null), 2000);
  };

  const downloadFile = (content, filename, type) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded ${filename}`);
  };

  const handleDownloadQtiZip = async (quizData, suffix = '') => {
    const setter = suffix ? setGeneratingTranslatedZip : setGeneratingZip;
    setter(true);
    try {
      const blob = await generateCanvasQtiZip(quizData);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(quizData.title || 'quiz').replace(/\s+/g, '_')}${suffix}_canvas_qti.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Canvas QTI ZIP downloaded!');
    } catch (e) {
      toast.error('Failed to generate ZIP. Please try again.');
      console.error(e);
    }
    setter(false);
  };

  const handleTranslate = async () => {
    setTranslating(true);
    try {
      const schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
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
                  },
                },
                correct_answer: { type: 'string' },
                points: { type: 'number' },
                type: { type: 'string' },
                image_url: { type: 'string' },
              },
            },
          },
        },
      };

      const questionsForTranslation = (quiz.questions || []).map((q) => ({
        question_text: q.question_text || '',
        story: q.story || '',
        choices: q.choices || [],
        correct_answer: q.correct_answer || '',
        points: q.points || 1,
        type: q.type || 'multiple_choice',
        image_url: q.image_url || '',
      }));

      const result = await api.integrations.Core.InvokeLLM({
        prompt: `Translate the following quiz from English to Afrikaans. Keep the exact same format, structure, and answer letters (A/B/C/D). Translate ONLY the text content (question_text, story, and choices text). Do NOT change: correct_answer letters, points, type, image_url, or label values (A/B/C/D). Keep the meaning and context identical — this is a South African school exam.

Quiz title: "${quiz.title || 'Quiz'}"
Questions: ${JSON.stringify(questionsForTranslation, null, 2)}`,
        response_json_schema: schema,
      });

      setTranslatedQuiz({
        ...quiz,
        title: result.title || `${quiz.title} (Afrikaans)`,
        questions: (result.questions || []).map((q, i) => ({
          ...quiz.questions[i],
          ...q,
        })),
      });
      toast.success('Translated to Afrikaans!');
    } catch (e) {
      toast.error('Translation failed. Please try again.');
      console.error(e);
    }
    setTranslating(false);
  };

  const qtiXmlPreview = buildQtiXml(activeQuiz, activeQuiz.questions || []);

  return (
    <div className="space-y-4">
      {/* Afrikaans Translation */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Languages className="w-4 h-4 text-primary" />
            Afrikaans Translation
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-2 space-y-3">
          <p className="text-xs text-muted-foreground">
            Translate all questions and choices to Afrikaans using AI. The same answer letters and correct answers are preserved.
          </p>
          <div className="flex gap-2 flex-wrap">
            <Button
              size="sm"
              onClick={handleTranslate}
              disabled={translating || !(quiz.questions?.length)}
              className="gap-1.5 text-xs bg-secondary text-secondary-foreground hover:bg-secondary/90"
            >
              {translating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
              {translating ? 'Translating...' : translatedQuiz ? 'Re-translate' : 'Translate to Afrikaans'}
            </Button>
            {translatedQuiz && (
              <Badge className="bg-green-100 text-green-700 text-xs">Afrikaans version ready</Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Canvas QTI ZIP — English */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <Package className="w-4 h-4 text-primary" />
              Canvas QTI ZIP — English
            </CardTitle>
            <Badge variant="outline" className="text-xs">Canvas Import</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-2 space-y-3">
          <p className="text-xs text-muted-foreground">
            Download a Canvas-ready QTI 1.2 ZIP file. Import via <strong>Settings → Import Course Content → QTI .zip file</strong> in Canvas.
          </p>
          <Button
            size="sm"
            onClick={() => handleDownloadQtiZip(quiz)}
            disabled={generatingZip || !(quiz.questions?.length)}
            className="gap-1.5 text-xs"
          >
            {generatingZip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {generatingZip ? 'Generating...' : 'Download QTI ZIP (English)'}
          </Button>
        </CardContent>
      </Card>

      {/* Canvas QTI ZIP — Afrikaans */}
      {translatedQuiz && (
        <Card className="border-0 shadow-sm border-green-200">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <Package className="w-4 h-4 text-green-600" />
                Canvas QTI ZIP — Afrikaans
              </CardTitle>
              <Badge className="bg-green-100 text-green-700 text-xs">Translated</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            <Button
              size="sm"
              onClick={() => handleDownloadQtiZip(translatedQuiz, '_afrikaans')}
              disabled={generatingTranslatedZip}
              className="gap-1.5 text-xs bg-green-600 text-white hover:bg-green-700"
            >
              {generatingTranslatedZip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {generatingTranslatedZip ? 'Generating...' : 'Download QTI ZIP (Afrikaans)'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Canvas API JSON */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileJson className="w-4 h-4 text-primary" />
              Canvas API JSON
            </CardTitle>
            <Badge variant="outline" className="text-xs">API Path</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-2 space-y-3">
          <pre className="bg-muted rounded-lg p-3 text-xs overflow-auto max-h-48 font-mono">
            {JSON.stringify(canvasJSON, null, 2)}
          </pre>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyToClipboard(JSON.stringify(canvasJSON, null, 2), 'json')}
              className="gap-1 text-xs"
            >
              {copied === 'json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              Copy JSON
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadFile(JSON.stringify(canvasJSON, null, 2), `${activeQuiz.title || 'quiz'}_canvas.json`, 'application/json')}
              className="gap-1 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* QTI XML Preview */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              QTI XML Preview
            </CardTitle>
            <Badge variant="outline" className="text-xs">Preview Only</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-2 space-y-3">
          <pre className="bg-muted rounded-lg p-3 text-xs overflow-auto max-h-48 font-mono">
            {qtiXmlPreview}
          </pre>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyToClipboard(qtiXmlPreview, 'qti')}
              className="gap-1 text-xs"
            >
              {copied === 'qti' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              Copy QTI XML
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
