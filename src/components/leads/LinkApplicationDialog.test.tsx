import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ApplicationConfig, JobLead } from '#shared/types.ts';
import { LinkApplicationDialog } from './LinkApplicationDialog';

const lead: JobLead = {
  id: 1,
  source: 'indeed',
  externalId: 'e1',
  title: 'Backend Developer',
  url: 'https://example.com/jobs/1',
  receivedAt: '2026-11-19 05:00:00',
  status: 'rated',
  score: 80,
  verdict: null,
  ratedAt: '2026-11-19 05:01:00',
  applicationId: null,
  companyId: null,
};

const app = (id: string, company: string, role: string, url?: string): ApplicationConfig => ({
  id,
  company,
  role,
  status: 'drafting',
  ...(url && { url }),
});

describe('LinkApplicationDialog', () => {
  it('suggests the application with a matching URL and links it on click', async () => {
    const onLink = vi.fn();
    const applications = [
      app('other-co', 'Other Co', 'Something else'),
      app('acme', 'Acme', 'Backend Engineer', 'https://www.example.com/jobs/1/?ref=mail'),
    ];
    render(<LinkApplicationDialog lead={lead} applications={applications} onLink={onLink} onClose={() => {}} />);

    expect(screen.getByText('Same posting')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Acme/ }));
    expect(onLink).toHaveBeenCalledWith('acme');
  });

  it('filters the rest of the list by company or role', async () => {
    const applications = [
      app('other-co', 'Other Co', 'Something else'),
      app('kaiwerk', 'Kaiwerk Studio', 'Fullstack Developer'),
    ];
    render(<LinkApplicationDialog lead={lead} applications={applications} onLink={() => {}} onClose={() => {}} />);

    expect(screen.getByText('Other Co')).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText(/Search applications/), 'kaiwerk');
    expect(screen.queryByText('Other Co')).not.toBeInTheDocument();
    expect(screen.getByText('Kaiwerk Studio')).toBeInTheDocument();
  });

  it('says so when there are no applications yet', () => {
    render(<LinkApplicationDialog lead={lead} applications={[]} onLink={() => {}} onClose={() => {}} />);
    expect(screen.getByText('No applications yet.')).toBeInTheDocument();
  });

  it('closes on Cancel and on clicking the backdrop', async () => {
    const onClose = vi.fn();
    render(<LinkApplicationDialog lead={lead} applications={[]} onLink={() => {}} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
