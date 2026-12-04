import { useEffect, useState } from 'react';

const RESET_MS = 1500;

/** A lead's id as a small chip; a click copies it so the lead can be named to an agent or the API. */
export function CopyLeadId({ id }: { id: number }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), RESET_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(id));
      setState('copied');
    } catch {
      setState('failed');
    }
  };

  const label = state === 'copied' ? 'copied' : state === 'failed' ? 'copy failed' : `#${id}`;
  return (
    <button
      type="button"
      className="font-mono text-[11px] text-ink-3 bg-transparent border border-rule rounded px-1.5 py-0 cursor-copy tabular-nums hover:text-ink-invert hover:border-ink-2 transition-colors duration-150"
      title="Copy lead id"
      aria-label={`Copy lead id ${id}`}
      onClick={copy}
    >
      <span aria-live="polite">{label}</span>
    </button>
  );
}
