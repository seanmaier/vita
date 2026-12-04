// Development seed: a test user with sample applications, one of them with a
// version history, so features like the history dialog can be tried in
// `npm run dev:all` right away. Runs before the dev servers start and does
// nothing once the user exists; `npm run seed -- --reset` rebuilds it.
// Never runs in production.
//
//   user:     dev
//   password: devpassword
import type { ApplicationConfig, CoverLetter, FitCriterion, SkillGroup } from '#shared/types.ts';
import { hashPassword } from './auth.ts';
import { db, transaction } from './db.ts';
import { BROWSER_AUTHOR, type VersionContent } from './history.ts';
import { STORAGE_KEYS } from '#shared/storageKeys.ts';
import { createCompany } from './companies.ts';
import { saveApplicationList, setSavedEdits } from './data/applications.ts';
import { setSetting } from './data/documents.ts';
import { saveSteps } from './data/statusTransitions.ts';

const USERNAME = 'dev';
const PASSWORD = 'devpassword'; // secret-scan:allow (dev-only seed password, never used in production)

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed test data in production.');
  process.exit(1);
}

const reset = process.argv.includes('--reset');
const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(USERNAME) as { id: number } | undefined;
if (existing && !reset) {
  console.log(`Seed: user "${USERNAME}" already exists (npm run seed -- --reset rebuilds it).`);
  process.exit(0);
}

// ---- Sample content ---------------------------------------------------------

const APP_ID = 'nordlicht-software';
const DAY = 24 * 60 * 60 * 1000;

const skills = (backend: string[], devops?: string[]): SkillGroup[] => [
  { label: 'Backend', skills: backend },
  ...(devops ? [{ label: 'DevOps', skills: devops }] : []),
  { label: 'Frontend', skills: ['TypeScript', 'React'] },
];

const letter = (overrides: Partial<CoverLetter>): CoverLetter => ({
  recipientOrg: 'Nordlicht Software GmbH',
  date: '3. November 2026',
  subjectRole: '.NET Backend Developer (m/w/d)',
  paragraphs: [
    'mit großem Interesse habe ich Ihre Stellenanzeige gelesen und bewerbe mich hiermit.',
    'In meiner aktuellen Position entwickle ich Web-APIs mit ASP.NET Core und betreue deren Betrieb.',
    'Ich freue mich auf ein persönliches Gespräch.',
  ],
  ...overrides,
});

const base: VersionContent = {
  id: APP_ID,
  company: 'Nordlicht Software GmbH',
  role: '.NET Backend Developer (m/w/d)',
  language: 'de',
  font: 'sans',
  url: 'https://example.com/jobs/nordlicht-dotnet',
  featuredProjectIds: ['example-project'],
  skillGroupsOverride: skills(['C#', '.NET', 'PHP', 'SQL']),
  coverLetter: letter({}),
};

// Oldest first: what the assistant and the user changed over a few days.
const history: { daysAgo: number; author: string; message: string | null; content: VersionContent }[] = [
  { daysAgo: 6, author: 'claude', message: 'Bewerbung aus der Stellenanzeige angelegt', content: base },
  {
    daysAgo: 5.9,
    author: 'claude',
    message: 'Summary auf .NET und Azure zugeschnitten, Docker und Kubernetes ergänzt, PHP entfernt',
    content: {
      ...base,
      summaryOverride: 'Backend-Entwickler mit Schwerpunkt auf .NET, Azure und automatisierten Deployments.',
      skillGroupsOverride: skills(['.NET', 'C#', 'SQL'], ['Docker', 'Kubernetes', 'Azure DevOps']),
    },
  },
  {
    daysAgo: 4,
    author: BROWSER_AUTHOR,
    message: 'Ansprechpartnerin ergänzt',
    content: {
      ...base,
      summaryOverride: 'Backend-Entwickler mit Schwerpunkt auf .NET, Azure und automatisierten Deployments.',
      skillGroupsOverride: skills(['.NET', 'C#', 'SQL'], ['Docker', 'Kubernetes', 'Azure DevOps']),
      coverLetter: letter({ recipientName: 'Frau Jansen' }),
    },
  },
  {
    daysAgo: 3,
    author: BROWSER_AUTHOR,
    message: null,
    content: {
      ...base,
      role: 'Software Developer .NET / DevOps (m/w/d)',
      font: 'serif',
      summaryOverride: 'Backend-Entwickler mit Schwerpunkt auf .NET, Azure und automatisierten Deployments.',
      skillGroupsOverride: skills(['.NET', 'C#', 'SQL'], ['Docker', 'Kubernetes', 'Azure DevOps']),
      coverLetter: letter({ recipientName: 'Frau Jansen' }),
    },
  },
  {
    daysAgo: 1,
    author: 'claude',
    message: 'Anschreiben überarbeitet: Projektbeispiel konkreter, Schlussabsatz gekürzt',
    content: {
      ...base,
      role: 'Software Developer .NET / DevOps (m/w/d)',
      font: 'serif',
      summaryOverride: 'Backend-Entwickler mit Schwerpunkt auf .NET, Azure und automatisierten Deployments.',
      skillGroupsOverride: skills(['.NET', 'C#', 'SQL', 'Entity Framework'], ['Docker', 'Kubernetes', 'Azure DevOps']),
      coverLetter: letter({
        recipientName: 'Frau Jansen',
        date: '9. November 2026',
        paragraphs: [
          'mit großem Interesse habe ich Ihre Stellenanzeige gelesen und bewerbe mich hiermit.',
          'In meiner aktuellen Position entwickle ich Web-APIs mit ASP.NET Core und habe deren Deployment auf Kubernetes mit Azure DevOps automatisiert.',
          'Die Kombination aus Entwicklung und Betrieb, die Sie beschreiben, entspricht genau dem, was ich in den letzten Jahren gemacht habe.',
          'Ich freue mich auf Ihre Rückmeldung.',
        ],
      }),
    },
  },
];

// A second application without history, to try how the first change gets one.
const withoutHistory: ApplicationConfig = {
  id: 'fjordbyte',
  company: 'Fjordbyte AB',
  role: 'Fullstack Developer',
  status: 'drafting',
  language: 'en',
};

// A third application with a deliberately long CV (many skill groups plus a
// long summary) to try the "doesn't fit one A4 page" warning (CVDocument /
// useCvOverflow) right away, without having to pad out content by hand first.
const overflowing: ApplicationConfig = {
  id: 'langform-technologies',
  company: 'Langform Technologies GmbH',
  role: 'Senior .NET Backend Engineer (m/w/d)',
  status: 'drafting',
  language: 'de',
  summaryOverride:
    'Erfahrener Backend-Entwickler mit Schwerpunkt auf verteilten .NET-Systemen, Event-driven Architecture ' +
    'und Cloud-nativen Deployments. Habe in den letzten Jahren mehrere Microservice-Landschaften von Grund auf ' +
    'mitgestaltet, von der Datenmodellierung über Messaging bis zum Betrieb in Kubernetes. Lege großen Wert auf ' +
    'Testbarkeit, Observability und sauber geschnittene Schnittstellen zwischen Teams und Services.',
  skillGroupsOverride: [
    { label: 'Backend', skills: ['C#', '.NET', 'ASP.NET Core', 'EF Core', 'REST APIs', 'gRPC'] },
    { label: 'Frontend', skills: ['TypeScript', 'React', 'Next.js', 'Tailwind CSS'] },
    {
      label: 'Cloud & DevOps',
      skills: ['Azure', '.NET Aspire', 'Docker', 'Kubernetes', 'GitHub Actions', 'Azure DevOps'],
    },
    { label: 'Daten', skills: ['PostgreSQL', 'SQLite', 'Redis', 'Elasticsearch'] },
    { label: 'Messaging & Architektur', skills: ['RabbitMQ', 'Kafka', 'Domain Events', 'CQRS', 'Event Sourcing'] },
    { label: 'Testing', skills: ['xUnit', 'Playwright', 'Testcontainers', 'BenchmarkDotNet'] },
    { label: 'Sonstiges', skills: ['Linux', 'Git', 'Agile', 'Scrum'] },
    { label: 'Observability', skills: ['OpenTelemetry', 'Grafana', 'Prometheus', 'Seq'] },
    { label: 'Security', skills: ['OAuth2', 'OpenID Connect', 'JWT', 'Entra ID'] },
  ],
};

// Job checks with their per-criterion breakdown (weights as in the priorities
// template of /stellencheck), to try the breakdown on leads and fit badges.
const rate = (...fulfilled: number[]): FitCriterion[] =>
  [
    ['Anstellung & Arbeitsmodell', 15],
    ['Rollenfokus', 20],
    ['Stack-Passung', 20],
    ['Erfüllbarkeit / Seniorität', 15],
    ['Themen & Domäne', 10],
    ['Standort & Pendeln', 10],
    ['Lernumfeld & Team', 5],
    ['Gehalt', 5],
  ].map(([name, weight], i) => ({ name: name as string, weight: weight as number, fulfilled: fulfilled[i] }));

const evaluated: ApplicationConfig = {
  id: 'hafenwerk-digital',
  company: 'Hafenwerk Digital GmbH',
  role: 'C# Backend Entwickler (m/w/d)',
  status: 'evaluated',
  language: 'de',
  url: 'https://example.com/jobs/hafenwerk-csharp',
  fit: {
    score: 79,
    recommendation: 'apply',
    reason: 'Stack und Rolle passen genau, hybrid in Hamburg.',
    evaluatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    criteria: rate(100, 75, 90, 75, 50, 100, 50, 50),
  },
};

// The application a lead was turned into (see /leads → "Create application"), to
// try the link back ("View application") right away instead of only the fresh
// "Create application" action the other leads below still offer.
const LINKED_LEAD_APP_ID = 'elbtech-solutions';

const linkedApp: ApplicationConfig = {
  id: LINKED_LEAD_APP_ID,
  company: 'Elbtech Solutions',
  role: 'Backend Entwickler .NET (m/w/d)',
  status: 'sent',
  language: 'de',
  url: 'https://example.com/jobs/seed-1',
};

// An application from a year ago at the same company as the first one, so
// /application/nordlicht-software shows "Other applications here" and the
// Nordlicht lead on /leads says there already are applications there.
const earlierApp: ApplicationConfig = {
  id: 'nordlicht-software-2025',
  company: 'Nordlicht Software',
  role: 'Junior .NET Developer (m/w/d)',
  status: 'rejected',
  language: 'de',
  url: 'https://example.com/jobs/nordlicht-junior',
};

// The company list. Leads are assigned to these (what /stellenradar does);
// applications belong to them by name. Leads without a company below are
// left for the radar to assign.
type CompanyKey = 'nordlicht' | 'elbtech' | 'hafenwerk' | 'alster';

const companies: Record<
  CompanyKey,
  {
    name: string;
    website?: string;
    industry?: string;
    size?: string;
    location?: string;
    about?: string;
    notes?: string;
  }
> = {
  nordlicht: {
    name: 'Nordlicht Software GmbH',
    website: 'https://example.com/nordlicht',
    industry: 'Software für Energieversorger',
    size: 'ca. 120 Mitarbeitende',
    location: 'Hamburg',
    about: 'Entwickelt Abrechnungs- und Portallösungen für Stadtwerke, Backend in .NET auf Azure.',
    notes:
      '- 2025 als Junior abgelehnt: zu wenig Azure-Erfahrung\n' +
      '- Ansprechpartnerin Frau Jansen, sehr freundlich am Telefon\n' +
      '- Glassdoor: gute Work-Life-Balance, Gehalt eher Mittelfeld',
  },
  elbtech: {
    name: 'Elbtech Solutions',
    industry: 'IT-Dienstleister',
    location: 'Hamburg',
    notes: 'Kam über die Arbeitsagentur. **Erst nach dem Gespräch** über Gehalt reden.',
  },
  hafenwerk: {
    name: 'Hafenwerk Digital GmbH',
    website: 'https://example.com/hafenwerk',
    industry: 'Logistik-Software',
    size: '50–100',
    location: 'Hamburg, hybrid',
    about: 'Digitalisiert Abläufe im Hafen: Containerdisposition und Zollabwicklung.',
  },
  alster: { name: 'Alster Logistik AG', industry: 'Logistik', size: 'Konzern' },
};

const leads: {
  externalId: string;
  title: string;
  company: string;
  score: number | null;
  verdict: string | null;
  criteria?: FitCriterion[];
  exclusion?: string;
  snippet?: string;
  applicationId?: string;
  companyKey?: CompanyKey;
}[] = [
  {
    externalId: 'seed-1',
    title: 'Backend Entwickler .NET (m/w/d)',
    company: 'Elbtech Solutions',
    score: 78,
    verdict: 'Passt gut: .NET-Backend, 2 Tage Büro in Hamburg.',
    criteria: rate(100, 75, 100, 75, 50, 75, 50, 50),
    applicationId: LINKED_LEAD_APP_ID,
    companyKey: 'elbtech',
  },
  {
    externalId: 'seed-2',
    title: 'Softwareentwickler Java/Kotlin',
    company: 'Alster Logistik AG',
    score: 52,
    verdict: 'Bewerben, wenn C#-Erfahrung für Kotlin zählt.',
    criteria: rate(100, 50, 25, 75, 50, 50, 50, 50),
    companyKey: 'alster',
  },
  {
    externalId: 'seed-7',
    title: 'Senior .NET Entwickler (m/w/d)',
    company: 'Nordlicht Software GmbH',
    score: 81,
    verdict: 'Passt: .NET und Azure, bekannte Firma, diesmal als Senior.',
    criteria: rate(100, 75, 100, 75, 75, 100, 50, 50),
    companyKey: 'nordlicht',
  },
  {
    externalId: 'seed-8',
    title: 'Cloud Engineer Azure (m/w/d)',
    company: 'Hafenwerk Digital',
    score: 66,
    verdict: 'Mehr Betrieb als Entwicklung, aber dieselbe Firma wie die geprüfte Stelle.',
    criteria: rate(100, 50, 75, 75, 50, 100, 50, 50),
    companyKey: 'hafenwerk',
  },
  {
    externalId: 'seed-3',
    title: 'Freelance .NET Consultant',
    company: 'Projektwerk Nord',
    score: 18,
    verdict: 'Freelance ist ausgeschlossen.',
    criteria: rate(0, 75, 100, 50, 50, 50, 50, 50),
    exclusion: 'Freelance / keine Festanstellung',
  },
  {
    externalId: 'seed-4',
    title: 'IT-Systemadministrator',
    company: 'Stadtwerke Beispiel',
    score: 35,
    verdict: 'Anzeige nicht lesbar; nur aus dem Titel geschätzt.',
  },
  {
    externalId: 'seed-6',
    title: 'Go Backend Developer (Junior)',
    company: 'Hafenkran Digital',
    score: 72,
    verdict: 'Anzeige nicht lesbar; Go-Backend, Hybrid in Hamburg laut Mail.',
    snippet: 'Gehalt: 50.000 € – 60.000 € · Remote: Hybrid',
  },
  {
    externalId: 'seed-5',
    title: 'Junior Fullstack Developer',
    company: 'Kaiwerk Studio',
    score: null,
    verdict: null,
    snippet: 'Einfach bewerben · Vor 1 Tag',
  },
];

// ---- Write ------------------------------------------------------------------

const passwordHash = await hashPassword(PASSWORD);
transaction(() => {
  if (existing) db.prepare('DELETE FROM users WHERE id = ?').run(existing.id);
  const { lastInsertRowid } = db
    .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
    .run(USERNAME, passwordHash);
  const userId = Number(lastInsertRowid);

  const current = history[history.length - 1].content;
  saveApplicationList(userId, [
    { ...base, status: 'drafting' },
    withoutHistory,
    evaluated,
    overflowing,
    linkedApp,
    earlierApp,
  ]);
  saveSteps(userId, earlierApp.id, [
    { to: 'drafting', date: null, recordedAt: null },
    { to: 'sent', date: '2025-03-10', recordedAt: null },
    { to: 'rejected', date: '2025-04-02', recordedAt: null },
  ]);
  const companyIds = {} as Record<CompanyKey, number>;
  for (const [key, company] of Object.entries(companies) as [CompanyKey, (typeof companies)[CompanyKey]][]) {
    const created = createCompany(userId, company);
    if (!created.ok) throw new Error(`Seed: company "${company.name}" exists twice.`);
    companyIds[key] = created.company.id;
  }
  saveSteps(userId, evaluated.id, [{ to: 'evaluated', date: null, recordedAt: null }]);
  saveSteps(userId, linkedApp.id, [
    { to: 'drafting', date: null, recordedAt: null },
    { to: 'sent', date: new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10), recordedAt: null },
  ]);
  const insertLead = db.prepare(
    `INSERT INTO job_leads (user_id, source, external_id, title, company, location, snippet, url, status, score, verdict, rated_at, rating, application_id, company_id)
     VALUES (?, 'arbeitsagentur', ?, ?, ?, 'Hamburg', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const l of leads) {
    // Leads without a breakdown get their basis from the verdict (server/jobLeads.ts).
    const rating = l.criteria
      ? JSON.stringify({ basis: 'read', criteria: l.criteria, ...(l.exclusion && { exclusion: l.exclusion }) })
      : null;
    const rated = l.score !== null;
    insertLead.run(
      userId,
      l.externalId,
      l.title,
      l.company,
      l.snippet ?? null,
      `https://example.com/jobs/${l.externalId}`,
      l.applicationId ? 'applied' : rated ? 'rated' : 'new',
      l.score,
      l.verdict,
      rated ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
      rating,
      l.applicationId ?? null,
      l.companyKey ? companyIds[l.companyKey] : null,
    );
  }
  setSavedEdits(userId, APP_ID, current);
  saveSteps(userId, APP_ID, [{ to: 'drafting', date: null, recordedAt: null }]);
  setSetting(userId, STORAGE_KEYS.tourSeen, '1');

  const insert = db.prepare(
    'INSERT INTO app_versions (user_id, app_id, created_at, author, message, content) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const now = Date.now();
  for (const v of history) {
    insert.run(userId, APP_ID, Math.round(now - v.daysAgo * DAY), v.author, v.message, JSON.stringify(v.content));
  }
});

console.log(`Seed: created user "${USERNAME}" (password "${PASSWORD}") with sample applications.`);
console.log(`      History demo: http://localhost:5173/application/${APP_ID}/edit → History`);
console.log('      Criteria breakdown: http://localhost:5173/leads → Breakdown; fit badge tooltip on the dashboard');
console.log(`      CV overflow warning demo: http://localhost:5173/application/${overflowing.id}`);
console.log(
  '      Lead ↔ application link demo: http://localhost:5173/leads → Elbtech Solutions has "View application", ' +
    'the others still offer "Create application"',
);
console.log(
  '      Companies demo: http://localhost:5173/leads → "Nordlicht Software GmbH · 2 applications here" links to ' +
    `the company page; http://localhost:5173/application/${APP_ID} shows the company and the earlier application. ` +
    'Kaiwerk Studio, Hafenkran Digital and others have no company yet (for /stellenradar to assign).',
);
