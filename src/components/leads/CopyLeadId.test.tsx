import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CopyLeadId } from './CopyLeadId';

describe('CopyLeadId', () => {
  it('shows the id and copies it on click', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<CopyLeadId id={42} />);

    const button = screen.getByRole('button', { name: 'Copy lead id 42' });
    expect(button).toHaveTextContent('#42');
    await user.click(button);

    expect(writeText).toHaveBeenCalledWith('42');
    expect(button).toHaveTextContent('copied');
  });

  it('says so when copying fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    render(<CopyLeadId id={7} />);

    await user.click(screen.getByRole('button', { name: 'Copy lead id 7' }));

    expect(screen.getByRole('button', { name: 'Copy lead id 7' })).toHaveTextContent('copy failed');
  });
});
