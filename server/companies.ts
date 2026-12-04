// The companies leads and applications are at. /stellenradar assigns each lead
// to one (creating it if needed); an application belongs to the company of a
// lead linked to it, else to the company whose name or lead names match its
// own (shared/utils/companyName.ts), so it needs no assignment of its own.
import { Hono } from 'hono';
import { currentStatus } from '#shared/domain/statusMachine.ts';
import type {
  Company,
  CompanyApplication,
  CompanyDetail,
  CompanyLead,
  CompanyOverview,
  CompanySummary,
  JobLead,
} from '#shared/types.ts';
import { normalizeCompanyName } from '#shared/utils/companyName.ts';
import { todayIso } from '#shared/utils/date.ts';
import { db } from './db.ts';
import { applicationList, savedEdits } from './data/applications.ts';
import { invalid, jsonBody, type V1Env } from './http.ts';
import { historyFor } from './statusHistory.ts';
import {
  COMPANY_FIELDS,
  INFO_FIELDS,
  type CompanyPatch,
  validateCompanyPatch,
  validateNewCompany,
} from './companiesValidation.ts';

interface CompanyRow {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  size: string | null;
  location: string | null;
  about: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

function toCompany(r: CompanyRow): Company {
  const company: Company = { id: r.id, name: r.name, createdAt: r.created_at, updatedAt: r.updated_at };
  for (const field of INFO_FIELDS) {
    const value = r[field];
    if (value !== null) company[field] = value;
  }
  return company;
}

export function findCompany(userId: number, id: number): Company | null {
  const row = db.prepare('SELECT * FROM companies WHERE id = ? AND user_id = ?').get(id, userId) as
    CompanyRow | undefined;
  return row ? toCompany(row) : null;
}

function companyIdByName(userId: number, normalized: string): number | null {
  const row = db
    .prepare('SELECT id FROM companies WHERE user_id = ? AND normalized_name = ?')
    .get(userId, normalized) as { id: number } | undefined;
  return row?.id ?? null;
}

/** An application in the list as the app shows it: its company and role with the saved edits over them. */
interface AppEntry {
  id: string;
  company: string;
  role: string;
  base: ReturnType<typeof applicationList>[number];
}

function activeApplications(userId: number): AppEntry[] {
  return applicationList(userId)
    .filter((a) => !a.deletedAt)
    .map((base) => {
      const edits = savedEdits(userId, base.id);
      return { id: base.id, company: edits?.company ?? base.company, role: edits?.role ?? base.role, base };
    });
}

/**
 * Which company each application is at: the company of a lead linked to it,
 * else the one whose name matches, else the one a lead with that company
 * text was assigned to. Applications at no known company are left out.
 */
function applicationCompanies(userId: number, apps: AppEntry[]): Map<string, number> {
  const byName = new Map<string, number>();
  const assignedLeads = db
    .prepare(
      'SELECT company, company_id FROM job_leads WHERE user_id = ? AND company_id IS NOT NULL AND company IS NOT NULL',
    )
    .all(userId) as { company: string; company_id: number }[];
  for (const l of assignedLeads) byName.set(normalizeCompanyName(l.company), l.company_id);
  // A company's own name wins over what a lead called it.
  const companies = db.prepare('SELECT id, normalized_name FROM companies WHERE user_id = ?').all(userId) as {
    id: number;
    normalized_name: string;
  }[];
  for (const c of companies) byName.set(c.normalized_name, c.id);

  const linked = new Map(
    (
      db
        .prepare(
          'SELECT application_id, company_id FROM job_leads WHERE user_id = ? AND application_id IS NOT NULL AND company_id IS NOT NULL',
        )
        .all(userId) as { application_id: string; company_id: number }[]
    ).map((r) => [r.application_id, r.company_id]),
  );

  const result = new Map<string, number>();
  for (const app of apps) {
    const companyId = linked.get(app.id) ?? byName.get(normalizeCompanyName(app.company));
    if (companyId !== undefined) result.set(app.id, companyId);
  }
  return result;
}

function toCompanyApplication(userId: number, app: AppEntry): CompanyApplication {
  const history = historyFor(userId, app.id, app.base) ?? [];
  const sent = history.find((t) => t.to === 'sent');
  return {
    id: app.id,
    role: app.role,
    status: history.length ? currentStatus(history, todayIso()) : (app.base.status ?? 'drafting'),
    ...(sent?.date && { appliedDate: sent.date }),
  };
}

interface CompanyLeadRow {
  id: number;
  company_id: number;
  title: string;
  url: string;
  status: JobLead['status'];
  score: number | null;
  received_at: string;
  application_id: string | null;
}

const toCompanyLead = (l: CompanyLeadRow): CompanyLead => ({
  id: l.id,
  title: l.title,
  url: l.url,
  status: l.status,
  score: l.score,
  receivedAt: l.received_at,
  applicationId: l.application_id,
});

/** The applications and leads at each company (all of them, or only `companyId`'s), newest leads first. */
function references(userId: number, companyId?: number): Map<number, Pick<CompanyDetail, 'applications' | 'leads'>> {
  const result = new Map<number, Pick<CompanyDetail, 'applications' | 'leads'>>();
  const at = (id: number) => {
    if (!result.has(id)) result.set(id, { applications: [], leads: [] });
    return result.get(id)!;
  };
  const apps = activeApplications(userId);
  for (const [appId, id] of applicationCompanies(userId, apps)) {
    if (companyId !== undefined && id !== companyId) continue;
    at(id).applications.push(
      toCompanyApplication(
        userId,
        apps.find((a) => a.id === appId)!,
      ),
    );
  }
  const leads = db
    .prepare(
      `SELECT id, company_id, title, url, status, score, received_at, application_id FROM job_leads
       WHERE user_id = ? AND company_id IS NOT NULL ${companyId === undefined ? '' : 'AND company_id = ?'}
       ORDER BY id DESC`,
    )
    .all(...(companyId === undefined ? [userId] : [userId, companyId])) as unknown as CompanyLeadRow[];
  for (const l of leads) at(l.company_id).leads.push(toCompanyLead(l));
  return result;
}

export function companyDetail(userId: number, company: Company): CompanyDetail {
  return { ...company, applications: [], leads: [], ...references(userId, company.id).get(company.id) };
}

/** Every company with its applications and leads, for the company list. */
export function listCompanyOverviews(userId: number): CompanyOverview[] {
  const refs = references(userId);
  return listCompanies(userId).map((c) => ({ ...c, applications: [], leads: [], ...refs.get(c.id) }));
}

export function listCompanies(userId: number): CompanySummary[] {
  const rows = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM job_leads l WHERE l.company_id = c.id) AS lead_count
       FROM companies c WHERE c.user_id = ? ORDER BY c.name COLLATE NOCASE`,
    )
    .all(userId) as unknown as (CompanyRow & { lead_count: number })[];
  const applicationCounts = new Map<number, number>();
  for (const companyId of applicationCompanies(userId, activeApplications(userId)).values()) {
    applicationCounts.set(companyId, (applicationCounts.get(companyId) ?? 0) + 1);
  }
  return rows.map((r) => ({
    ...toCompany(r),
    applicationCount: applicationCounts.get(r.id) ?? 0,
    leadCount: r.lead_count,
  }));
}

/** The company the application is at, or null. */
export function companyOfApplication(userId: number, appId: string): Company | null {
  const apps = activeApplications(userId);
  const companyId = applicationCompanies(userId, apps).get(appId);
  return companyId === undefined ? null : findCompany(userId, companyId);
}

type WriteResult = { ok: true; company: Company } | { ok: false; conflict: number };

export function createCompany(userId: number, input: CompanyPatch & { name: string }): WriteResult {
  const normalized = normalizeCompanyName(input.name);
  const existing = companyIdByName(userId, normalized);
  if (existing !== null) return { ok: false, conflict: existing };
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO companies (user_id, name, normalized_name, website, industry, size, location, about, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(userId, input.name, normalized, ...INFO_FIELDS.map((f) => input[f] ?? null));
  return { ok: true, company: findCompany(userId, Number(lastInsertRowid))! };
}

export function updateCompany(userId: number, id: number, patch: CompanyPatch): WriteResult {
  const sets: string[] = [];
  const params: (string | null)[] = [];
  if (patch.name !== undefined) {
    const normalized = normalizeCompanyName(patch.name);
    const existing = companyIdByName(userId, normalized);
    if (existing !== null && existing !== id) return { ok: false, conflict: existing };
    sets.push('name = ?', 'normalized_name = ?');
    params.push(patch.name, normalized);
  }
  for (const field of INFO_FIELDS) {
    if (patch[field] === undefined) continue;
    sets.push(`${field} = ?`);
    params.push(patch[field]);
  }
  db.prepare(`UPDATE companies SET ${sets.join(', ')}, updated_at = datetime('now') WHERE id = ? AND user_id = ?`).run(
    ...params,
    id,
    userId,
  );
  return { ok: true, company: findCompany(userId, id)! };
}

const NOT_FOUND = { error: 'No such company.' };

const conflict = (companyId: number) => ({
  error: 'A company with this name already exists.',
  companyId,
});

const idParam = (raw: string) => (/^\d+$/.test(raw) ? Number(raw) : null);

export const companies = new Hono<V1Env>()
  // ?details=true: with the applications and leads at each company (not for the radar, which may not see applications).
  .get('/', (c) => {
    if (c.req.query('details') !== 'true') return c.json(listCompanies(c.get('user').id));
    if (c.get('tokenScope') === 'job-leads:radar') return c.json({ error: 'Not allowed for this token.' }, 403);
    return c.json(listCompanyOverviews(c.get('user').id));
  })
  .post('/', jsonBody(COMPANY_FIELDS), async (c) => {
    const result = validateNewCompany(c.req.valid('json'));
    if (!result.ok) return invalid(c, result.errors);
    const created = createCompany(c.get('user').id, result.value);
    return created.ok ? c.json(created.company, 201) : c.json(conflict(created.conflict), 409);
  })
  .get('/by-application/:appId', (c) => {
    const company = companyOfApplication(c.get('user').id, c.req.param('appId'));
    return company ? c.json(companyDetail(c.get('user').id, company)) : c.json(NOT_FOUND, 404);
  })
  .get('/:id', (c) => {
    const userId = c.get('user').id;
    const id = idParam(c.req.param('id'));
    const company = id === null ? null : findCompany(userId, id);
    return company ? c.json(companyDetail(userId, company)) : c.json(NOT_FOUND, 404);
  })
  .patch('/:id', jsonBody(COMPANY_FIELDS), async (c) => {
    const result = validateCompanyPatch(c.req.valid('json'));
    if (!result.ok) return invalid(c, result.errors);
    const userId = c.get('user').id;
    const id = idParam(c.req.param('id'));
    if (id === null || !findCompany(userId, id)) return c.json(NOT_FOUND, 404);
    const updated = updateCompany(userId, id, result.value);
    return updated.ok ? c.json(updated.company) : c.json(conflict(updated.conflict), 409);
  });
