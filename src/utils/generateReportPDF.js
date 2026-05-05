import { jsPDF } from 'jspdf';

export async function generateReportPDFFromHTML(sisId, studentName, term, year) {
  try {
    console.log('[PDF Debug] Checking for required libraries...');
    
    // Wait for html2canvas (loaded via CDN)
    let attempts = 0;
    while (!window.html2canvas && attempts < 100) {
      await new Promise(r => setTimeout(r, 100));
      attempts++;
    }
    if (!window.html2canvas) {
      throw new Error('html2canvas library not loaded from CDN');
    }

    // Get the report element
    const element = document.getElementById('report-card-printable');
    if (!element) {
      throw new Error('Report card element not found - ensure ReportCardPreview is rendered');
    }
    console.log('[PDF Debug] Report element found');

    // Render to canvas
    console.log('[PDF Debug] Starting html2canvas conversion...');
    const canvas = await window.html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
    });
    console.log('[PDF Debug] Canvas created successfully');

    const imgData = canvas.toDataURL('image/png');
    
    console.log('[PDF Debug] Creating jsPDF instance...');
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = 0;

  doc.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    doc.addPage();
    doc.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

    const filename = `${sisId}_${studentName}_Term${term}_${year}_Report.pdf`;
    console.log('[PDF Debug] Saving PDF as:', filename);
    doc.save(filename);
    console.log('[PDF Debug] PDF generated and saved successfully');

  } catch (error) {
    console.error('[PDF Error] Failed to generate PDF:', error.message);
    console.error('[PDF Error Stack]:', error.stack);
    // Re-throw with context
    throw new Error(`PDF generation failed: ${error.message}`);
  }
}