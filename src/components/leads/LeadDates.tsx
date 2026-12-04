/** Parses a server timestamp: SQLite's "YYYY-MM-DD HH:MM:SS" in UTC, or an ISO string. */
function parseTimestamp(value: string): Date | null {
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(value) ? `${value.replace(' ', 'T')}Z` : value;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Stamp({ label, value }: { label: string; value: string | null }) {
  const date = value ? parseTimestamp(value) : null;
  if (!date) return null;
  return (
    <span>
      {label}{' '}
      <time dateTime={date.toISOString()} title={dateTimeFormat.format(date)}>
        {dateFormat.format(date)}
      </time>
    </span>
  );
}

/** When a lead came in and when it was last rated, so its age and a stale rating show. */
export function LeadDates({ receivedAt, ratedAt }: { receivedAt: string; ratedAt: string | null }) {
  return (
    <p className="font-mono text-[11px] text-ink-3 m-0 mt-0.5 flex flex-wrap gap-x-2">
      <Stamp label="received" value={receivedAt} />
      <Stamp label="rated" value={ratedAt} />
    </p>
  );
}
