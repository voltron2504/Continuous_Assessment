import { getAssessmentTypeDisplayName } from '../utils/assessmentType';

// Centralized config for PDF headers for all assessment types

export interface PdfHeaderConfig {
  universityLogoUrl?: string;
  universityName: string;
  schoolName: string;
  showSchoolName: boolean;
  showLogo: boolean;
  showGeneratedAt: boolean;
  extraLines?: string[];
  // Add more fields as needed
}

// Default config, can be extended per type
export const defaultPdfHeaderConfig: PdfHeaderConfig = {
  universityLogoUrl: '', // To be filled from admin settings
  universityName: 'UNIVERSITY NAME',
  schoolName: 'SCHOOL NAME',
  showSchoolName: true,
  showLogo: true,
  showGeneratedAt: false,
  extraLines: [],
};

// Mapping per assessment type
export const pdfHeaderConfigMap: Record<string, Partial<PdfHeaderConfig>> = {
  'Written Home Assignment': {
    extraLines: ['WRITTEN HOME ASSIGNMENT'],
  },
  Quiz: {
    extraLines: ['QUIZ'],
  },
  'Internal Viva Voice': {
    extraLines: ['INTERNAL VIVA VOICE'],
  },
  'Class Test': {
    extraLines: ['CLASS TEST'],
  },
  Attendance: {
    extraLines: ['ATTENDANCE'],
  },
  // Add other types as needed
};

// Utility to get config for a type
export function getPdfHeaderConfig(type: string, adminSettings: any): PdfHeaderConfig {
  const base = { ...defaultPdfHeaderConfig };
  if (adminSettings) {
    base.universityLogoUrl = adminSettings.logoUrl || base.universityLogoUrl;
    // Always use adminSettings.name and adminSettings.school for header
    base.universityName = adminSettings.name || base.universityName;
    base.schoolName = adminSettings.school || base.schoolName;
  }
  const displayType = getAssessmentTypeDisplayName(type);
  return { ...base, ...(pdfHeaderConfigMap[displayType] || {}) };
}
