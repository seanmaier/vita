// Pure validation for companies, shared by the POST and PATCH routes.
import { z } from 'zod';
import type { CompanyInfo } from '#shared/types.ts';
import { check } from '#shared/validation/issues.ts';
import type { Body, Validated } from './http.ts';

export const COMPANY_FIELDS = ['name', 'website', 'industry', 'size', 'location', 'about', 'notes'] as const;

export const MAX_ABOUT = 2000;
export const MAX_NOTES = 20000;

/** The fields besides the name, and how long each may be. */
const INFO_LIMITS = {
  website: 500,
  industry: 200,
  size: 100,
  location: 200,
  about: MAX_ABOUT,
  notes: MAX_NOTES,
} as const satisfies Record<keyof CompanyInfo, number>;

export type InfoField = keyof typeof INFO_LIMITS;
export const INFO_FIELDS = Object.keys(INFO_LIMITS) as InfoField[];

const name = z
  .string({ error: 'must be a string' })
  .trim()
  .refine((s) => s.length >= 1 && s.length <= 200, { error: 'must be 1-200 characters' });

/** Blank and null both clear a field. */
const text = (max: number) =>
  z
    .string({ error: `must be a string of at most ${max} characters or null` })
    .trim()
    .max(max, { error: `must be a string of at most ${max} characters or null` })
    .nullable()
    .transform((s) => s || null);

const website = text(INFO_LIMITS.website).refine((s) => s === null || (/^https?:\/\//.test(s) && URL.canParse(s)), {
  error: 'must be an http(s) URL or null',
});

const patchSchema = z.strictObject(
  {
    name: name.optional(),
    website: website.optional(),
    industry: text(INFO_LIMITS.industry).optional(),
    size: text(INFO_LIMITS.size).optional(),
    location: text(INFO_LIMITS.location).optional(),
    about: text(INFO_LIMITS.about).optional(),
    notes: text(INFO_LIMITS.notes).optional(),
  },
  {
    error: (issue) =>
      issue.code === 'unrecognized_keys' ? `unknown field(s): ${issue.keys.join(', ')}` : 'must be an object',
  },
);

/** A change to a company: the fields sent, null where a field is cleared. */
export type CompanyPatch = { name?: string } & { [K in InfoField]?: string | null };

export function validateCompanyPatch(body: Body): Validated<CompanyPatch> {
  if (!Object.keys(body).length)
    return { ok: false, errors: [`Provide at least one of: ${COMPANY_FIELDS.join(', ')}.`] };
  return check(patchSchema, body, 'colon') as Validated<CompanyPatch>;
}

export function validateNewCompany(body: Body): Validated<CompanyPatch & { name: string }> {
  if (!('name' in body)) return { ok: false, errors: ['name: is required'] };
  return validateCompanyPatch(body) as Validated<CompanyPatch & { name: string }>;
}
