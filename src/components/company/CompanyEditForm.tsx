import { useState, type FormEvent } from 'react';
import type { Company, CompanyInfo } from '#shared/types.ts';
import { nafInput, nafLabel, nafOptional, nafTextarea, primaryButton } from '../../styles/formStyles';
import { updateCompany } from '../../utils/api';

type Field = 'name' | keyof CompanyInfo;

const FIELDS: { field: Field; label: string; multiline?: boolean; placeholder?: string }[] = [
  { field: 'name', label: 'Name' },
  { field: 'website', label: 'Website', placeholder: 'https://' },
  { field: 'industry', label: 'Industry' },
  { field: 'size', label: 'Size', placeholder: 'e.g. ca. 200 employees' },
  { field: 'location', label: 'Location' },
  { field: 'about', label: 'What they do', multiline: true },
  { field: 'notes', label: 'Notes (Markdown)', multiline: true },
];

const valuesOf = (company: Company): Record<Field, string> =>
  Object.fromEntries(FIELDS.map(({ field }) => [field, company[field] ?? ''])) as Record<Field, string>;

/** Edits a company's name and info; sends only what changed, blank fields are cleared. */
export function CompanyEditForm({
  company,
  onSaved,
  onCancel,
}: {
  company: Company;
  onSaved: (company: Company) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(() => valuesOf(company));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const before = valuesOf(company);
    const patch: Partial<Record<Field, string | null>> = {};
    for (const { field } of FIELDS) {
      const value = values[field].trim();
      if (value !== before[field]) patch[field] = value || null;
    }
    if (!Object.keys(patch).length) return onCancel();
    if (patch.name === null) return setError('The name cannot be empty.');
    setSaving(true);
    setError(null);
    try {
      onSaved(await updateCompany(company.id, patch as Parameters<typeof updateCompany>[1]));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saving the company failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
      {FIELDS.map(({ field, label, multiline, placeholder }) => {
        const id = `company-${field}`;
        const props = {
          id,
          value: values[field],
          placeholder,
          onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [field]: e.target.value })),
        };
        return (
          <div key={field} className="flex flex-col gap-1.5">
            <label className={nafLabel} htmlFor={id}>
              {label} {field !== 'name' && <span className={nafOptional}>optional</span>}
            </label>
            {multiline ? (
              <textarea className={nafTextarea} rows={field === 'notes' ? 8 : 3} {...props} />
            ) : (
              <input className={nafInput} {...props} required={field === 'name'} />
            )}
          </div>
        );
      })}
      {error && <p className="text-[12px] text-status-rejected m-0">{error}</p>}
      <div className="flex gap-2">
        <button className={primaryButton} type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          className="font-mono text-[12px] bg-transparent border border-rule text-ink-2 rounded px-4 py-2 cursor-pointer hover:text-ink-invert"
          type="button"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
