import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequestEnvelope } from '@/lib/api-client';
import { ProfilePage } from './ProfilePage';

const mockClearSession = vi.fn();

vi.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({
    user: {
      id: 'emp-1',
      employeeCode: 'EMP-002',
      fullName: 'Budi Santoso',
      email: 'budi@dexahris.local',
      phone: '081234567890',
      position: 'Software Engineer',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
      joinedAt: '2024-03-01',
      mustChangePassword: false,
      department: { id: 'dept-1', code: 'ENG', name: 'Engineering' },
    },
    clearSession: mockClearSession,
    setUser: vi.fn(),
  }),
}));

vi.mock('@/lib/api-client', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api-client')>('@/lib/api-client');
  return {
    ...actual,
    apiRequestEnvelope: vi.fn(),
  };
});

function renderProfile() {
  return render(
    <MemoryRouter initialEntries={['/profile']}>
      <Routes>
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/login" element={<div>Halaman Login</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClearSession.mockResolvedValue(undefined);
  });

  it('provides an independent hide/show toggle for each password input', () => {
    renderProfile();

    const currentInput = screen.getByLabelText('Kata Sandi Saat Ini');
    const newInput = screen.getByLabelText('Kata Sandi Baru');
    const confirmInput = screen.getByLabelText('Konfirmasi Kata Sandi Baru');

    expect(currentInput).toHaveAttribute('type', 'password');
    expect(newInput).toHaveAttribute('type', 'password');
    expect(confirmInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan kata sandi saat ini' }));
    expect(currentInput).toHaveAttribute('type', 'text');
    expect(newInput).toHaveAttribute('type', 'password');
    expect(confirmInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan kata sandi baru' }));
    expect(currentInput).toHaveAttribute('type', 'text');
    expect(newInput).toHaveAttribute('type', 'text');
    expect(confirmInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan konfirmasi kata sandi baru' }));
    expect(confirmInput).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan kata sandi baru' }));
    expect(newInput).toHaveAttribute('type', 'password');
    expect(currentInput).toHaveAttribute('type', 'text');
    expect(confirmInput).toHaveAttribute('type', 'text');
  });

  it('enforces minimum 8-character password validation on submit', async () => {
    renderProfile();

    fireEvent.change(screen.getByLabelText('Kata Sandi Saat Ini'), {
      target: { value: 'Password123!' },
    });
    fireEvent.change(screen.getByLabelText('Kata Sandi Baru'), {
      target: { value: '1234567' },
    });
    fireEvent.change(screen.getByLabelText('Konfirmasi Kata Sandi Baru'), {
      target: { value: '1234567' },
    });

    fireEvent.click(screen.getByRole('button', { name: /simpan kata sandi baru/i }));

    await waitFor(() => {
      expect(screen.getByText('Kata sandi baru minimal 8 karakter.')).toBeInTheDocument();
    });
  });

  it('clears session and redirects to /login after successfully changing password', async () => {
    vi.mocked(apiRequestEnvelope).mockResolvedValue({
      success: true,
      message: 'Kata sandi berhasil diperbarui. Silakan masuk kembali dengan kata sandi baru Anda.',
      data: null,
      timestamp: '2026-12-11T12:00:00.000Z',
    });

    renderProfile();

    fireEvent.change(screen.getByLabelText('Kata Sandi Saat Ini'), {
      target: { value: 'Password123!' },
    });
    fireEvent.change(screen.getByLabelText('Kata Sandi Baru'), {
      target: { value: 'NewPassword123!' },
    });
    fireEvent.change(screen.getByLabelText('Konfirmasi Kata Sandi Baru'), {
      target: { value: 'NewPassword123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /simpan kata sandi baru/i }));

    await waitFor(() => {
      expect(apiRequestEnvelope).toHaveBeenCalledWith('/auth/change-password', {
        method: 'PATCH',
        body: {
          currentPassword: 'Password123!',
          newPassword: 'NewPassword123!',
        },
      });
      expect(mockClearSession).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Halaman Login')).toBeInTheDocument();
    });
  });
});
