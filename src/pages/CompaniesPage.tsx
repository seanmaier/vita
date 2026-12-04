import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CompanyOverview } from '#shared/types.ts';
import { normalizeCompanyName } from '#shared/utils/companyName.ts';
import { CompanyOverviewCard } from '../components/company/CompanyOverviewCard';
import { LeadListSkeleton } from '../components/Skeleton';
import { nafCheckboxInput, nafCheckboxLabel, nafInput } from '../styles/formStyles';
import { fetchCompanyOverviews } from '../utils/api';

/** Whether a company matches the search: by name (as companies are compared), industry or location. */
function matches(company: CompanyOverview, query: string): boolean {
  if (!query) return true;
  const q = normalizeCompanyName(query);
  return [company.name, company.industry, company.location]
    .filter((v): v is string => Boolean(v))
    .some((v) => normalizeCompanyName(v).includes(q));
}

/** Every company with the applications and leads at it, searchable. */
export function CompaniesPage() {
  const [companies, setCompanies] = useState<CompanyOverview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [onlyApplied, setOnlyApplied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchCompanyOverviews()
      .then((list) => !cancelled && setCompanies(list))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = useMemo(
    () => (companies ?? []).filter((c) => matches(c, query) && (!onlyApplied || c.applicationCount > 0)),
    [companies, query, onlyApplied],
  );

  return (
    <div className="min-h-screen bg-bg pt-6 px-4 pb-32 max-w-[900px] mx-auto sm:pt-12 sm:px-8">
      <header className="mb-6 sm:mb-8 font-mono text-[15px] flex flex-wrap items-center gap-x-5 gap-y-1">
        <Link className="text-[11px] text-ink-3 no-underline hover:text-ink-invert" to="/">
          ← Applications
        </Link>
        <Link className="text-[11px] text-ink-3 no-underline hover:text-ink-invert" to="/leads">
          Leads
        </Link>
        <span>
          <span className="text-ink-3">~/</span>
          <span className="text-accent">companies</span>
          <span className="text-ink-3 animate-pulse"> _</span>
        </span>
      </header>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-5">
        <input
          className={`${nafInput} sm:max-w-[320px]`}
          type="search"
          placeholder="Search name, industry or location"
          aria-label="Search companies"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className={nafCheckboxLabel}>
          <input
            className={nafCheckboxInput}
            type="checkbox"
            checked={onlyApplied}
            onChange={(e) => setOnlyApplied(e.target.checked)}
          />
          only with applications
        </label>
        {companies && (
          <span className="font-mono text-[11px] text-ink-3">
            {shown.length} of {companies.length}
          </span>
        )}
      </div>

      {error ? (
        <p className="text-[12px] text-status-rejected">{error}</p>
      ) : companies === null ? (
        <LeadListSkeleton />
      ) : shown.length === 0 ? (
        <p className="font-mono text-[12px] text-ink-3">
          {companies.length ? 'no company matches.' : 'no companies yet. /stellenradar adds them with the leads.'}
        </p>
      ) : (
        <ul className="list-none p-0 m-0 flex flex-col gap-2">
          {shown.map((c) => (
            <CompanyOverviewCard key={c.id} company={c} />
          ))}
        </ul>
      )}
    </div>
  );
}
