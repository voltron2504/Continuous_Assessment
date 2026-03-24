import { describe, expect, it } from 'vitest';
import { usesDefaultPlaceholderSettings } from '../utils/settingsGuards';

describe('usesDefaultPlaceholderSettings', () => {
  const defaults = {
    name: 'Noida International University',
    school: 'School of Engineering & Technology',
    logoUrl: 'https://api.dicebear.com/7.x/identicon/svg?seed=NIU',
  };

  it('returns true when values match defaults with casing/spacing differences', () => {
    const current = {
      name: '  noida international university ',
      school: 'SCHOOL OF ENGINEERING & TECHNOLOGY',
      logoUrl: 'https://api.dicebear.com/7.x/identicon/svg?seed=NIU',
    };

    expect(usesDefaultPlaceholderSettings(current, defaults)).toBe(true);
  });

  it('returns false when any one key differs', () => {
    const current = {
      name: 'Noida International University',
      school: 'School of Engineering & Technology',
      logoUrl: 'https://example.org/custom-logo.png',
    };

    expect(usesDefaultPlaceholderSettings(current, defaults)).toBe(false);
  });
});
