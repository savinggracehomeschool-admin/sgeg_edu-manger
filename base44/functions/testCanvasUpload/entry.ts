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

    console.log('[testCanvasUpload] Testing Canvas connectivity...');
    console.log('[testCanvasUpload] CANVAS_DOMAIN:', CANVAS_DOMAIN);
    console.log('[testCanvasUpload] CANVAS_API_URL:', CANVAS_API_URL);

    // Test 1: Get user info
    console.log('[testCanvasUpload] Test 1: Getting user info from Canvas...');
    const userRes = await fetch(`${CANVAS_API_URL}/users/self`, {
      headers: { 'Authorization': `Bearer ${CANVAS_API_TOKEN}` },
    });
    const userData = await userRes.json();
    console.log('[testCanvasUpload] User response status:', userRes.status);
    console.log('[testCanvasUpload] User data:', userData);

    if (!userRes.ok) {
      return Response.json({
        success: false,
        test: 'user_info',
        status: userRes.status,
        error: userData,
      });
    }

    // Test 2: Get root folder
    console.log('[testCanvasUpload] Test 2: Getting root folder...');
    const folderRes = await fetch(`${CANVAS_API_URL}/users/self/folders/root`, {
      headers: { 'Authorization': `Bearer ${CANVAS_API_TOKEN}` },
    });
    const folderData = await folderRes.json();
    console.log('[testCanvasUpload] Folder response status:', folderRes.status);
    console.log('[testCanvasUpload] Folder data:', folderData);

    if (!folderRes.ok) {
      return Response.json({
        success: false,
        test: 'root_folder',
        status: folderRes.status,
        error: folderData,
      });
    }

    // Test 3: Upload a small test file
    console.log('[testCanvasUpload] Test 3: Uploading small test file...');
    const testContent = 'This is a test file for Canvas upload';
    const testBlob = new Blob([testContent], { type: 'text/plain' });
    const formData = new FormData();
    formData.append('name', 'test_file.txt');
    formData.append('size', testBlob.size);

    const uploadRes = await fetch(`${CANVAS_API_URL}/folders/${folderData.id}/files`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CANVAS_API_TOKEN}`,
      },
      body: formData,
    });
    
    const uploadData = await uploadRes.json();
    console.log('[testCanvasUpload] Upload response status:', uploadRes.status);
    console.log('[testCanvasUpload] Upload data:', uploadData);

    if (!uploadRes.ok) {
      return Response.json({
        success: false,
        test: 'file_upload',
        status: uploadRes.status,
        error: uploadData,
      });
    }

    return Response.json({
      success: true,
      message: 'All Canvas tests passed',
      tests: {
        user_info: 'OK',
        root_folder: 'OK',
        file_upload: 'OK',
      },
      details: {
        user: userData.name,
        rootFolderId: folderData.id,
        uploadedFileId: uploadData.id,
      },
    });
  } catch (error) {
    console.error('[testCanvasUpload] Error:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});