// Job postings collected from alerts (e.g. a Cloudflare Email Worker), to be
// rated later against the user's priorities.
import { Hono } from 'hono';
import type { FitCriterion, JobLead, JobLeadInput, RatingBasis } from '#shared/types.ts';
import type { User } from './auth.ts';
import { findCompany } from './companies.ts';
import { db, transaction } from './db.ts';
import { invalid, jsonBody } from './http.ts';
import { LEAD_STATUSES, PATCH_FIELDS, validateLeadInput, validatePatch } from './jobLeadsValidation.ts';

const MAX_BATCH = 100;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

interface LeadRow {
  id: number;
  source: JobLead['source'];
  external_id: string;
  title: string;
  company: string | null;
  location: string | null;
  snippet: string | null;
  url: string;
  received_at: string;
  status: JobLead['status'];
  score: number | null;
  verdict: string | null;
  rated_at: string | null;
  application_id: string | null;
  company_id: number | null;
  /** JSON `StoredRating`: what the rating rests on and its breakdown. */
  rating: string | null;
}

/** The `rating` column; ratings stored before `basis` existed have only `criteria` and `exclusion`. */
interface StoredRating {
  basis?: RatingBasis;
  criteria?: FitCriterion[];
  exclusion?: string;
}

/** How /stellenradar starts the verdict of a rating it could only estimate. */
const UNREADABLE_VERDICT = 'Anzeige nicht lesbar';

/** The basis of a rating, also for leads rated before it was stored: a breakdown means the posting was read. */
function ratingBasis(r: LeadRow, rating: StoredRating | null): RatingBasis | undefined {
  if (rating?.basis) return rating.basis;
  if (rating?.criteria) return 'read';
  if (r.score !== null && r.verdict?.startsWith(UNREADABLE_VERDICT)) return 'estimated';
  return undefined;
}

function toLead(r: LeadRow): JobLead {
  const lead: JobLead = {
    id: r.id,
    source: r.source,
    externalId: r.external_id,
    title: r.title,
    url: r.url,
    receivedAt: r.received_at,
    status: r.status,
    score: r.score,
    verdict: r.verdict,
    ratedAt: r.rated_at,
    applicationId: r.application_id,
    companyId: r.company_id,
  };
  if (r.company !== null) lead.company = r.company;
  if (r.location !== null) lead.location = r.location;
  if (r.snippet !== null) lead.snippet = r.snippet;
  const rating = r.rating === null ? null : (JSON.parse(r.rating) as StoredRating);
  if (rating?.criteria) lead.criteria = rating.criteria;
  if (rating?.exclusion) lead.exclusion = rating.exclusion;
  const basis = ratingBasis(r, rating);
  if (basis) lead.basis = basis;
  return lead;
}

function findLead(userId: number, id: number): JobLead | null {
  const row = db.prepare('SELECT * FROM job_leads WHERE id = ? AND user_id = ?').get(id, userId) as LeadRow | undefined;
  return row ? toLead(row) : null;
}

export interface InsertCounts {
  created: number;
  /** Leads that were already known (updated or not). */
  duplicates: number;
  /** Known leads whose title, url, company, location or snippet changed. */
  updated: number;
}

/**
 * Stores leads for a user in one transaction. A known lead takes the new title and url, and the
 * new company, location and snippet where given, so a re-sent alert repairs what an older parser stored.
 * Status, score and rating stay as they are.
 */
export function insertLeads(userId: number, leads: JobLeadInput[]): InsertCounts {
  const exists = db.prepare('SELECT 1 FROM job_leads WHERE user_id = ? AND source = ? AND external_id = ?');
  const upsert = db.prepare(
    `INSERT INTO job_leads (user_id, source, external_id, title, company, location, snippet, url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, source, external_id) DO UPDATE SET
       title = excluded.title,
       company = COALESCE(excluded.company, company),
       location = COALESCE(excluded.location, location),
       snippet = COALESCE(excluded.snippet, snippet),
       url = excluded.url
     WHERE title IS NOT excluded.title
        OR url IS NOT excluded.url
        OR (excluded.company IS NOT NULL AND company IS NOT excluded.company)
        OR (excluded.location IS NOT NULL AND location IS NOT excluded.location)
        OR (excluded.snippet IS NOT NULL AND snippet IS NOT excluded.snippet)`,
  );
  return transaction(() => {
    const counts: InsertCounts = { created: 0, duplicates: 0, updated: 0 };
    for (const l of leads) {
      const known = exists.get(userId, l.source, l.externalId) !== undefined;
      const r = upsert.run(
        userId,
        l.source,
        l.externalId,
        l.title,
        l.company ?? null,
        l.location ?? null,
        l.snippet ?? null,
        l.url,
      );
      if (!known) counts.created += 1;
      else {
        counts.duplicates += 1;
        counts.updated += Number(r.changes);
      }
    }
    return counts;
  });
}

export const jobLeads = new Hono<{ Variables: { user: User } }>()
  .post('/', jsonBody(['leads']), async (c) => {
    const body = c.req.valid('json');
    const { leads } = body;
    if (!Array.isArray(leads)) return invalid(c, ['"leads" must be an array.']);
    if (leads.length < 1 || leads.length > MAX_BATCH)
      return invalid(c, [`"leads" must contain 1-${MAX_BATCH} entries.`]);

    const parsed: JobLeadInput[] = [];
    const errors: string[] = [];
    leads.forEach((entry, i) => {
      const result = validateLeadInput(entry);
      if (result.ok) parsed.push(result.value);
      else errors.push(...result.errors.map((e) => `leads[${i}].${e}`));
    });
    if (errors.length) return invalid(c, errors);

    return c.json(insertLeads(c.get('user').id, parsed), 201);
  })
  .get('/', (c) => {
    const { status, company, limit: rawLimit } = c.req.query();
    const errors: string[] = [];
    if (status !== undefined && !(LEAD_STATUSES as readonly string[]).includes(status)) {
      errors.push(`"status" must be one of: ${LEAD_STATUSES.join(', ')}.`);
    }
    // ?company=none: the leads /stellenradar has yet to assign to a company.
    if (company !== undefined && company !== 'none') errors.push('"company" can only be "none".');
    let limit = DEFAULT_LIMIT;
    if (rawLimit !== undefined) {
      limit = Number(rawLimit);
      if (!/^\d+$/.test(rawLimit) || limit < 1 || limit > MAX_LIMIT)
        errors.push(`"limit" must be an integer 1-${MAX_LIMIT}.`);
    }
    if (errors.length) return invalid(c, errors);

    const userId = c.get('user').id;
    const where = ['user_id = ?'];
    const params: (string | number)[] = [userId];
    if (status !== undefined) {
      where.push('status = ?');
      params.push(status);
    }
    if (company === 'none') where.push('company_id IS NULL');
    const rows = db
      .prepare(`SELECT * FROM job_leads WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ?`)
      .all(...params, limit) as unknown as LeadRow[];
    return c.json(rows.map(toLead));
  })
  .get('/:id', (c) => {
    const userId = c.get('user').id;
    const id = Number(c.req.param('id'));
    const lead = Number.isInteger(id) ? findLead(userId, id) : null;
    return lead ? c.json(lead) : c.json({ error: 'No such job lead.' }, 404);
  })
  .patch('/:id', jsonBody(PATCH_FIELDS), async (c) => {
    const body = c.req.valid('json');
    const result = validatePatch(body);
    if (!result.ok) return invalid(c, result.errors);

    const userId = c.get('user').id;
    const id = Number(c.req.param('id'));
    const current = Number.isInteger(id) ? findLead(userId, id) : null;
    if (!current) return c.json({ error: 'No such job lead.' }, 404);

    const { status, score, verdict, applicationId, criteria, exclusion, basis, companyId } = result.value;
    if (typeof companyId === 'number' && !findCompany(userId, companyId))
      return invalid(c, ['companyId: no such company']);
    const sets: string[] = [];
    const params: (string | number | null)[] = [];
    const set = (clause: string, value: string | number | null) => {
      sets.push(clause);
      params.push(value);
    };
    // A linked lead is always applied: from then on the application's status is what counts.
    const linked = applicationId === undefined ? current.applicationId !== null : applicationId !== null;
    const newStatus = linked ? 'applied' : status;
    if (newStatus !== undefined) set('status = ?', newStatus);
    if (score !== undefined) {
      set('score = ?', score);
      sets.push(score === null ? 'rated_at = NULL' : "rated_at = datetime('now')");
    }
    if (verdict !== undefined) set('verdict = ?', verdict);
    // A new score without its breakdown or basis leaves the old one stale, so it goes too.
    const newBasis = basis ?? (criteria ? 'read' : undefined);
    if (newBasis) {
      const rating: StoredRating = { basis: newBasis, ...(criteria && { criteria }), ...(exclusion && { exclusion }) };
      set('rating = ?', JSON.stringify(rating));
    } else if (score !== undefined || criteria === null) sets.push('rating = NULL');
    if (applicationId !== undefined) set('application_id = ?', applicationId);
    if (companyId !== undefined) set('company_id = ?', companyId);
    db.prepare(`UPDATE job_leads SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).run(...params, id, userId);
    const updated = findLead(userId, id);
    return updated ? c.json(updated) : c.json({ error: 'No such job lead.' }, 404);
  });
