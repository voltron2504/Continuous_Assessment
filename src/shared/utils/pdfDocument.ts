import jsPDF from 'jspdf';
import html2pdf from 'html2pdf.js';
import { Question, UniversitySettings } from '../types/types';
import { escapeHtml, sanitizeHtml, sanitizeUrl } from './sanitize';

export type PdfDocumentVariant = 'question-paper' | 'typed-submission' | 'handwritten-submission';

export interface PdfVariantMetadata {
  subtitle: string;
}

export interface PdfMetadataRow {
  label: string;
  value?: string | number | null;
}

export interface PdfQuestionBlockOptions {
  questions: Question[];
  answers?: Record<string, any>;
  assessmentType?: string;
  showAnswers?: boolean;
  emptyAnswerText?: string;
  highlightSelectedChoice?: boolean;
  showAutoGradedScore?: boolean;
}

export interface RenderPdfDocumentHeaderOptions {
  componentTitle: string;
  subtitle: string;
  metadataRows: PdfMetadataRow[];
  margin?: number;
}

export interface PdfHtmlRenderOptions {
  filename?: string;
  html2canvasScale?: number;
}

export const pdfDocumentVariants: Record<PdfDocumentVariant, PdfVariantMetadata> = {
  'question-paper': { subtitle: 'Question Paper' },
  'typed-submission': { subtitle: 'Student Typed Submission' },
  'handwritten-submission': { subtitle: 'Student Handwritten Submission' },
};

const loadImageDataUrl = async (source?: string): Promise<string | null> => {
  const safeSource = sanitizeUrl(source);
  if (!safeSource) return null;

  if (safeSource.startsWith('data:image/')) return safeSource;

  // Strategy 1: fetch as blob → FileReader (bypasses canvas CORS/taint issues)
  try {
    const response = await fetch(safeSource, { mode: 'cors' });
    if (response.ok) {
      const blob = await response.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }
  } catch {
    // fetch failed (CORS or network), fall through to canvas approach
  }

  // Strategy 2: Image element + canvas (works for same-origin or CORS-enabled URLs)
  try {
    return await new Promise<string>((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth || image.width;
          canvas.height = image.naturalHeight || image.height;
          const context = canvas.getContext('2d');
          if (!context) {
            reject(new Error('Canvas not available'));
            return;
          }
          context.drawImage(image, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          reject(new Error('Canvas tainted'));
        }
      };
      image.onerror = () => reject(new Error('Image load failed'));
      image.src = safeSource;
    });
  } catch {
    return null;
  }
};

const normalizeText = (value?: string | number | null): string => {
  if (value === null || value === undefined) return '';
  return String(value).trim();
};

const isObjectiveQuestionSet = (questions: Question[], assessmentType?: string): boolean => {
  const normalizedType = String(assessmentType || '').toLowerCase();
  return (
    normalizedType.includes('quiz') ||
    normalizedType.includes('mcq') ||
    questions.some((q) => q.type === 'mcq')
  );
};

export const buildPdfMetadataGridHtml = (metadataRows: PdfMetadataRow[]): string => {
  const rows = metadataRows.filter((row) => normalizeText(row.value));
  if (rows.length === 0) return '';

  return `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px 48px; margin:0 0 28px; font-size:11pt; line-height:1.55;">
      ${rows
        .map(
          (row) => `
            <div>
              <span style="font-weight:700;">${escapeHtml(row.label)}</span>
              <span>${escapeHtml(normalizeText(row.value))}</span>
            </div>
          `,
        )
        .join('')}
    </div>
  `;
};

export const buildPdfQuestionBlocksHtml = ({
  questions,
  answers = {},
  assessmentType,
  showAnswers = false,
  emptyAnswerText = '(No response provided)',
  highlightSelectedChoice = false,
  showAutoGradedScore = false,
}: PdfQuestionBlockOptions): string => {
  const objectiveSet = isObjectiveQuestionSet(questions, assessmentType);

  return questions
    .map((question, index) => {
      const answer = answers[question.id] ?? answers[String(question.id)] ?? '';
      const selectedAnswer = normalizeText(answer);
      const optionsHtml =
        question.options && question.options.length > 0
          ? `
            <div style="margin:10px 0 0 52px; display:flex; flex-direction:column; gap:8px;">
              ${question.options
                .map((option, optionIndex) => {
                  const optionLabel = String.fromCharCode(65 + optionIndex);
                  const isSelected = selectedAnswer === String(option);
                  const background = isSelected && highlightSelectedChoice ? '#dcfce7' : '#ffffff';
                  const border = isSelected && highlightSelectedChoice ? '#16a34a' : '#d1d5db';
                  const badge =
                    isSelected && highlightSelectedChoice
                      ? '<span style="font-size:9pt; font-weight:700; color:#166534;">Selected</span>'
                      : '';
                  return `
                    <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:16px; border:1px solid ${border}; background:${background}; padding:9px 12px; border-radius:10px;">
                      <div><strong>${optionLabel}.</strong> ${sanitizeHtml(option)}</div>
                      ${badge}
                    </div>
                  `;
                })
                .join('')}
            </div>
          `
          : '';

      const answerHtml =
        showAnswers && !objectiveSet
          ? `
            <div style="margin:12px 0 0 52px; padding:12px 14px; border-left:3px solid #1f2937; background:#f8fafc; white-space:pre-wrap;">${sanitizeHtml(selectedAnswer || emptyAnswerText)}</div>
          `
          : '';

      const scoreHtml =
        showAutoGradedScore && question.type === 'mcq' && normalizeText(question.correctAnswer)
          ? `
            <div style="margin:10px 0 0 52px; font-size:10pt; font-weight:700; color:${selectedAnswer === normalizeText(question.correctAnswer) ? '#166534' : '#b91c1c'};">
              Score: ${selectedAnswer === normalizeText(question.correctAnswer) ? Number(question.marks || 0) : 0} / ${Number(question.marks || 0)}
            </div>
          `
          : '';

      return `
        <div style="margin-bottom:22px; page-break-inside:avoid;">
          <div style="display:grid; grid-template-columns:38px 1fr auto; gap:14px; align-items:start;">
            <div style="font-weight:700;">Q${index + 1}.</div>
            <div style="white-space:pre-wrap; line-height:1.6;">${sanitizeHtml(question.text)}</div>
            <div style="font-weight:700; white-space:nowrap;">[${escapeHtml(question.marks)}]</div>
          </div>
          ${optionsHtml}
          ${answerHtml}
          ${scoreHtml}
        </div>
      `;
    })
    .join('');
};

export const buildPdfDocumentHtml = (
  settings: UniversitySettings,
  options: {
    componentTitle: string;
    subtitle: string;
    metadataRows: PdfMetadataRow[];
    bodyHtml: string;
  },
): string => `
  <div style="font-family:'Times New Roman',serif; padding:40px; color:#000; background:#fff; -webkit-print-color-adjust:exact;">
    <div style="text-align:center; margin-bottom:22px;">
      ${settings.headerImageUrl ? `<img src="${sanitizeUrl(settings.headerImageUrl)}" style="max-width:100%; max-height:90px; object-fit:contain; margin-bottom:12px;" />` : ''}
      <div style="font-size:20pt; font-weight:700; text-transform:uppercase;">${escapeHtml(settings.name || 'UNIVERSITY NAME')}</div>
      <div style="font-size:14pt; font-weight:700; margin-top:6px;">${escapeHtml(settings.school || 'SCHOOL NAME')}</div>
      <div style="font-size:15pt; font-weight:700; margin-top:16px; text-transform:uppercase;">${escapeHtml(options.componentTitle)}</div>
      <div style="font-size:12pt; font-weight:700; margin-top:6px; text-transform:uppercase;">${escapeHtml(options.subtitle)}</div>
    </div>
    ${buildPdfMetadataGridHtml(options.metadataRows)}
    <div style="border-top:2px solid #111827; padding-top:20px;">${options.bodyHtml}</div>
  </div>
`;

export const renderPdfHtmlToBlob = async (
  html: string,
  options?: PdfHtmlRenderOptions,
): Promise<Blob> => {
  const element = document.createElement('div');
  element.innerHTML = html;

  return html2pdf()
    .from(element)
    .set({
      margin: 0.5,
      filename: options?.filename || 'document.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: options?.html2canvasScale || 2 },
      jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' },
    })
    .outputPdf('blob');
};

export const renderPdfDocumentHeader = async (
  doc: jsPDF,
  settings: UniversitySettings,
  { componentTitle, subtitle, metadataRows, margin = 20 }: RenderPdfDocumentHeaderOptions,
): Promise<number> => {
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = margin;

  // Header image — matches the HTML header: max-height:90px, margin-bottom:12px
  const headerImage = await loadImageDataUrl(settings.headerImageUrl);
  if (headerImage) {
    try {
      const imageProps = doc.getImageProperties(headerImage);
      const maxWidth = pageWidth - margin * 2;
      const maxHeight = 32; // ~90px at 72 dpi
      const ratio = Math.min(maxWidth / imageProps.width, maxHeight / imageProps.height);
      const width = imageProps.width * ratio;
      const height = imageProps.height * ratio;
      doc.addImage(headerImage, 'PNG', (pageWidth - width) / 2, y, width, height);
      y += height + 4; // ~12px margin-bottom
    } catch {
      // Continue with text-only header if image rendering fails.
    }
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.text((settings.name || 'UNIVERSITY NAME').toUpperCase(), pageWidth / 2, y, {
    align: 'center',
  });
  y += 10;

  doc.setFontSize(14);
  doc.text(settings.school || 'SCHOOL NAME', pageWidth / 2, y, { align: 'center' });
  y += 12;

  doc.setFontSize(15);
  doc.text(componentTitle.toUpperCase(), pageWidth / 2, y, { align: 'center' });
  y += 8;

  doc.setFontSize(12);
  doc.text(subtitle.toUpperCase(), pageWidth / 2, y, { align: 'center' });
  y += 10;

  doc.setLineWidth(0.45);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  doc.setFontSize(11);
  let column = 0;
  const labelWidth = 30;
  const columnWidth = (pageWidth - margin * 2 - 12) / 2;

  metadataRows
    .filter((row) => normalizeText(row.value))
    .forEach((row) => {
      const x = margin + column * (columnWidth + 12);
      doc.setFont('times', 'bold');
      doc.text(row.label, x, y);
      doc.setFont('times', 'normal');
      const valueLines = doc.splitTextToSize(normalizeText(row.value), columnWidth - labelWidth);
      doc.text(valueLines, x + labelWidth, y);
      if (column === 1) {
        const rowHeight = Math.max(valueLines.length * 5, 5);
        y += rowHeight + 3;
      }
      column = column === 0 ? 1 : 0;
    });

  if (column === 1) y += 8;
  doc.line(margin, y, pageWidth - margin, y);
  return y + 8;
};

export const renderPdfQuestionBlocks = (
  doc: jsPDF,
  startY: number,
  {
    questions,
    answers = {},
    assessmentType,
    showAnswers = false,
    emptyAnswerText = '(No response provided)',
    highlightSelectedChoice = false,
    showAutoGradedScore = false,
  }: PdfQuestionBlockOptions,
): { y: number; autoGradedTotal: number; autoGradedMax: number } => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const questionTextWidth = pageWidth - margin * 2 - 28;
  const objectiveSet = isObjectiveQuestionSet(questions, assessmentType);
  let y = startY;
  let autoGradedTotal = 0;
  let autoGradedMax = 0;

  const ensureSpace = (required = 10) => {
    if (y <= pageHeight - margin - required) return;
    doc.addPage();
    y = margin;
  };

  questions.forEach((question, index) => {
    const answer = answers[question.id] ?? answers[String(question.id)] ?? '';
    const selectedAnswer = normalizeText(answer);

    ensureSpace(18);
    doc.setFont('times', 'bold');
    doc.setFontSize(11);
    doc.text(`Q${index + 1}.`, margin, y);
    doc.text(`[${question.marks}]`, pageWidth - margin, y, { align: 'right' });

    doc.setFont('times', 'normal');
    const questionLines = doc.splitTextToSize(question.text, questionTextWidth);
    doc.text(questionLines, margin + 18, y);
    y += Math.max(questionLines.length * 5.5, 6) + 3;

    if (question.options && question.options.length > 0) {
      question.options.forEach((option, optionIndex) => {
        ensureSpace(10);
        const optionLabel = String.fromCharCode(65 + optionIndex);
        const optionLines = doc.splitTextToSize(
          `${optionLabel}. ${option}`,
          questionTextWidth - 10,
        );
        const isSelected = highlightSelectedChoice && selectedAnswer === String(option);
        if (isSelected) {
          doc.setFillColor(220, 252, 231);
          const boxHeight = Math.max(optionLines.length * 5.2 + 4, 10);
          doc.roundedRect(margin + 18, y - 4, pageWidth - margin * 2 - 18, boxHeight, 2, 2, 'F');
        }
        doc.setFont('times', isSelected ? 'bold' : 'normal');
        doc.text(optionLines, margin + 24, y);
        if (isSelected) {
          doc.setFont('times', 'bold');
          doc.setFontSize(9);
          doc.text('Selected', pageWidth - margin - 2, y, { align: 'right' });
          doc.setFontSize(11);
        }
        y += Math.max(optionLines.length * 5.2, 5) + 2;
      });
    }

    if (showAnswers && !objectiveSet) {
      ensureSpace(12);
      const answerText = selectedAnswer || emptyAnswerText;
      const answerLines = doc.splitTextToSize(answerText, questionTextWidth - 6);
      doc.setFont('times', 'normal');
      doc.setTextColor(40, 40, 40);
      doc.text(answerLines, margin + 22, y + 1);
      doc.setTextColor(0, 0, 0);
      y += Math.max(answerLines.length * 5.2, 5) + 4;
    }

    if (showAutoGradedScore && question.type === 'mcq' && normalizeText(question.correctAnswer)) {
      const awarded =
        selectedAnswer === normalizeText(question.correctAnswer) ? Number(question.marks || 0) : 0;
      autoGradedTotal += awarded;
      autoGradedMax += Number(question.marks || 0);
      ensureSpace(9);
      doc.setFont('times', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(awarded > 0 ? 22 : 185, awarded > 0 ? 101 : 28, awarded > 0 ? 52 : 28);
      doc.text(`Score: ${awarded} / ${Number(question.marks || 0)}`, margin + 22, y);
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(11);
      y += 7;
    }

    ensureSpace(8);
    doc.setDrawColor(210, 210, 210);
    doc.line(margin, y, pageWidth - margin, y);
    doc.setDrawColor(0, 0, 0);
    y += 8;
  });

  return { y, autoGradedTotal, autoGradedMax };
};
