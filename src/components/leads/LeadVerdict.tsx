import { useLayoutEffect, useRef, useState } from 'react';

/** A lead's verdict, clamped to two lines; a toggle shows the rest when it is longer. */
export function LeadVerdict({ verdict }: { verdict: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [verdict, expanded]);

  return (
    <div className="flex flex-col items-start gap-0.5">
      <p
        ref={ref}
        className={`text-[12.5px] leading-[1.5] text-ink-2 m-0 whitespace-pre-line ${expanded ? '' : 'line-clamp-2'}`}
      >
        {verdict}
      </p>
      {(overflows || expanded) && (
        <button
          type="button"
          className="font-mono text-[11px] text-ink-3 bg-transparent border-0 p-0 cursor-pointer hover:text-ink-invert"
          aria-expanded={expanded}
          onClick={() => setExpanded((e) => !e)}
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}
