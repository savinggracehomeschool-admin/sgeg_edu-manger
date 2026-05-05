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

    console.log('[testCanvasUserFiles] Testing Canvas user file storage...');

    // Test: Upload small test file to user's file storage
    console.log('[testCanvasUserFiles] Uploading small test file to user storage...');
    const testContent = 'This is a test file for Canvas user upload';
    const testBlob = new Blob([testContent], { type: 'text/plain' });
    const formData = new FormData();
    formData.append('name', 'test_user_file.txt');
    formData.append('size', testBlob.size);

    const uploadRes = await fetch(`${CANVAS_API_URL}/users/self/files`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CANVAS_API_TOKEN}`,
      },
      body: formData,
    });
    
    const uploadData = await uploadRes.json();
    console.log('[testCanvasUserFiles] Upload response status:', uploadRes.status);
    console.log('[testCanvasUserFiles] Upload data:', uploadData);

    if (!uploadRes.ok) {
      return Response.json({
        success: false,
        status: uploadRes.status,
        error: uploadData,
      });
    }

    return Response.json({
      success: true,
      message: 'User file upload test passed',
      uploadedFileId: uploadData.id,
      fileUrl: `https://${CANVAS_DOMAIN}/files/${uploadData.id}/download`,
    });
  } catch (error) {
    console.error('[testCanvasUserFiles] Error:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});