import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ApplicationConfig, JobLead, JobLeadStatus } from '#shared/types.ts';
import { CriteriaBreakdown } from '../CriteriaBreakdown';
import { CHECK_SCORE, WORTH_SCORE } from '../../utils/leadTriage';
import { CopyLeadId } from './CopyLeadId';
import { LeadDates } from './LeadDates';
import { LeadMoreMenu } from './LeadMoreMenu';
import { LeadVerdict } from './LeadVerdict';
import { LinkApplicationDialog } from './LinkApplicationDialog';

/** A decision on a lead, shown as an icon button; the label is its tooltip and accessible name. */
export interface LeadAction {
  label: string;
  status: JobLeadStatus;
  icon: string;
  /** The colour it takes on hover (and always, when pressed). */
  tone: 'accent' | 'danger' | 'neutral';
  /** Whether the lead already is what the button stands for, e.g. the filled star of an interested lead. */
  pressed?: boolean;
}

const TONE: Record<LeadAction['tone'], { hover: string; on: string }> = {
  accent: { hover: 'hover:text-accent hover:border-accent', on: 'text-accent border-accent' },
  danger: { hover: 'hover:text-status-rejected hover:border-status-rejected', on: 'text-status-rejected' },
  neutral: { hover: 'hover:text-ink-invert hover:border-ink-2', on: 'text-ink-invert' },
};

const iconButton = (action: LeadAction) =>
  `font-mono text-[14px] leading-none w-8 h-7 flex items-center justify-center bg-transparent border rounded cursor-pointer transition-colors duration-150 ${
    action.pressed ? TONE[action.tone].on : 'text-ink-3 border-rule'
  } ${TONE[action.tone].hover}`;

const primaryButton =
  'font-mono text-[11px] bg-transparent border border-accent text-accent rounded px-2.5 py-1 no-underline cursor-pointer transition-colors duration-150 hover:bg-accent hover:text-bg';

const ESTIMATED_TITLE = "Estimated: the posting wasn't readable, so only title, company and location were rated";

export const actionButton =
  'font-mono text-[11px] bg-transparent border border-rule text-ink-2 rounded px-2.5 py-1 cursor-pointer transition-colors duration-150 hover:text-ink-invert hover:border-ink-2';

function scoreClass(score: number): string {
  if (score >= WORTH_SCORE) return 'text-status-offer border-status-offer';
  if (score >= CHECK_SCORE) return 'text-ink-2 border-ink-2';
  return 'text-ink-3 border-rule';
}

function ScoreBadge({ lead }: { lead: JobLead }) {
  if (lead.score === null) return null;
  const estimated = lead.basis === 'estimated';
  return (
    <span
      className={`font-mono text-[12px] font-semibold border rounded px-2 py-0.5 shrink-0 tabular-nums ${scoreClass(lead.score)} ${estimated ? 'border-dashed' : ''}`}
      title={estimated ? ESTIMATED_TITLE : 'Match score, from the posting'}
    >
      {estimated && <span className="sr-only">estimated </span>}
      {estimated ? '~' : ''}
      {lead.score}%
    </span>
  );
}

/** One job lead as a compact row: what it is, how it was rated and what can be done with it. */
export function LeadRow({
  lead,
  actions,
  applications,
  onAction,
  onLink,
  highlight = false,
}: {
  lead: JobLead;
  actions: LeadAction[];
  /** Existing applications to offer in "Link existing" (trashed ones excluded by the caller). */
  applications: ApplicationConfig[];
  onAction: (status: JobLeadStatus) => void;
  onLink: (applicationId: string) => void;
  /** Makes the row glow, for a lead marked as interested. */
  highlight?: boolean;
}) {
  const [linking, setLinking] = useState(false);
  const meta = [lead.company, lead.location, lead.source].filter(Boolean).join(' · ');
  return (
    <li
      className={`bg-surface border rounded-[5px] px-4 py-3 flex flex-col gap-2 ${
        highlight ? 'border-accent shadow-[0_0_14px_-3px_var(--color-accent)]' : 'border-rule'
      }`}
    >
      <div className="flex items-start gap-3">
        <ScoreBadge lead={lead} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold text-ink-invert break-words m-0">
            <a
              className="text-inherit no-underline hover:underline"
              href={lead.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {lead.title}
            </a>
          </h3>
          <p className="font-mono text-[11px] text-ink-3 break-words m-0 mt-0.5">
            <CopyLeadId id={lead.id} /> {meta}
            {lead.basis === 'estimated' && <span className="ml-2 text-ink-2">· estimated</span>}
          </p>
          <LeadDates receivedAt={lead.receivedAt} ratedAt={lead.ratedAt} />
        </div>
      </div>
      {lead.snippet && (
        <p className="font-mono text-[11px] text-ink-2 break-words m-0" title="From the alert mail">
          <span className="text-ink-3">mail: </span>
          {lead.snippet}
        </p>
      )}
      {lead.verdict && <LeadVerdict verdict={lead.verdict} />}
      {lead.exclusion && !lead.criteria?.length && (
        <p className="font-mono text-[11px] text-status-rejected m-0">Excluded: {lead.exclusion}</p>
      )}
      <CriteriaBreakdown criteria={lead.criteria} exclusion={lead.exclusion} />
      <div className="flex flex-wrap items-center gap-2">
        <a
          className="font-mono text-[11px] text-accent no-underline hover:underline mr-1"
          href={lead.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open posting ↗
        </a>
        {lead.applicationId ? (
          <Link
            className="font-mono text-[11px] text-accent no-underline hover:underline mr-1"
            to={`/application/${encodeURIComponent(lead.applicationId)}`}
          >
            View application ↗
          </Link>
        ) : null}
        <div className="ml-auto flex items-center gap-1.5">
          {!lead.applicationId && (
            <>
              <Link
                className={primaryButton}
                aria-label={`Create application: ${lead.title}`}
                to={{ pathname: '/application/new', search: `leadId=${lead.id}` }}
              >
                + Create application
              </Link>
              <LeadMoreMenu title={lead.title} items={[{ label: 'Link existing', onSelect: () => setLinking(true) }]} />
            </>
          )}
          {actions.length > 0 && <span className="w-px h-5 bg-rule mx-1" aria-hidden="true" />}
          {actions.map((a) => (
            <button
              key={a.label}
              className={iconButton(a)}
              type="button"
              title={a.label}
              aria-label={`${a.label}: ${lead.title}`}
              aria-pressed={a.pressed}
              onClick={() => onAction(a.status)}
            >
              {a.icon}
            </button>
          ))}
        </div>
      </div>
      {linking && (
        <LinkApplicationDialog
          lead={lead}
          applications={applications}
          onLink={(applicationId) => {
            setLinking(false);
            onLink(applicationId);
          }}
          onClose={() => setLinking(false)}
        />
      )}
    </li>
  );
}
