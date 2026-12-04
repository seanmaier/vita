import { Link } from 'react-router-dom';
import type { CompanyOverview } from '#shared/types.ts';
import { CompanyApplications } from './CompanyApplications';
import { CompanyLeads } from './CompanyLeads';

const subLabel = 'font-mono text-[9.5px] tracking-[0.14em] uppercase text-ink-3 m-0';

/** One company in the list: what it is, and every application and lead that refers to it. */
export function CompanyOverviewCard({ company }: { company: CompanyOverview }) {
  const facts = [company.industry, company.size, company.location].filter(Boolean).join(' · ');
  return (
    <li className="bg-surface border border-rule rounded-[5px] px-4 py-3 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-[14px] font-semibold m-0 break-words">
          <Link className="text-ink-invert no-underline hover:underline" to={`/companies/${company.id}`}>
            {company.name}
          </Link>
        </h2>
        {company.applicationCount > 0 && (
          <span className="font-mono text-[10.5px] text-status-sent border border-status-sent rounded px-1 py-px">
            {company.applicationCount === 1 ? '1 application' : `${company.applicationCount} applications`}
          </span>
        )}
        {company.notes && (
          <span className="font-mono text-[10.5px] text-ink-3" title="Has notes; open the company to read them">
            ✎ notes
          </span>
        )}
        {company.website && (
          <a
            className="font-mono text-[11px] text-accent no-underline hover:underline ml-auto"
            href={company.website}
            target="_blank"
            rel="noopener noreferrer"
          >
            website ↗
          </a>
        )}
      </div>
      {facts && <p className="font-mono text-[11px] text-ink-2 m-0 break-words">{facts}</p>}
      {company.applications.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className={subLabel}>Applications</h3>
          <CompanyApplications applications={company.applications} />
        </div>
      )}
      {company.leads.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className={subLabel}>Job leads</h3>
          <CompanyLeads leads={company.leads} />
        </div>
      )}
      {!company.applications.length && !company.leads.length && (
        <p className="font-mono text-[11px] text-ink-3 m-0">Nothing refers to this company yet.</p>
      )}
    </li>
  );
}
