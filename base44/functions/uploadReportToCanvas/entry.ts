import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, HttpError } from '../_shared/utils.ts';

serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44);

  const { report_id } = await req.json();
  if (!report_id) throw new HttpError('report_id is required', 400);

  const reports = await base44.asServiceRole.entities.StudentReport.filter({ id: report_id });
  if (!reports || reports.length === 0) throw new HttpError('Report not found', 404);
  const report = reports[0];

  if (!report.pdf_url) throw new HttpError('PDF not yet generated. Run generateReportPDF first.', 400);

  const { host, headers } = getCanvas();
  const jsonHeaders = { ...headers, 'Content-Type': 'application/json' };

  const studentId = report.student_id;
  const safeName = (report.student_name || 'Student').replace(/[^a-zA-Z0-9 _-]/g, '');
  const term = report.term;
  const year = report.year;
  const sisId = report.sis_id || 'UNKNOWN';
  const fileName = `${sisId}_${safeName.replace(/\s+/g, '_')}_Term${term}_${year}_Report.pdf`;
  const folderPath = `Student Reports/${safeName}/${year}/Term ${term}`;

  const folderRes = await fetch(`https://${host}/api/v1/users/${studentId}/folders`, {
    method: 'POST', headers: jsonHeaders,
    body: JSON.stringify({ name: `Term ${term}`, full_path: folderPath }),
  });
  const folderId = folderRes.ok ? (await folderRes.json()).id : null;

  const pdfRes = await fetch(report.pdf_url);
  if (!pdfRes.ok) throw new HttpError('Could not fetch PDF from storage', 500);
  const pdfBuffer = await pdfRes.arrayBuffer();

  const uploadReqBody: Record<string, any> = {
    name: fileName, size: pdfBuffer.byteLength,
    content_type: 'application/pdf', on_duplicate: 'overwrite',
  };
  if (folderId) uploadReqBody.folder_id = folderId;

  const uploadReqRes = await fetch(`https://${host}/api/v1/users/${studentId}/files`, {
    method: 'POST', headers: jsonHeaders, body: JSON.stringify(uploadReqBody),
  });
  if (!uploadReqRes.ok) {
    const errText = await uploadReqRes.text();
    throw new HttpError(`Canvas upload request failed: ${errText}`, 500);
  }

  const uploadParams = await uploadReqRes.json();
  const formData = new FormData();
  Object.entries(uploadParams.upload_params || {}).forEach(([k, v]) => formData.append(k, v as string));
  formData.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), fileName);

  const uploadRes = await fetch(uploadParams.upload_url, { method: 'POST', body: formData });
  let canvasFileId: string | null = null;
  if (uploadRes.ok || uploadRes.status === 301 || uploadRes.status === 302 || uploadRes.status === 201) {
    const fileInfo = await uploadRes.json().catch(() => null);
    canvasFileId = fileInfo?.id ? String(fileInfo.id) : null;
  }

  await base44.asServiceRole.entities.StudentReport.update(report_id, {
    canvas_file_id: canvasFileId, status: 'published',
  });

  return { success: true, canvas_file_id: canvasFileId, file_name: fileName, folder_path: folderPath };
});
