import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from './ProtectedRoute';

const mockUseAuth = vi.fn();

vi.mock('@/features/auth/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to /login', () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: false });

    render(
      <MemoryRouter initialEntries={['/hr/monitoring']}>
        <Routes>
          <Route path="/login" element={<div>Halaman Login</div>} />
          <Route element={<ProtectedRoute allowedRoles={['HR_ADMIN']} />}>
            <Route path="/hr/monitoring" element={<div>Halaman HR</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Halaman Login')).toBeInTheDocument();
  });

  it('blocks EMPLOYEE users from accessing HR_ADMIN routes', () => {
    mockUseAuth.mockReturnValue({
      user: { id: '1', role: 'EMPLOYEE', fullName: 'Budi' },
      isLoading: false,
    });

    render(
      <MemoryRouter initialEntries={['/hr/monitoring']}>
        <Routes>
          <Route path="/attendance" element={<div>Halaman Presensi</div>} />
          <Route element={<ProtectedRoute allowedRoles={['HR_ADMIN']} />}>
            <Route path="/hr/monitoring" element={<div>Halaman HR</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Halaman Presensi')).toBeInTheDocument();
  });

  it('allows HR_ADMIN users to access HR_ADMIN routes', () => {
    mockUseAuth.mockReturnValue({
      user: { id: '1', role: 'HR_ADMIN', fullName: 'Rina' },
      isLoading: false,
    });

    render(
      <MemoryRouter initialEntries={['/hr/monitoring']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={['HR_ADMIN']} />}>
            <Route path="/hr/monitoring" element={<div>Halaman HR</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Halaman HR')).toBeInTheDocument();
  });
});
