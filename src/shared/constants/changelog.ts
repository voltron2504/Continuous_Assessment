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

// Only keep the last 10 changelog entries at build time
const RAW_CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v2.13',
    date: '01 Apr 2026',
    fixes: [
      'Student portal now shows the newest subject/component first and selects it by default.',
      'Mandatory exam guidelines were reorganized into a lighter top notice layout to reduce crowding above pending and completed exams.',
      'Student settings password field now uses a proper form flow for cleaner browser behavior.',
    ],
  },
  {
    version: 'v2.12',
    date: '01 Apr 2026',
    fixes: [
      'Refined mobile exam attempt layout with a fixed full-width header, safer content spacing, and centered bottom submit action.',
      'Improved exam header usability with a tap-open notes info popover and cleaner control sizing.',
      'Updated page titles and final submission progress UI to better communicate saving and syncing states.',
    ],
  },
  {
    version: 'v2.11',
    date: '01 Apr 2026',
    fixes: [
      'Exam attempt page now preserves typed answers more reliably during navigation, refresh, and weak-network situations.',
      'Added clearer submission progress feedback while typed PDF and JSON backups are being saved.',
      'Updated exam attempt header controls, theme toggle, and page titles for a cleaner student experience.',
      'Reduced Firestore read pressure by scoping realtime listeners by portal role.',
    ],
  },
  {
    version: 'v2.10',
    date: '30 Mar 2026',
    fixes: [
      'Fixed React Hooks rules violations in the Document Grader component.',
      'Cleaned up unused variables and imports across the application.',
      'Prepared application code and Google Drive integration paths for App V2 deployment.',
    ],
  },
  {
    version: 'v2.9',
    date: '29 Mar 2026',
    fixes: [
      'Stabilized assessment submission logic and evaluation process errors.',
      'Consolidated and refined student portal mobile navigation.',
      'Performed code formatting and final release checks.',
    ],
  },
  {
    version: 'v2.8',
    date: '28 Mar 2026',
    fixes: [
      'Added a new Faculty Progress tab in the Admin portal to track real-time faculty grading workloads and component statuses.',
      'Refined network offline indicator into a concise, non-intrusive pill at the top of the interface.',
      'Compacted admin dashboard stat cards for a single horizontal row experience on all screen sizes.',
      'Fixed evaluated status badge coloring issues on the faculty progress view.',
    ],
  },
  {
    version: 'v2.7',
    date: '28 Mar 2026',
    fixes: [
      'Faculty Portal: Added robust Export XLSX and Export CSV for student evaluation reports with full formatting, merged cells, and cross-platform compatibility.',
      'Removed legacy XLS and PDF export options for clarity and reliability.',
      'Fixed all lint and Prettier formatting issues across the codebase.',
      'Improved error handling and export reliability for large reports.',
    ],
  },
  {
    version: 'v2.6',
    date: '28 Mar 2026',
    fixes: [
      'Admin Portal Transformation: Replaced the side-navigation with a modern top-header pattern to maximize data space.',
      'Enhanced Data Downloads: Refactored reports and submissions into horizontal, collapsible faculty-wise cards for better scrolling and organization.',
      'Faculty Dashboard Refresh: Moved navigation to the top header for mobile/desktop consistency.',
      'Academic Load Optimization: Streamlined academic load displays and color-coded component status buttons (Grey/Purple/Green).',
      'Unified Branding: Integrated theme toggling and profile menus across all portals with a consistent visual language.',
    ],
  },
  {
    version: 'v2.5',
    date: '27 Mar 2025',
    fixes: [
      'Offline and slow-network warning banner added.',
      'Save button on grading panel now prevents accidental double-submission.',
      'Improved app crash recovery  a friendly error screen replaces the blank white page.',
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

export const CHANGELOG: ChangelogEntry[] = RAW_CHANGELOG.slice(0, 10);
