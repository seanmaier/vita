// How company names are compared: "SAP SE", "SAP" and "S.A.P." are one company,
// "Nordlicht Software GmbH" and "nordlicht software" too. Legal forms, accents,
// punctuation and case don't tell companies apart.

/** Legal forms and their parts, after dots are dropped ("e.V." → "ev"). */
const LEGAL_FORMS = new Set([
  'gmbh',
  'mbh',
  'ag',
  'se',
  'kg',
  'kgaa',
  'co',
  'ohg',
  'gbr',
  'ug',
  'haftungsbeschrankt',
  'ev',
  'eg',
  'ab',
  'ltd',
  'limited',
  'inc',
  'llc',
  'plc',
  'corp',
  'bv',
  'nv',
  'sa',
  'sas',
  'srl',
  'spa',
  'as',
  'oy',
  'aps',
]);

/** The key two names of the same company share. Never empty for a non-blank name. */
export function normalizeCompanyName(name: string): string {
  const plain = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/\./g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const words = plain.split(' ').filter(Boolean);
  const core = words.filter((w) => !LEGAL_FORMS.has(w));
  return (core.length ? core : words).join(' ');
}
