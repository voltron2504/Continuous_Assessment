import { UniversitySettings } from '../types/types';

const normalize = (value?: string): string => (value || '').trim().toLowerCase();

export const usesDefaultPlaceholderSettings = (
  current: Pick<UniversitySettings, 'name' | 'school' | 'logoUrl'>,
  defaults: Pick<UniversitySettings, 'name' | 'school' | 'logoUrl'>,
): boolean => {
  return (
    normalize(current.name) === normalize(defaults.name) &&
    normalize(current.school) === normalize(defaults.school) &&
    normalize(current.logoUrl) === normalize(defaults.logoUrl)
  );
};
