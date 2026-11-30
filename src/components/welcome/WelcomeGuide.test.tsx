import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WelcomeGuide } from './WelcomeGuide';

describe('WelcomeGuide', () => {
  it('muestra 3 publicaciones fijas de Carmelo Sanjuanes Medina con accesos', async () => {
    const onCompose = vi.fn();
    const onNavigate = vi.fn();
    render(<WelcomeGuide onCompose={onCompose} onNavigate={onNavigate} />);
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getAllByText('Carmelo Sanjuanes Medina')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: 'Hacer una publicación' }));
    expect(onCompose).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Ir a los foros' }));
    expect(onNavigate).toHaveBeenCalledWith('forum');
  });
});
