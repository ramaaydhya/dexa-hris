import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LoginPage } from './LoginPage';

const mockLogin = vi.fn();

vi.mock('./auth-context', () => ({
  useAuth: () => ({
    user: null,
    isLoading: false,
    login: mockLogin,
    logout: vi.fn(),
    setUser: vi.fn(),
  }),
}));

describe('LoginPage', () => {
  it('shows Bahasa Indonesia validation messages when submitted empty', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(screen.getByText('Format email tidak valid.')).toBeInTheDocument();
      expect(screen.getByText('Kata sandi minimal 6 karakter.')).toBeInTheDocument();
    });
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('submits valid credentials to login()', async () => {
    mockLogin.mockResolvedValue({
      id: 'emp-1',
      fullName: 'Budi Santoso',
      role: 'EMPLOYEE',
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'budi@dexahris.local' },
    });
    fireEvent.change(screen.getByLabelText('Kata Sandi'), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('budi@dexahris.local', 'Password123!');
    });
  });
});
