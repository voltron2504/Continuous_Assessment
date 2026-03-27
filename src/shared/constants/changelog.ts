/**
 * CHANGELOG — Client-side Release Notes
 *
 * This file is bundled at build time. Zero Firestore reads/writes.
 * To add a new release: prepend a new entry to the CHANGELOG array.
 *
 * Convention:
 *   version  —  human-readable label shown to users (e.g. "v2.4")
 *   date     —  display date (e.g. "27 Mar 2025")
 *   fixes    —  array of short user-facing descriptions (max ~5 lines each)
 */

export interface ChangelogEntry {
  version: string;
  date: string;
  fixes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v2.5',
    date: '27 Mar 2025',
    fixes: [
      'Offline and slow-network warning banner added.',
      'Save button on grading panel now prevents accidental double-submission.',
      'Improved app crash recovery — a friendly error screen replaces the blank white page.',
      'Unknown URLs now show a proper 404 page instead of silently redirecting.',
    ],
  },
  {
    version: 'v2.4',
    date: '15 Mar 2025',
    fixes: [
      'Assessment deployment across v1 and v2 domains stabilized.',
      'Fixed an issue where saving assessments could silently fail.',
    ],
  },
  {
    version: 'v2.3',
    date: '14 Mar 2025',
    fixes: [
      'Mobile UI optimized: bottom navigation no longer overlaps content.',
      'Reduced padding and icon sizes for a cleaner mobile experience.',
    ],
  },
];
