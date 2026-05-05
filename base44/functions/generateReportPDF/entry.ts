import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { jsPDF } from 'npm:jspdf@4.0.0';
import { serve, requireAuth, HttpError } from '../_shared/utils.ts';

function calcGradeLevel(score: number): number {
  if (score >= 80) return 7;
  if (score >= 70) return 6;
  if (score >= 60) return 5;
  if (score >= 50) return 4;
  if (score >= 40) return 3;
  if (score >= 30) return 2;
  return 1;
}

serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44);

  const { report_id } = await req.json();
  if (!report_id) throw new HttpError('report_id is required', 400);

  const reports = await base44.asServiceRole.entities.StudentReport.filter({ id: report_id });
  const report = reports?.[0];
  if (!report) throw new HttpError('Report not found', 404);

  console.log('[generateReportPDF] Report loaded:', { id: report.id, student_id: report.student_id, year: report.year, term: report.term });

  const marksForReport = await base44.asServiceRole.entities.SubjectMark.filter({
    student_id: report.student_id,
    year: report.year,
    term: report.term,
  });
  console.log('[generateReportPDF] Marks loaded:', marksForReport.length);

  const subjects = marksForReport.map((m: any) => ({
    subject_name: m.subject_name,
    score: m.score,
    grade_level: m.grade_level,
    phase: m.phase,
    curriculum: m.curriculum,
  }));

  // ── Build PDF ────────────────────────────────────────────────────────────
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 210, H = 297;
  const navy = [26, 54, 126];
  const teal = [0, 176, 185];
  const white = [255, 255, 255];
  const gray = [100, 100, 100];
  const lightGray = [230, 230, 230];

  // ── HEADER BAND ──────────────────────────────────────────────────────────
  doc.setFillColor(...navy);
  doc.rect(0, 0, W, 32, 'F');
  doc.setTextColor(...teal);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('SGEG', 12, 12);
  doc.setFontSize(7);
  doc.setTextColor(...white);
  doc.text('Saving Grace', 12, 16);
  doc.text('Education Group', 12, 19.5);
  doc.setTextColor(...white);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('Progress Report Card', W / 2, 12, { align: 'center' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('Leaders in Online Homeschool & Self-Paced Learning', W / 2, 19, { align: 'center' });

  // ── STUDENT INFO PANEL ───────────────────────────────────────────────────
  const infoY = 38;
  doc.setFillColor(...teal);
  doc.roundedRect(10, infoY, 90, 32, 3, 3, 'F');
  doc.roundedRect(110, infoY, 90, 32, 3, 3, 'F');

  const infoLabel = (x: number, y: number, label: string, value: string, isBold = false) => {
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(255, 255, 255, 0.8);
    doc.text(label, x, y);
    doc.setFontSize(10);
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setTextColor(...white);
    doc.text(value || '—', x, y + 5.5);
  };

  infoLabel(14, infoY + 6, 'Student Name', report.student_name || '—', true);
  infoLabel(14, infoY + 18, 'Student ID', report.sis_id || '—', true);
  infoLabel(62, infoY + 6, 'Year No', String(report.year || ''), true);
  infoLabel(114, infoY + 6, 'Curriculum', report.curriculum || '—', true);
  infoLabel(114, infoY + 18, 'Report Card', report.report_label || '—', true);

  // ── SUBJECTS TABLE ───────────────────────────────────────────────────────
  const tableY = infoY + 38;
  const colX = { subject: 10, score: 120, gradeRef: 183 };
  const rowH = 8;
  const tableWidth = 170;

  doc.setFillColor(...navy);
  doc.rect(10, tableY, tableWidth, rowH, 'F');
  doc.setTextColor(...white);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('Course', colX.subject + 2, tableY + 5.5);
  doc.text('Score', colX.score + 2, tableY + 5.5);

  let rowY = tableY + rowH;
  let totalSum = 0, totalCount = 0;

  subjects.forEach((subj: any, idx: number) => {
    const bg = idx % 2 === 0 ? [245, 248, 255] : white;
    doc.setFillColor(...bg);
    doc.rect(10, rowY, tableWidth, rowH, 'F');
    doc.setDrawColor(...lightGray);
    doc.rect(10, rowY, tableWidth, rowH);
    doc.setTextColor(30, 30, 30);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(subj.subject_name || '', colX.subject + 2, rowY + 5.5, { maxWidth: 105 });
    if (subj.score != null) {
      doc.setFont('helvetica', 'bold');
      doc.text(String(Math.round(subj.score)), colX.score + 4, rowY + 5.5);
      totalSum += subj.score;
      totalCount++;
    }
    rowY += rowH;
  });

  doc.setFillColor(...navy);
  doc.rect(10, rowY, tableWidth, rowH, 'F');
  doc.setTextColor(...white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Overall Total', colX.subject + 2, rowY + 5.5);
  if (totalCount > 0) {
    doc.text(String(Math.round(totalSum / totalCount)), colX.score + 4, rowY + 5.5);
  }
  rowY += rowH;

  // ── GRADING REFERENCE TABLE ──────────────────────────────────────────────
  const gradeTableX = 183;
  const gradeTableY = tableY;
  const gradeRows = [[7, '80-100'], [6, '70-79'], [5, '60-69'], [4, '50-59'], [3, '40-49'], [2, '30-39'], [1, '0-29']];

  doc.setFillColor(...navy);
  doc.rect(gradeTableX, gradeTableY, 24, 6, 'F');
  doc.setTextColor(...white);
  doc.setFontSize(6);
  doc.setFont('helvetica', 'bold');
  doc.text('Grade', gradeTableX + 2, gradeTableY + 4);

  gradeRows.forEach(([level, range], i) => {
    const gy = gradeTableY + 6 + i * 6;
    const bg = i % 2 === 0 ? [240, 245, 255] : white;
    doc.setFillColor(...bg);
    doc.rect(gradeTableX, gy, 24, 6, 'F');
    doc.setDrawColor(...lightGray);
    doc.rect(gradeTableX, gy, 24, 6);
    doc.setTextColor(30, 30, 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.text(String(level), gradeTableX + 1.5, gy + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5);
    doc.text(String(range), gradeTableX + 5.5, gy + 4);
  });

  // ── COMMENTS SECTION ─────────────────────────────────────────────────────
  const commY = Math.max(rowY + 12, 185);
  doc.setFillColor(...teal);
  doc.rect(10, commY, 186, 7, 'F');
  doc.setTextColor(...white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text("Teacher's Comments and Feedback", 13, commY + 4.5);
  doc.setFillColor(245, 250, 252);
  doc.rect(10, commY + 7, 186, 35, 'F');
  doc.setDrawColor(...lightGray);
  doc.rect(10, commY + 7, 186, 35);
  doc.setTextColor(30, 30, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  if (report.teacher_comments) {
    doc.text(report.teacher_comments, 13, commY + 15, { maxWidth: 180 });
  }

  // ── SIGNATURE AREA ───────────────────────────────────────────────────────
  const sigY = commY + 47;
  const reportDate = report.generated_at ? new Date(report.generated_at).toLocaleDateString('en-ZA') : new Date().toLocaleDateString('en-ZA');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...gray);
  doc.text('Principal Signature:', 13, sigY);
  doc.setDrawColor(...lightGray);
  doc.line(55, sigY + 2, 130, sigY + 2);
  doc.text('Date:', 140, sigY);
  doc.line(160, sigY + 2, 196, sigY + 2);
  doc.setFontSize(9);
  doc.text(reportDate, 160, sigY - 1);

  // ── FOOTER BAND ──────────────────────────────────────────────────────────
  doc.setFillColor(...navy);
  doc.rect(0, H - 16, W, 16, 'F');
  doc.setTextColor(...teal);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('SGEG', 12, H - 8);
  doc.setTextColor(...white);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('+27 10 880 6314', 30, H - 11);
  doc.text('info@savinggraceeducation.co.za', 30, H - 6);
  doc.text('www.savinggraceeducation.co.za', 120, H - 8);

  // ── Save PDF ─────────────────────────────────────────────────────────────
  console.log('[generateReportPDF] Generating PDF bytes...');
  const pdfBytes = doc.output('arraybuffer');
  const pdfFile = new File([pdfBytes], `report_${report_id}.pdf`, { type: 'application/pdf' });
  const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file: pdfFile });
  console.log('[generateReportPDF] File uploaded:', file_url);

  await base44.asServiceRole.entities.StudentReport.update(report_id, {
    pdf_url: file_url,
    status: 'complete',
    generated_at: new Date().toISOString(),
  });
  console.log('[generateReportPDF] Report updated successfully');

  return { success: true, pdf_url: file_url };
});
