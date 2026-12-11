import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/components/layout/AppLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { AUTH_ME_QUERY_KEY, AuthProvider } from './auth-context';
import { LoginPage } from './LoginPage';

const EMPLOYEE_USER = {
  id: '1bdc35ed-1c60-4759-9e9a-27f1819afe8c',
  employeeCode: 'EMP-002',
  fullName: 'Budi Santoso',
  email: 'budi@dexahris.local',
  phone: '081234567802',
  position: 'Senior Software Engineer',
  role: 'EMPLOYEE' as const,
  status: 'ACTIVE' as const,
  joinedAt: '2023-06-01',
  mustChangePassword: false,
  department: {
    id: 'f16f42b6-5583-4ad3-9911-a115e352c59b',
    code: 'ENG',
    name: 'Engineering',
  },
};

const HR_USER = {
  id: '2bdc35ed-1c60-4759-9e9a-27f1819afe8d',
  employeeCode: 'HR-001',
  fullName: 'Rina Wijaya',
  email: 'hr@dexahris.local',
  phone: '081234567801',
  position: 'HR Manager',
  role: 'HR_ADMIN' as const,
  status: 'ACTIVE' as const,
  joinedAt: '2022-01-10',
  mustChangePassword: false,
  department: {
    id: 'a16f42b6-5583-4ad3-9911-a115e352c59a',
    code: 'HRD',
    name: 'Human Resources',
  },
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('AuthProvider logout & re-login flow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects to /login, clears previous user info and cached non-auth queries, and supports logging in as another user', async () => {
    let currentUser: typeof EMPLOYEE_USER | typeof HR_USER | null = EMPLOYEE_USER;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/api/auth/me') && method === 'GET') {
        if (!currentUser) {
          return jsonResponse(
            { success: false, error: { statusCode: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' } },
            401,
          );
        }
        return jsonResponse({ success: true, message: 'OK', data: currentUser });
      }

      if (url.endsWith('/api/auth/logout') && method === 'POST') {
        currentUser = null;
        return jsonResponse({ success: true, message: 'Berhasil keluar dari sistem.', data: null });
      }

      if (url.endsWith('/api/auth/login') && method === 'POST') {
        currentUser = HR_USER;
        return jsonResponse({
          success: true,
          message: 'Login berhasil.',
          data: { user: HR_USER },
        });
      }

      return jsonResponse(
        { success: false, error: { statusCode: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' } },
        401,
      );
    });

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          refetchOnWindowFocus: false,
          retry: false,
        },
      },
    });

    // Seed a non-auth cached query (e.g. previous user's attendance)
    queryClient.setQueryData(['attendances', 'today'], { todayDate: '2026-12-10', record: { id: 'att-1' } });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/attendance']}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/attendance" element={<div>Halaman Presensi</div>} />
                  <Route path="/hr/monitoring" element={<div>Halaman Monitoring HR</div>} />
                </Route>
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
      expect(screen.getByText(/EMP-002/)).toBeInTheDocument();
    });

    // Click logout
    fireEvent.click(screen.getByRole('button', { name: /keluar/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /masuk/i })).toBeInTheDocument();
      expect(screen.queryByText('Budi Santoso')).not.toBeInTheDocument();
      expect(screen.queryByText(/EMP-002/)).not.toBeInTheDocument();
    });

    // Non-auth cached queries must be cleared while auth/me remains observed with null
    expect(queryClient.getQueryData(['attendances', 'today'])).toBeUndefined();
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeNull();

    // Log back in as a different user (HR Admin) to verify the observer stayed attached
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'hr@dexahris.local' },
    });
    fireEvent.change(screen.getByLabelText('Kata Sandi'), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(screen.getByText('Halaman Monitoring HR')).toBeInTheDocument();
      expect(screen.getByText('Rina Wijaya')).toBeInTheDocument();
      expect(screen.getByText(/HR-001/)).toBeInTheDocument();
      expect(screen.queryByText('Budi Santoso')).not.toBeInTheDocument();
    });
  });
});
