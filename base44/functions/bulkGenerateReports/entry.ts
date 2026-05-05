import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, fetchAll, HttpError, assertCanvasId } from '../_shared/utils.ts';

serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44);
  const { host, headers } = getCanvas();

  const { course_id, term, year } = await req.json();
  if (!course_id || !term || !year) throw new HttpError('course_id, term, and year are required', 400);
  assertCanvasId(course_id, 'course_id');

  const enrollments = await fetchAll(
    `https://${host}/api/v1/courses/${course_id}/enrollments?type[]=StudentEnrollment&state[]=active&per_page=100`,
    headers, 20,
  );

  const results: any[] = [];

  for (const enrollment of enrollments) {
    const studentId = String(enrollment.user_id);
    const studentName = enrollment.user?.name || `Student ${studentId}`;
    let sisId = enrollment.user?.sis_user_id || null;

    const entry: any = { student_id: studentId, student_name: studentName, sis_id: sisId, status: 'pending', report_id: null, pdf_url: null, error: null };

    try {
      const syncRes = await base44.asServiceRole.functions.invoke('syncStudentMarksFromCanvas', {
        student_id: studentId, term: Number(term), year: Number(year),
      });
      if (syncRes?.sis_id) sisId = syncRes.sis_id;

      const existing = await base44.asServiceRole.entities.StudentReport.filter({
        student_id: studentId, year: Number(year), term: Number(term),
      });

      const reportPayload = {
        student_id: studentId, student_name: studentName, sis_id: sisId,
        year: Number(year), term: Number(term),
        report_label: `Term ${term} ${year}`, status: 'draft',
      };

      let reportId: string;
      if (existing && existing.length > 0) {
        reportId = existing[0].id;
        await base44.asServiceRole.entities.StudentReport.update(reportId, reportPayload);
      } else {
        const created = await base44.asServiceRole.entities.StudentReport.create(reportPayload);
        reportId = created.id;
      }

      const pdfRes = await base44.asServiceRole.functions.invoke('generateReportPDF', { report_id: reportId });
      const pdfUrl = pdfRes?.pdf_url;
      await base44.asServiceRole.functions.invoke('uploadReportToCanvas', { report_id: reportId });

      entry.status = 'success';
      entry.report_id = reportId;
      entry.pdf_url = pdfUrl;
    } catch (err: any) {
      entry.status = 'error';
      entry.error = err.message;
    }

    results.push(entry);
  }

  const successCount = results.filter(r => r.status === 'success').length;
  const errorCount = results.filter(r => r.status === 'error').length;

  return { success: true, total: results.length, successCount, errorCount, results };
});
