import { Link } from 'react-router-dom';
import type { CompanySummary } from '#shared/types.ts';

const plural = (n: number) => (n === 1 ? '1 application' : `${n} applications`);

/** A lead's company, linking to its page, and whether there already is an application there. */
export function CompanyLink({ company }: { company: CompanySummary }) {
  return (
    <>
      <Link
        className="text-ink-2 no-underline hover:underline hover:text-ink-invert"
        to={`/companies/${company.id}`}
        title="Company info, notes and applications there"
      >
        {company.name}
      </Link>
      {company.applicationCount > 0 && (
        <Link
          className="ml-1.5 text-status-sent border border-status-sent rounded px-1 py-px no-underline hover:underline"
          to={`/companies/${company.id}`}
          title="You already have an application at this company"
        >
          {plural(company.applicationCount)} here
        </Link>
      )}
      {' · '}
    </>
  );
}
