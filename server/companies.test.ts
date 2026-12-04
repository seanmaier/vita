import { expect, test } from 'vitest';
import type { ApplicationConfig, CompanyDetail, CompanyOverview, CompanySummary, JobLead } from '#shared/types.ts';
import { saveApplicationList, setSavedEdits } from './data/applications.ts';
import { saveSteps } from './data/statusTransitions.ts';
import { createTestUser, testApp } from './test/testApp.ts';

type App = ReturnType<typeof testApp>;
const json = { 'content-type': 'application/json' };
const send = (app: App, method: string, path: string, body: unknown) =>
  app.request(`/api/v1${path}`, { method, headers: json, body: JSON.stringify(body) });

async function createCompany(app: App, body: Record<string, unknown>): Promise<number> {
  const res = await send(app, 'POST', '/companies', body);
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: number }).id;
}

async function addLead(app: App, n: number, company?: string): Promise<number> {
  const lead = { source: 'linkedin', externalId: `ext-${n}`, title: `Job ${n}`, url: `https://example.com/${n}` };
  await send(app, 'POST', '/job-leads', { leads: [{ ...lead, ...(company && { company }) }] });
  const list = (await (await app.request('/api/v1/job-leads')).json()) as JobLead[];
  return list.find((l) => l.externalId === `ext-${n}`)!.id;
}

const app = (id: string, company: string, extra: Partial<ApplicationConfig> = {}): ApplicationConfig => ({
  id,
  company,
  role: `Role at ${company}`,
  status: 'drafting',
  ...extra,
});

test('a company is created once: the same name with another legal form or case is a conflict', async () => {
  const api = testApp(createTestUser());
  const id = await createCompany(api, { name: 'Nordlicht Software GmbH', industry: 'Energie' });
  const again = await send(api, 'POST', '/companies', { name: 'nordlicht software' });
  expect(again.status).toBe(409);
  expect(await again.json()).toMatchObject({ companyId: id });
});

test('creating checks the fields and needs a name', async () => {
  const api = testApp(createTestUser());
  expect((await send(api, 'POST', '/companies', { industry: 'x' })).status).toBe(400);
  expect((await send(api, 'POST', '/companies', { name: 'A', website: 'ftp://x' })).status).toBe(400);
  expect((await send(api, 'POST', '/companies', { name: 'A', color: 'red' })).status).toBe(400);
});

test('a patch changes the info, clears blank fields and refuses a name another company has', async () => {
  const api = testApp(createTestUser());
  const id = await createCompany(api, { name: 'Elbtech', notes: 'alt', industry: 'IT' });
  await createCompany(api, { name: 'Alster AG' });
  const res = await send(api, 'PATCH', `/companies/${id}`, { notes: 'neu', industry: '', website: 'https://e.x' });
  expect(res.status).toBe(200);
  const company = await res.json();
  expect(company).toMatchObject({ name: 'Elbtech', notes: 'neu', website: 'https://e.x' });
  expect(company).not.toHaveProperty('industry');
  expect((await send(api, 'PATCH', `/companies/${id}`, { name: 'Alster' })).status).toBe(409);
  expect((await send(api, 'PATCH', '/companies/999999', { notes: 'x' })).status).toBe(404);
});

test('a lead is assigned to a company of its own user only, and can be listed while unassigned', async () => {
  const user = createTestUser();
  const api = testApp(user);
  const other = await createCompany(testApp(createTestUser()), { name: 'Fremd' });
  const id = await createCompany(api, { name: 'Elbtech' });
  const leadId = await addLead(api, 1, 'Elbtech Solutions');
  await addLead(api, 2, 'Kaiwerk');

  expect((await send(api, 'PATCH', `/job-leads/${leadId}`, { companyId: other })).status).toBe(400);
  const res = await send(api, 'PATCH', `/job-leads/${leadId}`, { companyId: id });
  expect(((await res.json()) as JobLead).companyId).toBe(id);

  const open = (await (await api.request('/api/v1/job-leads?company=none')).json()) as JobLead[];
  expect(open.map((l) => l.company)).toEqual(['Kaiwerk']);
  expect((await api.request('/api/v1/job-leads?company=some')).status).toBe(400);
});

test('applications belong to a company by its name, by what its leads called it, or by a linked lead', async () => {
  const user = createTestUser();
  const api = testApp(user);
  const id = await createCompany(api, { name: 'Nordlicht Software GmbH', notes: 'Frau Jansen' });
  const leadId = await addLead(api, 1, 'NLS Nordlicht');
  await send(api, 'PATCH', `/job-leads/${leadId}`, { companyId: id });
  const linkedLead = await addLead(api, 2, 'Irgendwas');
  saveApplicationList(user.id, [
    app('by-name', 'Nordlicht Software'),
    app('by-lead-name', 'NLS Nordlicht GmbH'),
    app('by-link', 'Ganz anders'),
    app('trashed', 'Nordlicht Software', { deletedAt: '2026-11-01T00:00:00.000Z' }),
    app('elsewhere', 'Elbtech'),
  ]);
  await send(api, 'PATCH', `/job-leads/${linkedLead}`, { companyId: id, applicationId: 'by-link' });
  saveSteps(user.id, 'by-name', [
    { to: 'drafting', date: null, recordedAt: null },
    { to: 'sent', date: '2025-03-10', recordedAt: null },
    { to: 'rejected', date: '2025-04-02', recordedAt: null },
  ]);

  const detail = (await (await api.request(`/api/v1/companies/${id}`)).json()) as CompanyDetail;
  expect(detail.applications.map((a) => a.id).sort()).toEqual(['by-lead-name', 'by-link', 'by-name']);
  expect(detail.applications.find((a) => a.id === 'by-name')).toMatchObject({
    status: 'rejected',
    appliedDate: '2025-03-10',
  });
  expect(detail.leads).toHaveLength(2);

  const [summary] = (await (await api.request('/api/v1/companies')).json()) as CompanySummary[];
  expect(summary).toMatchObject({ id, applicationCount: 3, leadCount: 2 });

  const ofApp = await api.request('/api/v1/companies/by-application/by-name');
  expect(((await ofApp.json()) as CompanyDetail).notes).toBe('Frau Jansen');
  expect((await api.request('/api/v1/companies/by-application/elsewhere')).status).toBe(404);
});

test('an application follows its saved edits when its company was renamed there', async () => {
  const user = createTestUser();
  const api = testApp(user);
  const id = await createCompany(api, { name: 'Hafenwerk Digital' });
  saveApplicationList(user.id, [app('renamed', 'Tippfehler GmbH')]);
  setSavedEdits(user.id, 'renamed', { id: 'renamed', company: 'Hafenwerk Digital GmbH', role: 'Dev' });
  const detail = (await (await api.request(`/api/v1/companies/${id}`)).json()) as CompanyDetail;
  expect(detail.applications).toEqual([{ id: 'renamed', role: 'Dev', status: 'drafting' }]);
});

test('the list with details carries each company its applications and leads, but not for the radar', async () => {
  const user = createTestUser();
  const api = testApp(user);
  const id = await createCompany(api, { name: 'Elbtech' });
  await createCompany(api, { name: 'Leer GmbH' });
  const leadId = await addLead(api, 1, 'Elbtech');
  await send(api, 'PATCH', `/job-leads/${leadId}`, { companyId: id });
  saveApplicationList(user.id, [app('elbtech', 'Elbtech GmbH')]);

  const list = (await (await api.request('/api/v1/companies?details=true')).json()) as CompanyOverview[];
  expect(list.map((c) => c.name)).toEqual(['Elbtech', 'Leer GmbH']);
  expect(list[0].applications.map((a) => a.id)).toEqual(['elbtech']);
  expect(list[0].leads.map((l) => l.id)).toEqual([leadId]);
  expect(list[1]).toMatchObject({ applications: [], leads: [], applicationCount: 0 });

  const radar = testApp(user, { scope: 'job-leads:radar' });
  expect((await radar.request('/api/v1/companies?details=true')).status).toBe(403);
  expect((await radar.request('/api/v1/companies')).status).toBe(200);
});
