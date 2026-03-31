import { UniversitySettings } from '../types/types';
import { getPdfHeaderConfig, PdfHeaderConfig } from '../config/pdfHeaderConfig';

/**
 * Returns HTML string for the unified PDF header, matching renderPdfHeader.
 * @param type Assessment type (e.g., 'Quiz', 'Home Written Assignment')
 * @param adminSettings UniversitySettings object
 * @param options.extraLines Extra lines to render below school name (e.g., context-specific)
 */
export function getPdfHeaderHtml(
  type: string,
  adminSettings: UniversitySettings,
  options?: { extraLines?: string[] },
) {
  const config: PdfHeaderConfig = getPdfHeaderConfig(type, adminSettings);
  let html = '';
  html += `<div style="text-align: center; margin-bottom: 20px;">`;
  // Use university header image if available
  if (adminSettings.headerImageUrl) {
    html += `<img src="${adminSettings.headerImageUrl}" style="max-width: 100%; max-height: 100px; object-fit: contain; margin-bottom: 10px;" />`;
  } else if (config.showLogo && config.universityLogoUrl) {
    html += `<img src="${config.universityLogoUrl}" style="max-width: 100%; max-height: 80px; object-fit: contain; margin-bottom: 10px;" />`;
  }
  html += `<h1 style="font-size: 18pt; margin: 0; font-weight: bold; text-transform: uppercase;">${config.universityName}</h1>`;
  if (config.showSchoolName) {
    html += `<h2 style="font-size: 14pt; margin: 5px 0; font-weight: bold;">${config.schoolName}</h2>`;
  }
  if (config.extraLines && config.extraLines.length > 0) {
    config.extraLines.forEach((line) => {
      html += `<div style="font-size: 12pt; font-weight: bold; margin: 7px 0;">${line}</div>`;
    });
  }
  if (options?.extraLines) {
    options.extraLines.forEach((line) => {
      html += `<div style="font-size: 12pt; font-weight: bold; margin: 7px 0;">${line}</div>`;
    });
  }
  // Do not render generated date/time
  html += `</div>`;
  return html;
}
