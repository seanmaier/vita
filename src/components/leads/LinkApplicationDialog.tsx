import { useState } from 'react';
import type { ApplicationConfig, JobLead } from '#shared/types.ts';
import { sameUrl } from '#shared/utils/url.ts';
import { nafInput } from '../../styles/formStyles';

const rowBtn =
  'flex items-center justify-between gap-3 text-left bg-surface border border-rule rounded-[6px] py-2.5 px-3.5 cursor-pointer transition-colors duration-100 hover:border-accent';

function Row({ app, highlight, onPick }: { app: ApplicationConfig; highlight?: boolean; onPick: () => void }) {
  return (
    <button className={`${rowBtn} ${highlight ? 'border-accent' : ''}`} onClick={onPick}>
      <span className="min-w-0">
        <span className="font-sans text-[13px] text-ink-invert block truncate">{app.company}</span>
        <span className="font-mono text-[11px] text-ink-3 block truncate">{app.role}</span>
      </span>
      {highlight && (
        <span className="font-mono text-[10px] text-accent border border-accent rounded px-1.5 py-0.5 shrink-0">
          same URL
        </span>
      )}
    </button>
  );
}

/**
 * Links a lead to one of the user's existing applications instead of
 * creating a new one. Applications whose URL matches the posting (see
 * shared/utils/url.ts) are suggested up top; the rest can still be found by
 * searching, since the match is only ever a suggestion, never automatic.
 */
export function LinkApplicationDialog({
  lead,
  applications,
  onLink,
  onClose,
}: {
  lead: JobLead;
  applications: ApplicationConfig[];
  onLink: (applicationId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');

  const matches = applications.filter((a) => sameUrl(a.url, lead.url));
  const matchIds = new Set(matches.map((a) => a.id));
  const q = query.trim().toLowerCase();
  const rest = applications
    .filter((a) => !matchIds.has(a.id))
    .filter((a) => !q || a.company.toLowerCase().includes(q) || a.role.toLowerCase().includes(q));

  return (
    <div
      className="fixed inset-0 bg-[rgba(20,28,46,0.65)] flex items-center justify-center z-[100] p-3 sm:p-6 cursor-default"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="bg-[#1a2236] rounded-lg w-full max-w-[520px] max-h-[80vh] p-6 flex flex-col gap-4 outline-none shadow-[0_20px_60px_rgba(20,28,46,0.40)]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
        tabIndex={-1}
      >
        <div className="font-mono text-[12px] font-semibold tracking-[0.04em] uppercase text-ink-invert">
          Link to application · <span className="text-accent normal-case">{lead.title}</span>
        </div>

        {matches.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] text-ink-3 uppercase tracking-[0.08em]">Same posting</span>
            {matches.map((app) => (
              <Row key={app.id} app={app} highlight onPick={() => onLink(app.id)} />
            ))}
          </div>
        )}

        <input
          autoFocus={matches.length === 0}
          className={nafInput}
          placeholder="Search applications by company or role…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="flex flex-col gap-2 overflow-y-auto">
          {rest.length === 0 ? (
            <p className="font-mono text-[11px] text-ink-3 m-0">
              {applications.length === 0 ? 'No applications yet.' : 'No application matches.'}
            </p>
          ) : (
            rest.map((app) => <Row key={app.id} app={app} onPick={() => onLink(app.id)} />)
          )}
        </div>

        <div className="flex justify-end">
          <button
            className="font-mono text-[11px] bg-transparent text-ink-2 border border-white/12 rounded px-3.5 py-[6px] cursor-pointer hover:text-ink-invert"
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
