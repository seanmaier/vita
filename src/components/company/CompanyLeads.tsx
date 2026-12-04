import type { CompanyLead } from '#shared/types.ts';

const STATUS_TEXT: Record<CompanyLead['status'], string> = {
  new: 'unrated',
  rated: 'to decide',
  dismissed: 'dismissed',
  applied: 'applied',
};

/** The job leads at a company, newest first, each linking to its posting. */
export function CompanyLeads({ leads }: { leads: CompanyLead[] }) {
  return (
    <ul className="list-none p-0 m-0 flex flex-col gap-1.5">
      {leads.map((l) => (
        <li key={l.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          {l.score !== null && <span className="font-mono text-[11px] text-ink-2 tabular-nums">{l.score}%</span>}
          <a
            className="text-[12.5px] text-ink-invert no-underline hover:underline break-words"
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {l.title}
          </a>
          <span className="font-mono text-[10.5px] text-ink-3">
            #{l.id} · {STATUS_TEXT[l.status]} · {l.receivedAt.slice(0, 10)}
          </span>
        </li>
      ))}
    </ul>
  );
}
