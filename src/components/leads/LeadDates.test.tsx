import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LeadDates } from './LeadDates';

describe('LeadDates', () => {
  it('shows when the lead came in and when it was rated, reading server time as UTC', () => {
    const { container } = render(<LeadDates receivedAt="2026-11-19 05:01:00" ratedAt="2026-11-20 08:30:00" />);

    expect(screen.getByText(/received/)).toBeInTheDocument();
    expect(screen.getByText(/rated/)).toBeInTheDocument();
    const times = [...container.querySelectorAll('time')].map((t) => t.getAttribute('datetime'));
    expect(times).toEqual(['2026-11-19T05:01:00.000Z', '2026-11-20T08:30:00.000Z']);
  });

  it('leaves out the rating date of an unrated lead', () => {
    render(<LeadDates receivedAt="2026-11-19 05:01:00" ratedAt={null} />);

    expect(screen.getByText(/received/)).toBeInTheDocument();
    expect(screen.queryByText(/rated/)).not.toBeInTheDocument();
  });
});
