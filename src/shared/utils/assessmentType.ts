const ASSESSMENT_TYPE_DISPLAY_MAP: Record<string, string> = {
  'home written assignment': 'Written Home Assignment',
  'written home assignment': 'Written Home Assignment',
  'viva voce': 'Internal Viva Voice',
  'internal viva voce': 'Internal Viva Voice',
  'internal viva voice': 'Internal Viva Voice',
  'field visit': 'Field Visit Study Tour/ Group Activity',
  'field visit study tour group activity': 'Field Visit Study Tour/ Group Activity',
  'student driven activity': 'Student Driven Activities',
  'student driven activities': 'Student Driven Activities',
  'literature review': 'Literature/ Book Review',
  'literature book review': 'Literature/ Book Review',
  'book review': 'Literature/ Book Review',
};

export const normalizeAssessmentType = (value?: string | null) =>
  String(value || '')
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const getAssessmentTypeDisplayName = (value?: string | null) => {
  const normalized = normalizeAssessmentType(value);
  return ASSESSMENT_TYPE_DISPLAY_MAP[normalized] || String(value || '');
};

export const assessmentTypeMatches = (value: string | null | undefined, aliases: string[]) => {
  const normalized = normalizeAssessmentType(value);
  return aliases.some((alias) => normalized.includes(normalizeAssessmentType(alias)));
};
