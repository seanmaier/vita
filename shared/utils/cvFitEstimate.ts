// A best-effort, server-side "does this CV probably fit one A4 page" check —
// for API callers (scripts, assistants) that have no browser to run the
// precise measurement CVDocument/useCvOverflow do. It approximates each
// section's wrapped line count from plain character and item counts, with no
// real font metrics or layout engine behind it, so it's deliberately
// conservative: calibrated against two real applications that are known (from
// the exact browser measurement) to run several centimeters past one page, so
// it flags at least cases that clearly obvious. It can still miss borderline
// overflow or flag some CVs that would actually fit — the browser check
// in the app is the one to trust before actually exporting. Recalibrate
// BUDGET_LINES against fresh real examples if it starts misfiring often.
import type { ApplicationConfig, Profile } from '#shared/types.ts';
import { featuredProjects } from './featuredProjects.ts';

export interface CvFitEstimate {
  fits: boolean;
  /** Present only when `fits` is false: a rough estimate of why. */
  note?: string;
}

// Roughly how many short skill tags fit per sidebar row, and how many
// characters of body text fit per wrapped line in the main column — both at
// the font sizes and column widths document.css currently uses.
const SKILLS_PER_ROW = 3;
const CHARS_PER_LINE = 85;
// Deliberately conservative (see file comment): low enough that both
// known-overflowing real applications land above it.
const BUDGET_LINES = 30;

function textLines(text: string): number {
  return Math.max(1, Math.ceil(text.length / CHARS_PER_LINE));
}

function sidebarLines(profile: Profile, skillGroups: Profile['skillGroups']): number {
  const groups = skillGroups.reduce((sum, g) => sum + 1 + Math.ceil(g.skills.length / SKILLS_PER_ROW), 0);
  const education = 2 + (profile.education.schoolDetail ? 1 : 0);
  const languages = 1 + profile.languages.length;
  const interests = 1 + profile.interests.length;
  return groups + education + languages + interests;
}

function mainLines(profile: Profile, summary: string, projects: Profile['projects']): number {
  const summaryLines = 1 + textLines(summary);
  const experienceLines =
    1 + profile.experience.reduce((sum, e) => sum + 1 + e.bullets.reduce((s, b) => s + textLines(b), 0), 0);
  const projectLines = 1 + projects.reduce((sum, p) => sum + 2 + textLines(p.description), 0);
  return summaryLines + experienceLines + projectLines;
}

/** A rough estimate of whether this application's CV fits one A4 page — see the file comment for its limits. */
export function estimateCvFit(profile: Profile, application: ApplicationConfig): CvFitEstimate {
  const skillGroups = application.skillGroupsOverride ?? profile.skillGroups;
  const summary = application.summaryOverride ?? profile.summary;
  const projects = featuredProjects(profile, application);

  const lines = Math.max(sidebarLines(profile, skillGroups), mainLines(profile, summary, projects));
  if (lines <= BUDGET_LINES) return { fits: true };
  return {
    fits: false,
    note:
      'Rough estimate (not the exact browser check): this CV likely runs past one A4 page. ' +
      'Consider shortening the summary, skills, experience bullets or project descriptions. ' +
      'Open the application in the app to see exactly where it overflows.',
  };
}
