import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfilePage } from './ProfilePage';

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
    setUser: vi.fn(),
  }),
}));

describe('ProfilePage', () => {
  it('provides an independent hide/show toggle for each password input', () => {
    render(<ProfilePage />);

    const currentInput = screen.getByLabelText('Kata Sandi Saat Ini');
    const newInput = screen.getByLabelText('Kata Sandi Baru');
    const confirmInput = screen.getByLabelText('Konfirmasi Kata Sandi Baru');

    expect(currentInput).toHaveAttribute('type', 'password');
    expect(newInput).toHaveAttribute('type', 'password');
    expect(confirmInput).toHaveAttribute('type', 'password');

    // Toggle current password only
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan kata sandi saat ini' }));
    expect(currentInput).toHaveAttribute('type', 'text');
    expect(newInput).toHaveAttribute('type', 'password');
    expect(confirmInput).toHaveAttribute('type', 'password');

    // Toggle new password independently
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan kata sandi baru' }));
    expect(currentInput).toHaveAttribute('type', 'text');
    expect(newInput).toHaveAttribute('type', 'text');
    expect(confirmInput).toHaveAttribute('type', 'password');

    // Toggle confirm password independently
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan konfirmasi kata sandi baru' }));
    expect(confirmInput).toHaveAttribute('type', 'text');

    // Hide new password again
    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan kata sandi baru' }));
    expect(newInput).toHaveAttribute('type', 'password');
    expect(currentInput).toHaveAttribute('type', 'text');
    expect(confirmInput).toHaveAttribute('type', 'text');
  });

  it('enforces minimum 8-character password validation on submit', async () => {
    render(<ProfilePage />);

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
});
