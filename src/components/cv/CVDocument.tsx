import type React from 'react';
import { useEffect, useRef } from 'react';
import type { ApplicationConfig, Profile } from '#shared/types.ts';
import { FONT_STACKS } from '../../utils/fonts';
import { featuredProjects } from '#shared/utils/featuredProjects.ts';
import { joinLines } from '../../utils/lines';
import { useCvOverflow } from './useCvOverflow';
import type { CvBlock, CvOverflow } from './useCvOverflow';
import { pxToMm } from '../../utils/a4';
import '../../styles/document.css';

interface Props {
  profile: Profile;
  application: ApplicationConfig;
  /** Shows the A4 page-end line and an overflow warning — preview contexts only, never the hidden PDF export clone. */
  showOverflowWarning?: boolean;
  /** Notified whenever the measured overflow changes — lets callers gate the PDF export on it. */
  onOverflowChange?: (overflow: CvOverflow) => void;
}

const LABELS = {
  en: {
    contact: 'Contact',
    education: 'Education',
    languages: 'Languages',
    beyondWork: 'Beyond work',
    profile: 'Profile',
    experience: 'Experience',
    projects: 'Projects',
    overflowTitle: (mm: number) => `Doesn't fit one A4 page — about ${mm}mm too long.`,
    overflowAffected: 'Affected:',
  },
  de: {
    contact: 'Kontakt',
    education: 'Ausbildung',
    languages: 'Sprachen',
    beyondWork: 'Neben der Arbeit',
    profile: 'Profil',
    experience: 'Berufserfahrung',
    projects: 'Projekte',
    overflowTitle: (mm: number) => `Passt nicht auf eine A4-Seite – ca. ${mm}mm zu lang.`,
    overflowAffected: 'Betroffen:',
  },
  sv: {
    contact: 'Kontakt',
    education: 'Utbildning',
    languages: 'Språk',
    beyondWork: 'Utanför jobbet',
    profile: 'Profil',
    experience: 'Arbetslivserfarenhet',
    projects: 'Projekt',
    overflowTitle: (mm: number) => `Får inte plats på en A4-sida – cirka ${mm}mm för långt.`,
    overflowAffected: 'Berör:',
  },
} as const;

export function CVDocument({ profile, application, showOverflowWarning = false, onOverflowChange }: Props) {
  const t = LABELS[application.language ?? 'en'];
  const summary = application.summaryOverride ?? profile.summary;

  const projects = featuredProjects(profile, application);

  const skillGroups = application.skillGroupsOverride ?? profile.skillGroups;

  const fontStyle = application.font
    ? ({ '--font-sans': FONT_STACKS[application.font] } as React.CSSProperties)
    : undefined;

  const docPageRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  const asideBlocks: CvBlock[] = [
    ...skillGroups.map((g) => ({ key: g.label, label: g.label })),
    { key: 'education', label: t.education },
    { key: 'languages', label: t.languages },
    { key: 'interests', label: t.beyondWork },
  ];
  const mainBlocks: CvBlock[] = [
    { key: 'summary', label: t.profile },
    { key: 'experience', label: t.experience },
    { key: 'projects', label: t.projects },
  ];

  const overflow = useCvOverflow(docPageRef, asideRef, mainRef, asideBlocks, mainBlocks, showOverflowWarning);

  useEffect(() => {
    onOverflowChange?.(overflow);
  }, [overflow, onOverflowChange]);

  return (
    <div className="doc-page" style={fontStyle} ref={docPageRef}>
      {showOverflowWarning && overflow.overflowing && (
        <div className="cv-overflow-line" style={{ top: overflow.pageEndPx }} />
      )}
      <header className="cv-header">
        <div>
          <div className="cv-name">{profile.name}</div>
          <div className="cv-role">{profile.role}</div>
        </div>
        <nav className="cv-contact" aria-label={t.contact}>
          {joinLines([
            profile.email && (
              <a key="email" href={`mailto:${profile.email}`}>
                {profile.email}
              </a>
            ),
            profile.website && (
              <a key="website" href={`https://${profile.website}`} target="_blank" rel="noopener">
                {profile.website}
              </a>
            ),
            profile.github && (
              <a key="github" href={`https://${profile.github}`} target="_blank" rel="noopener">
                {profile.github}
              </a>
            ),
            profile.linkedin && (
              <a key="linkedin" href={`https://${profile.linkedin}`} target="_blank" rel="noopener">
                {profile.linkedin}
              </a>
            ),
            profile.city,
          ])}
        </nav>
      </header>

      <div className="cv-body">
        <aside ref={asideRef}>
          {skillGroups.map((group) => (
            <div className="sidebar-section" key={group.label}>
              <span className="doc-label">{group.label}</span>
              <div className="skill-tags">
                {group.skills.map((skill) => (
                  <span
                    key={skill}
                    className={group.variant === 'learning' ? 'skill-tag skill-tag--learning' : 'skill-tag'}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ))}

          <div className="sidebar-section">
            <span className="doc-label">{t.education}</span>
            <div className="edu-degree">{profile.education.degree}</div>
            <div className="edu-school">
              {profile.education.school}
              {profile.education.schoolDetail && (
                <>
                  <br />
                  {profile.education.schoolDetail}
                </>
              )}
            </div>
            <div className="edu-year">{profile.education.dates}</div>
          </div>

          <div className="sidebar-section">
            <span className="doc-label">{t.languages}</span>
            <ul className="sidebar-list">
              {profile.languages.map((lang) => (
                <li key={lang.name}>
                  {lang.name}. {lang.level}
                </li>
              ))}
            </ul>
          </div>

          <div className="sidebar-section">
            <span className="doc-label">{t.beyondWork}</span>
            <ul className="sidebar-list">
              {profile.interests.map((interest) => (
                <li key={interest}>{interest}</li>
              ))}
            </ul>
          </div>
        </aside>

        <main ref={mainRef}>
          <section className="main-section">
            <span className="doc-label">{t.profile}</span>
            <p className="summary-text">{summary}</p>
          </section>

          <section className="main-section">
            <span className="doc-label">{t.experience}</span>
            {profile.experience.map((exp) => (
              <div className="exp-entry" key={exp.company + exp.dates}>
                <div className="exp-header">
                  <span className="exp-title">{exp.title}</span>
                  <span className="exp-dates">{exp.dates}</span>
                </div>
                <div className="exp-company">
                  {exp.company}
                  {exp.companyNote && <span style={{ fontWeight: 400, opacity: 0.8 }}> · {exp.companyNote}</span>}
                </div>
                <ul className="exp-bullets">
                  {exp.bullets.map((bullet, i) => (
                    <li key={i}>{bullet}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section className="main-section">
            <span className="doc-label">{t.projects}</span>
            {projects.map((project) => (
              <div className="project-entry" key={project.id}>
                <div className="project-header">
                  <span className="project-name">
                    {project.name}
                    {project.hackathonLabel && (
                      <span className="project-hackathon"> &nbsp;{project.hackathonLabel}</span>
                    )}
                  </span>
                  {project.link && (
                    <a className="project-link" href={project.link} target="_blank" rel="noopener">
                      {project.linkLabel ?? project.link}
                    </a>
                  )}
                </div>
                <div className="project-stack">{project.stack}</div>
                <div className="project-desc">{project.description}</div>
              </div>
            ))}
          </section>
        </main>
      </div>

      {showOverflowWarning && overflow.overflowing && (
        <div className="cv-overflow-banner">
          <strong>{t.overflowTitle(Math.round(pxToMm(overflow.overflowPx)))}</strong>
          <br />
          {t.overflowAffected} {overflow.labels.join(', ')}
        </div>
      )}
    </div>
  );
}
