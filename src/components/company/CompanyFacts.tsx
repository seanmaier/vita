import type { Company } from '#shared/types.ts';
import { MarkdownView } from '../MarkdownView';

const label = 'font-mono text-[9.5px] tracking-[0.14em] uppercase text-accent';

/** What is known about a company: industry, size, location, website, what it does and the user's notes. */
export function CompanyFacts({ company }: { company: Company }) {
  const facts = [company.industry, company.size, company.location].filter(Boolean).join(' · ');
  const empty = !facts && !company.website && !company.about && !company.notes;
  return (
    <div className="flex flex-col gap-2 text-[12.5px] text-ink-2 min-w-0">
      {facts && <p className="font-mono text-[11px] text-ink-2 m-0 break-words">{facts}</p>}
      {company.website && (
        <a
          className="font-mono text-[11.5px] text-accent underline underline-offset-2 truncate hover:opacity-80"
          href={company.website}
          target="_blank"
          rel="noopener noreferrer"
          title={company.website}
        >
          {company.website.replace(/^https?:\/\//, '').replace(/\/$/, '')} ↗
        </a>
      )}
      {company.about && <p className="m-0 leading-[1.55]">{company.about}</p>}
      {company.notes && (
        <div className="flex flex-col gap-1">
          <span className={label}>Notes</span>
          <MarkdownView source={company.notes} />
        </div>
      )}
      {empty && <p className="font-mono text-[11px] text-ink-3 m-0">Nothing noted about this company yet.</p>}
    </div>
  );
}
