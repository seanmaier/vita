import { useEffect, useRef, useState } from 'react';

export interface MenuItem {
  label: string;
  onSelect: () => void;
}

/** A "⋯" button that opens a small menu of the actions a lead rarely needs. */
export function LeadMoreMenu({ title, items }: { title: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        className="font-mono text-[13px] leading-none bg-transparent border border-transparent text-ink-3 rounded px-2 py-1 cursor-pointer transition-colors duration-150 hover:text-ink-invert hover:border-rule"
        type="button"
        title="More actions"
        aria-label={`More actions: ${title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        ⋯
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-1 z-10 min-w-[160px] bg-surface border border-rule rounded py-1 shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.label}
              role="menuitem"
              className="block w-full text-left font-mono text-[11px] bg-transparent border-0 text-ink-2 px-3 py-1.5 cursor-pointer hover:text-ink-invert hover:bg-bg"
              type="button"
              aria-label={`${item.label}: ${title}`}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
