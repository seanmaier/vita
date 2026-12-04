import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { CompanyDetail } from '#shared/types.ts';
import { CompanyApplications } from '../components/company/CompanyApplications';
import { CompanyEditForm } from '../components/company/CompanyEditForm';
import { CompanyFacts } from '../components/company/CompanyFacts';
import { CompanyLeads } from '../components/company/CompanyLeads';
import { fetchCompany } from '../utils/api';

const sectionLabel = 'font-mono text-[9.5px] tracking-[0.14em] uppercase text-accent m-0 mb-2';

type State = { kind: 'loading' } | { kind: 'missing' } | { kind: 'error'; message: string } | { kind: 'ready' };

/** One company: what is known about it, the user's notes, and the applications and leads there. */
export function CompanyPage() {
  const { id } = useParams<{ id: string }>();
  const [company, setCompany] = useState<CompanyDetail | null>(null);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    const companyId = Number(id);
    if (!Number.isInteger(companyId)) {
      setState({ kind: 'missing' });
      return;
    }
    fetchCompany(companyId)
      .then((c) => {
        if (cancelled) return;
        setCompany(c);
        setState({ kind: c ? 'ready' : 'missing' });
      })
      .catch((e) => !cancelled && setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="min-h-screen bg-bg pt-6 px-4 pb-32 max-w-[900px] mx-auto sm:pt-12 sm:px-8">
      <header className="mb-6 sm:mb-8 font-mono text-[15px] flex flex-wrap items-center gap-x-5 gap-y-1">
        <Link className="text-[11px] text-ink-3 no-underline hover:text-ink-invert" to="/companies">
          ← Companies
        </Link>
        <Link className="text-[11px] text-ink-3 no-underline hover:text-ink-invert" to="/leads">
          Leads
        </Link>
        <Link className="text-[11px] text-ink-3 no-underline hover:text-ink-invert" to="/">
          Applications
        </Link>
        <span>
          <span className="text-ink-3">~/companies/</span>
          <span className="text-accent">{company?.name ?? id}</span>
        </span>
      </header>

      {state.kind === 'loading' && <p className="font-mono text-[12px] text-ink-3">loading…</p>}
      {state.kind === 'missing' && <p className="font-mono text-[12px] text-ink-3">No such company.</p>}
      {state.kind === 'error' && <p className="text-[12px] text-status-rejected">{state.message}</p>}

      {state.kind === 'ready' && company && (
        <div className="flex flex-col gap-6">
          <section aria-label="About the company" className="bg-surface border border-rule rounded-md p-4">
            {editing ? (
              <CompanyEditForm
                company={company}
                onSaved={(saved) => {
                  // The edit returns the company alone; its applications and leads stay as they were.
                  setCompany({ ...saved, applications: company.applications, leads: company.leads });
                  setEditing(false);
                }}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <h1 className="text-[18px] font-semibold text-ink-invert m-0 break-words">{company.name}</h1>
                  <button
                    className="font-mono text-[11px] bg-transparent text-ink-2 border border-rule rounded px-2.5 py-1 cursor-pointer hover:text-ink-invert hover:border-ink-2 shrink-0"
                    type="button"
                    onClick={() => setEditing(true)}
                  >
                    Edit
                  </button>
                </div>
                <CompanyFacts company={company} />
              </>
            )}
          </section>

          <section aria-label="Applications">
            <h2 className={sectionLabel}>Applications ({company.applications.length})</h2>
            {company.applications.length ? (
              <CompanyApplications applications={company.applications} />
            ) : (
              <p className="font-mono text-[12px] text-ink-3 m-0">No application at this company yet.</p>
            )}
          </section>

          <section aria-label="Job leads">
            <h2 className={sectionLabel}>Job leads ({company.leads.length})</h2>
            {company.leads.length ? (
              <CompanyLeads leads={company.leads} />
            ) : (
              <p className="font-mono text-[12px] text-ink-3 m-0">No job lead from this company.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
