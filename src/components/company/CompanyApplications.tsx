import { Link } from 'react-router-dom';
import type { CompanyApplication } from '#shared/types.ts';
import { STATUS_COLORS, STATUS_LABELS } from '../../utils/status';

/** The applications at a company, each linking to its page, with status and when it was sent. */
export function CompanyApplications({ applications }: { applications: CompanyApplication[] }) {
  return (
    <ul className="list-none p-0 m-0 flex flex-col gap-1.5">
      {applications.map((a) => (
        <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          <Link
            className="text-[12.5px] text-ink-invert no-underline hover:underline break-words"
            to={`/application/${encodeURIComponent(a.id)}`}
          >
            {a.role}
          </Link>
          <span className="font-mono text-[10.5px]" style={{ color: STATUS_COLORS[a.status] }}>
            {STATUS_LABELS[a.status]}
          </span>
          {a.appliedDate && <span className="font-mono text-[10.5px] text-ink-3">sent {a.appliedDate}</span>}
        </li>
      ))}
    </ul>
  );
}
