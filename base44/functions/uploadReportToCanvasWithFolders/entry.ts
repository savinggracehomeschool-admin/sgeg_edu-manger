import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

let CANVAS_DOMAIN = Deno.env.get('CANVAS_DOMAIN');
const CANVAS_API_TOKEN = Deno.env.get('CANVAS_API_TOKEN');

// Remove https:// prefix if it exists
if (CANVAS_DOMAIN?.startsWith('https://')) {
  CANVAS_DOMAIN = CANVAS_DOMAIN.replace('https://', '');
} else if (CANVAS_DOMAIN?.startsWith('http://')) {
  CANVAS_DOMAIN = CANVAS_DOMAIN.replace('http://', '');
}

const CANVAS_API_URL = `https://${CANVAS_DOMAIN}/api/v1`;

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const body = await req.json();
    const { reportId, studentId, term, year, pdfUrl, fileName } = body;

    if (!reportId || !studentId || !term || !year || !pdfUrl) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    console.log('[uploadReportToCanvasWithFolders] Uploading to student file storage...');
    
    // Download PDF from storage
    const pdfRes = await fetch(pdfUrl);
    if (!pdfRes.ok) {
      throw new Error(`Failed to fetch PDF from storage: ${pdfRes.statusText}`);
    }
    const pdfBuffer = await pdfRes.arrayBuffer();
    console.log('[uploadReportToCanvasWithFolders] PDF downloaded, size:', pdfBuffer.byteLength);

    // Upload to Canvas user's file storage (not course, not folder hierarchy)
    const finalFileName = fileName || `Report_Term${term}_${year}.pdf`;
    const formData = new FormData();
    formData.append('name', finalFileName);
    formData.append('size', pdfBuffer.byteLength);
    
    console.log('[uploadReportToCanvasWithFolders] Uploading file to Canvas user storage:', finalFileName);
    const uploadRes = await fetch(`${CANVAS_API_URL}/users/${studentId}/files`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CANVAS_API_TOKEN}`,
      },
      body: formData,
    });

    if (!uploadRes.ok) {
      const errorText = await uploadRes.text();
      console.error('[uploadReportToCanvasWithFolders] Upload failed:', uploadRes.status, errorText);
      throw new Error(`Canvas upload failed: ${uploadRes.status} ${errorText}`);
    }

    const uploadedFile = await uploadRes.json();
    console.log('[uploadReportToCanvasWithFolders] File uploaded successfully:', uploadedFile.id);

    const fileUrl = `https://${CANVAS_DOMAIN}/files/${uploadedFile.id}/download`;

    // Update report entity
    await base44.entities.StudentReport.update(reportId, {
      canvas_file_id: uploadedFile.id,
      pdf_url: fileUrl,
      status: 'published',
      generated_at: new Date().toISOString(),
    });

    return Response.json({
      success: true,
      message: 'Report uploaded to Canvas file storage successfully',
      fileId: uploadedFile.id,
      fileUrl: fileUrl,
      fileName: finalFileName,
    });
  } catch (error) {
    console.error('[uploadReportToCanvasWithFolders] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});