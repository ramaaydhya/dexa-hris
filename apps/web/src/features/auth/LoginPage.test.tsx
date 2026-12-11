import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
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
  beforeEach(() => {
    mockLogin.mockReset();
  });

  it('disables sign in button when credentials are empty or invalid and shows Bahasa Indonesia errors', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const submitButton = screen.getByRole('button', { name: /masuk/i });
    expect(submitButton).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'invalid-email' },
    });
    fireEvent.change(screen.getByLabelText('Kata Sandi'), {
      target: { value: '1234567' },
    });

    await waitFor(() => {
      expect(screen.getByText('Format email tidak valid.')).toBeInTheDocument();
      expect(screen.getByText('Kata sandi minimal 8 karakter.')).toBeInTheDocument();
    });
    expect(submitButton).toBeDisabled();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('enables sign in button for valid credentials, disables during loading, and submits to login()', async () => {
    let resolveLogin!: (value: unknown) => void;
    mockLogin.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = resolve;
      }),
    );

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const submitButton = screen.getByRole('button', { name: /masuk/i });

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'budi@dexahris.local' },
    });
    fireEvent.change(screen.getByLabelText('Kata Sandi'), {
      target: { value: 'Password123!' },
    });

    await waitFor(() => {
      expect(submitButton).toBeEnabled();
    });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('budi@dexahris.local', 'Password123!');
      expect(screen.getByRole('button', { name: /memproses/i })).toBeDisabled();
    });

    await act(async () => {
      resolveLogin({
        id: 'emp-1',
        fullName: 'Budi Santoso',
        role: 'EMPLOYEE',
      });
    });
  });

  it('disables sign in button after invalid server credentials until user edits input', async () => {
    mockLogin.mockRejectedValue(
      new ApiError('Email atau kata sandi salah.', 401, { code: 'UNAUTHORIZED' }),
    );

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Kata Sandi');
    const submitButton = screen.getByRole('button', { name: /masuk/i });

    fireEvent.change(emailInput, { target: { value: 'budi@dexahris.local' } });
    fireEvent.change(passwordInput, { target: { value: 'WrongPass1!' } });

    await waitFor(() => {
      expect(submitButton).toBeEnabled();
    });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Email atau kata sandi salah.');
      expect(submitButton).toBeDisabled();
    });

    fireEvent.change(passwordInput, { target: { value: 'Password123!' } });

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(submitButton).toBeEnabled();
    });
  });

  it('toggles password visibility between masked and plain text', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const passwordInput = screen.getByLabelText('Kata Sandi');
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleButton = screen.getByRole('button', { name: 'Tampilkan kata sandi' });
    fireEvent.click(toggleButton);

    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Sembunyikan kata sandi' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan kata sandi' }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });
});
