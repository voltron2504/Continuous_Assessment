import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getPdfHeaderConfig, PdfHeaderConfig } from '../config/pdfHeaderConfig';
import { UniversitySettings } from '../types/types';

// Centralized header rendering for all PDFs
export function renderPdfHeader(
  doc: jsPDF,
  type: string,
  adminSettings: UniversitySettings,
  options?: { extraLines?: string[] },
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 20;
  const config: PdfHeaderConfig = getPdfHeaderConfig(type, adminSettings);

  // University header image (preferred) or logo
  if (adminSettings.headerImageUrl) {
    // Note: Image loading must be async if not base64, so this is a sync placeholder
    // doc.addImage(adminSettings.headerImageUrl, 'PNG', (pageWidth - 60) / 2, y, 60, 20);
    // y += 24;
  } else if (config.showLogo && config.universityLogoUrl) {
    // doc.addImage(config.universityLogoUrl, 'PNG', (pageWidth - 40) / 2, y, 40, 15);
    // y += 20;
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(18);
  doc.text(config.universityName, pageWidth / 2, y, { align: 'center' });
  y += 10;
  if (config.showSchoolName) {
    doc.setFontSize(14);
    doc.text(config.schoolName, pageWidth / 2, y, { align: 'center' });
    y += 8;
  }
  if (config.extraLines && config.extraLines.length > 0) {
    doc.setFontSize(12);
    config.extraLines.forEach((line) => {
      doc.text(line, pageWidth / 2, y, { align: 'center' });
      y += 7;
    });
  }
  if (options?.extraLines) {
    doc.setFontSize(12);
    options.extraLines.forEach((line) => {
      doc.text(line, pageWidth / 2, y, { align: 'center' });
      y += 7;
    });
  }
  if (config.showGeneratedAt) {
    doc.setFontSize(10);
    doc.text(`Generated At: ${new Date().toLocaleString()}`, pageWidth / 2, y, { align: 'center' });
    y += 7;
  }
  return y;
}

// Example table export (legacy)
export function exportToPDF(
  tableData: any[][],
  fileName: string,
  type = 'Default',
  adminSettings?: UniversitySettings,
) {
  const doc = new jsPDF({ orientation: 'landscape' });
  const y = renderPdfHeader(doc, type, adminSettings || { name: '', school: '', logoUrl: '' });
  autoTable(doc, {
    head: [tableData[0]],
    body: tableData.slice(1),
    startY: y + 4,
    styles: { fontSize: 10, cellPadding: 2 },
    headStyles: { fillColor: [217, 217, 217] },
    margin: { left: 14, right: 14 },
  });
  doc.save(fileName);
}
