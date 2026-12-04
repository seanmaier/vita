import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LeadVerdict } from './LeadVerdict';

// jsdom has no layout: fake a clamped paragraph whose text is taller than its box.
function fakeOverflow(scrollHeight: number, clientHeight: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight);
}

describe('LeadVerdict', () => {
  afterEach(() => vi.restoreAllMocks());

  it('offers no toggle when the verdict fits', () => {
    fakeOverflow(36, 36);
    render(<LeadVerdict verdict="Passt gut" />);

    expect(screen.getByText('Passt gut')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('expands and collapses a verdict longer than two lines', async () => {
    const user = userEvent.setup();
    fakeOverflow(120, 36);
    render(<LeadVerdict verdict="Ein langes Urteil" />);
    const text = screen.getByText('Ein langes Urteil');
    expect(text).toHaveClass('line-clamp-2');

    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(text).not.toHaveClass('line-clamp-2');

    await user.click(screen.getByRole('button', { name: 'Show less' }));
    expect(text).toHaveClass('line-clamp-2');
  });
});
