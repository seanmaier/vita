import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchLeads, updateLead } from '../utils/api';
import type { ApplicationConfig, JobLead, JobLeadStatus } from '#shared/types.ts';
import { effectiveApp, useApplications } from '../api/applications';
import { LeadListSkeleton } from '../components/Skeleton';
import { actionButton, LeadRow, type LeadAction } from '../components/leads/LeadRow';
import { UndoBar } from '../components/leads/UndoBar';
import { byScoreDesc, groupLeads, TRIAGE_GROUPS, type TriageGroup } from '../utils/leadTriage';

type Filter = Extract<JobLeadStatus, 'rated' | 'new' | 'dismissed'>;

const FILTERS: { status: Filter; label: string }[] = [
  { status: 'rated', label: 'To decide' },
  { status: 'new', label: 'Unrated' },
  { status: 'dismissed', label: 'Dismissed' },
];

/** The statuses a tab shows: leads marked as interested stay on top of the leads to decide, not on a tab of their own. */
const STATUSES: Record<Filter, JobLeadStatus[]> = {
  rated: ['interested', 'rated'],
  new: ['new'],
  dismissed: ['dismissed'],
};

const fetchTab = async (filter: Filter): Promise<JobLead[]> =>
  (await Promise.all(STATUSES[filter].map((s) => fetchLeads(s)))).flat();

// No "Mark as applied": a lead is applied by linking an application, whose status then counts.
const DISMISS: LeadAction = { label: 'Dismiss', status: 'dismissed', icon: '✕', tone: 'danger' };
const OPEN_ACTIONS: LeadAction[] = [{ label: 'Interested', status: 'interested', icon: '☆', tone: 'accent' }, DISMISS];

/** Where a lead goes back to: rated if it has a score, else unrated. */
const undecided = (lead: JobLead): JobLeadStatus => (lead.score === null ? 'new' : 'rated');

/** The actions a lead offers. */
function actionsFor(lead: JobLead): LeadAction[] {
  if (lead.status === 'dismissed') return [{ label: 'Restore', status: undecided(lead), icon: '↺', tone: 'neutral' }];
  if (lead.status === 'interested') {
    // The filled star takes the mark back.
    return [{ label: 'Not interested', status: undecided(lead), icon: '★', tone: 'accent', pressed: true }, DISMISS];
  }
  return OPEN_ACTIONS;
}

const tabClass = (active: boolean) =>
  `font-mono text-[11px] bg-transparent border-0 border-b-2 px-3 py-2 cursor-pointer ${
    active ? 'border-accent text-accent' : 'border-transparent text-ink-3 hover:text-ink-invert'
  }`;

const VERB: Partial<Record<JobLeadStatus, string>> = { dismissed: 'Dismissed', interested: 'Interested' };

interface Counts {
  /** Rated and interested leads together: everything on "To decide". */
  rated: number;
  interested: number;
  new: number;
  estimated: number;
}

/** A change the user can still take back: the leads as they were before it. */
interface Undoable {
  message: string;
  before: JobLead[];
  /** The change itself, so an undo never overtakes it. */
  saving: Promise<unknown>;
}

function sortFor(filter: Filter, leads: JobLead[]): JobLead[] {
  return filter === 'rated'
    ? [...leads].sort(byScoreDesc)
    : [...leads].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

function Summary({ counts }: { counts: Counts | null }) {
  if (!counts) return null;
  const parts = [`${counts.rated} to decide`];
  if (counts.interested) parts.push(`${counts.interested} of them interested`);
  if (counts.estimated) parts.push(`${counts.estimated} estimated`);
  parts.push(`${counts.new} unrated`);
  return <p className="font-mono text-[11px] text-ink-3 m-0 mb-4">{parts.join(' · ')}</p>;
}

function GroupSection({
  group,
  leads,
  onlyGroup,
  applications,
  onAction,
  onLink,
  onDismissAll,
}: {
  group: (typeof TRIAGE_GROUPS)[number];
  leads: JobLead[];
  onlyGroup: boolean;
  applications: ApplicationConfig[];
  onAction: (lead: JobLead, status: JobLeadStatus) => void;
  onLink: (lead: JobLead, applicationId: string) => void;
  onDismissAll: () => void;
}) {
  const heading = (
    <span className="font-mono text-[12px] text-ink-invert">
      <span className={group.group === 'interested' ? 'text-accent' : undefined}>{group.label}</span>{' '}
      <span className="text-ink-3">({leads.length})</span>
      <span className="text-ink-3 text-[11px] ml-2">{group.hint}</span>
    </span>
  );
  const list = (
    <ul className="list-none p-0 m-0 mt-2 flex flex-col gap-2">
      {leads.map((lead) => (
        <LeadRow
          key={lead.id}
          lead={lead}
          actions={actionsFor(lead)}
          applications={applications}
          highlight={lead.status === 'interested'}
          onAction={(status) => onAction(lead, status)}
          onLink={(applicationId) => onLink(lead, applicationId)}
        />
      ))}
    </ul>
  );
  if (group.group !== 'unlikely') {
    return (
      <section aria-label={group.label}>
        <h2 className="m-0">{heading}</h2>
        {list}
      </section>
    );
  }
  // Unlikely leads stay folded unless they are all there is, and can go in one step.
  return (
    <section aria-label={group.label}>
      <details open={onlyGroup}>
        <summary className="cursor-pointer select-none text-ink-3">{heading}</summary>
        <div className="mt-2">
          <button className={actionButton} type="button" onClick={onDismissAll}>
            Dismiss all {leads.length}
          </button>
        </div>
        {list}
      </details>
    </section>
  );
}

export function LeadsPage() {
  const [filter, setFilter] = useState<Filter>('rated');
  // null while loading.
  const [leads, setLeads] = useState<JobLead[] | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [undoable, setUndoable] = useState<Undoable | null>(null);
  // The tab currently shown, so a late result can tell whether it still applies.
  const filterRef = useRef(filter);
  filterRef.current = filter;

  const { data: appRecords } = useApplications();
  const applications = useMemo(() => (appRecords ?? []).map(effectiveApp).filter((a) => !a.deletedAt), [appRecords]);

  const refreshCounts = useCallback(() => {
    Promise.all([fetchTab('rated'), fetchLeads('new')])
      .then(([toDecide, unrated]) =>
        setCounts({
          rated: toDecide.length,
          interested: toDecide.filter((l) => l.status === 'interested').length,
          new: unrated.length,
          estimated: toDecide.filter((l) => l.basis === 'estimated').length,
        }),
      )
      .catch(() => setCounts(null));
  }, []);

  useEffect(refreshCounts, [refreshCounts]);

  useEffect(() => {
    let cancelled = false;
    setLeads(null);
    setLoadError(null);
    setActionError(null);
    fetchTab(filter)
      .then((list) => {
        if (!cancelled) setLeads(sortFor(filter, list));
      })
      .catch((e) => {
        if (!cancelled) setLoadError(message(e, 'Loading the job leads failed.'));
      });
    return () => {
      cancelled = true;
    };
  }, [filter]);

  /** Puts leads back into the list shown, if they belong to the tab that is still open. */
  const putBack = (from: Filter, back: JobLead[]) => {
    if (filterRef.current !== from) return;
    setLeads((cur) => cur && sortFor(from, [...cur.filter((l) => !back.some((b) => b.id === l.id)), ...back]));
  };

  // Changes the leads right away and puts back those the server refuses. A lead
  // that still belongs on the tab (e.g. one marked as interested) stays and moves up.
  const move = async (moved: JobLead[], patch: Partial<Pick<JobLead, 'status' | 'applicationId'>>, what: string) => {
    const from = filter;
    setActionError(null);
    const stays = patch.status !== undefined && STATUSES[from].includes(patch.status);
    setLeads((cur) => {
      if (!cur) return cur;
      const rest = cur.filter((l) => !moved.some((m) => m.id === l.id));
      return stays ? sortFor(from, [...rest, ...moved.map((l) => ({ ...l, ...patch }))]) : rest;
    });
    const saving = Promise.allSettled(moved.map((l) => updateLead(l.id, patch)));
    setUndoable({ message: what, before: moved, saving });
    const results = await saving;
    const failed = moved.filter((_, i) => results[i].status === 'rejected');
    if (failed.length) {
      const reason = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      setActionError(message(reason.reason, 'Updating the job lead failed.'));
      setUndoable(null);
      putBack(from, failed);
    }
    refreshCounts();
  };

  const undo = async () => {
    if (!undoable) return;
    const { before, saving } = undoable;
    setUndoable(null);
    setActionError(null);
    const from = filter;
    try {
      await saving;
      await Promise.all(before.map((l) => updateLead(l.id, { status: l.status, applicationId: l.applicationId })));
      putBack(
        from,
        before.filter((l) => STATUSES[from].includes(l.status)),
      );
    } catch (e) {
      setActionError(message(e, 'Undoing failed.'));
    }
    refreshCounts();
  };

  const onAction = (lead: JobLead, status: JobLeadStatus) => {
    const verb = lead.status === 'interested' && status !== 'dismissed' ? 'Not interested' : VERB[status];
    void move([lead], { status }, `${verb ?? 'Restored'}: ${lead.title}`);
  };

  const onLink = (lead: JobLead, applicationId: string) =>
    void move([lead], { status: 'applied', applicationId }, `Linked to application: ${lead.title}`);

  const hideUndo = useCallback(() => setUndoable(null), []);

  const groups = leads && filter === 'rated' ? groupLeads(leads) : null;
  const filled = groups ? TRIAGE_GROUPS.filter((g) => groups[g.group].length) : [];

  return (
    <div className="min-h-screen bg-bg pt-6 px-4 pb-32 max-w-[900px] mx-auto sm:pt-12 sm:px-8">
      <header className="mb-6 sm:mb-8 font-mono text-[15px] flex flex-wrap items-center gap-x-5 gap-y-1">
        <Link className="text-[11px] text-ink-3 no-underline hover:text-ink-invert" to="/">
          ← Applications
        </Link>
        <span>
          <span className="text-ink-3">~/</span>
          <span className="text-accent">leads</span>
          <span className="text-ink-3 animate-pulse"> _</span>
        </span>
      </header>

      <Summary counts={counts} />

      <div className="flex border-b border-rule mb-5" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.status}
            className={tabClass(f.status === filter)}
            type="button"
            role="tab"
            aria-selected={f.status === filter}
            onClick={() => setFilter(f.status)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {actionError && <p className="text-[12px] text-status-rejected mb-3">{actionError}</p>}

      {loadError ? (
        <p className="text-[12px] text-status-rejected">{loadError}</p>
      ) : leads === null ? (
        <LeadListSkeleton />
      ) : leads.length === 0 ? (
        <p className="font-mono text-[12px] text-ink-3">
          {filter === 'rated' ? 'nothing left to decide.' : 'no job leads here.'}
        </p>
      ) : groups ? (
        <div className="flex flex-col gap-6">
          {filled.map((g) => (
            <GroupSection
              key={g.group}
              group={g}
              leads={groups[g.group as TriageGroup]}
              onlyGroup={filled.length === 1}
              applications={applications}
              onAction={onAction}
              onLink={onLink}
              onDismissAll={() =>
                void move(
                  groups.unlikely,
                  { status: 'dismissed' },
                  `Dismissed ${groups.unlikely.length} unlikely leads`,
                )
              }
            />
          ))}
        </div>
      ) : (
        <ul className="list-none p-0 m-0 flex flex-col gap-2">
          {leads.map((lead) => (
            <LeadRow
              key={lead.id}
              lead={lead}
              actions={actionsFor(lead)}
              applications={applications}
              onAction={(status) => onAction(lead, status)}
              onLink={(applicationId) => onLink(lead, applicationId)}
            />
          ))}
        </ul>
      )}

      {undoable && <UndoBar message={undoable.message} onUndo={() => void undo()} onDone={hideUndo} />}
    </div>
  );
}
