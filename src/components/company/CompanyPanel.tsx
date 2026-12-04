import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CompanyDetail } from '#shared/types.ts';
import { fetchApplicationCompany } from '../../utils/api';
import { CompanyApplications } from './CompanyApplications';
import { CompanyFacts } from './CompanyFacts';

const label = 'font-mono text-[9.5px] tracking-[0.14em] uppercase text-accent';

/**
 * The company an application is at, for the application page: what is known
 * about it and the other applications there. Shows nothing while loading or
 * when the application isn't at a known company yet.
 */
export function CompanyPanel({ applicationId }: { applicationId: string }) {
  const [company, setCompany] = useState<CompanyDetail | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchApplicationCompany(applicationId)
      .then((c) => !cancelled && setCompany(c))
      .catch(() => !cancelled && setCompany(null));
    return () => {
      cancelled = true;
    };
  }, [applicationId]);

  if (!company) return null;
  const others = company.applications.filter((a) => a.id !== applicationId);
  return (
    <aside
      aria-label="Company"
      className="w-[794px] max-w-full min-[1200px]:w-[300px] min-[1200px]:order-first min-[1200px]:sticky min-[1200px]:top-[76px] min-[1200px]:max-h-[calc(100vh-100px)] overflow-y-auto shrink-0 bg-surface border border-rule rounded-md p-4 flex flex-col gap-3 print:hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <span className={label}>Company</span>
        <Link
          className="font-mono text-[11px] text-accent no-underline hover:underline"
          to={`/companies/${company.id}`}
        >
          {company.name} ↗
        </Link>
      </div>
      <CompanyFacts company={company} />
      {others.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="font-mono text-[11px] text-status-sent">Other applications here ({others.length})</span>
          <CompanyApplications applications={others} />
        </div>
      ) : (
        <p className="font-mono text-[11px] text-ink-3 m-0">No other application at this company.</p>
      )}
    </aside>
  );
}
