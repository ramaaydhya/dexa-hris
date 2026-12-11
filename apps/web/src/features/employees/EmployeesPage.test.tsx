import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/components/layout/AppLayout';
import { AUTH_ME_QUERY_KEY, AuthProvider } from '@/features/auth/auth-context';
import type { EmployeeItem } from '@/lib/types';
import { EmployeesPage } from './EmployeesPage';

const HR_DEPT_ID = '11111111-1111-4111-8111-111111111111';
const ENG_DEPT_ID = '22222222-2222-4222-8222-222222222222';

const DEPARTMENTS = [
  {
    id: ENG_DEPT_ID,
    code: 'ENG',
    name: 'Engineering',
    description: null,
    activeEmployeeCount: 1,
    totalEmployeeCount: 1,
  },
  {
    id: HR_DEPT_ID,
    code: 'HR',
    name: 'Human Resources',
    description: null,
    activeEmployeeCount: 1,
    totalEmployeeCount: 1,
  },
];

const INITIAL_HR_ADMIN: EmployeeItem = {
  id: 'hr-1',
  employeeCode: 'EMP-001',
  fullName: 'Rina Wijaya',
  email: 'hr@dexahris.local',
  phone: '081234567801',
  position: 'HR Manager',
  departmentId: HR_DEPT_ID,
  role: 'HR_ADMIN',
  status: 'ACTIVE',
  joinedAt: '2023-01-15',
  mustChangePassword: false,
  deletedAt: null,
  createdAt: '2023-01-15T00:00:00.000Z',
  updatedAt: '2023-01-15T00:00:00.000Z',
  department: { id: HR_DEPT_ID, code: 'HR', name: 'Human Resources' },
};

const INITIAL_EMPLOYEE: EmployeeItem = {
  id: 'emp-2',
  employeeCode: 'EMP-002',
  fullName: 'Budi Santoso',
  email: 'budi@dexahris.local',
  phone: '081234567802',
  position: 'Senior Software Engineer',
  departmentId: ENG_DEPT_ID,
  role: 'EMPLOYEE',
  status: 'ACTIVE',
  joinedAt: '2023-06-01',
  mustChangePassword: false,
  deletedAt: null,
  createdAt: '2023-06-01T00:00:00.000Z',
  updatedAt: '2023-06-01T00:00:00.000Z',
  department: { id: ENG_DEPT_ID, code: 'ENG', name: 'Engineering' },
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('EmployeesPage', () => {
  beforeAll(() => {
    if (!Element.prototype.hasPointerCapture) {
      Element.prototype.hasPointerCapture = () => false;
    }
    if (!Element.prototype.setPointerCapture) {
      Element.prototype.setPointerCapture = () => {};
    }
    if (!Element.prototype.releasePointerCapture) {
      Element.prototype.releasePointerCapture = () => {};
    }
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setupPage(options: { withLayout?: boolean } = {}) {
    const requestedUrls: string[] = [];
    let currentAdmin = { ...INITIAL_HR_ADMIN };
    let employees = [{ ...INITIAL_HR_ADMIN }, { ...INITIAL_EMPLOYEE }];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      requestedUrls.push(`${method} ${url}`);

      if (url.endsWith('/api/auth/me') && method === 'GET') {
        return jsonResponse({ success: true, message: 'OK', data: currentAdmin });
      }
      if (url.startsWith('/api/departments') && method === 'GET') {
        return jsonResponse({ success: true, message: 'OK', data: DEPARTMENTS });
      }
      if (url.startsWith('/api/employees') && method === 'GET') {
        return jsonResponse({
          success: true,
          message: 'OK',
          data: employees,
          meta: { page: 1, limit: 10, total: employees.length, totalPages: 1 },
        });
      }
      if (url.startsWith('/api/employees/') && method === 'PATCH') {
        const id = url.split('/api/employees/')[1];
        const body = JSON.parse(String(init?.body ?? '{}')) as Partial<typeof INITIAL_HR_ADMIN>;
        const target = employees.find((e) => e.id === id);
        if (!target) {
          return jsonResponse(
            { success: false, error: { statusCode: 404, code: 'NOT_FOUND', message: 'Not found' } },
            404,
          );
        }
        const nextDept =
          DEPARTMENTS.find((d) => d.id === body.departmentId) ?? target.department;
        const updated = {
          ...target,
          ...body,
          department: { id: nextDept.id, code: nextDept.code, name: nextDept.name },
        };
        employees = employees.map((e) => (e.id === id ? updated : e));
        if (id === currentAdmin.id) {
          currentAdmin = updated;
        }
        return jsonResponse({ success: true, message: 'OK', data: updated });
      }
      return jsonResponse({ success: true, message: 'OK', data: null });
    });

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, currentAdmin);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/hr/employees']}>
          <AuthProvider>
            {options.withLayout ? (
              <Routes>
                <Route element={<AppLayout />}>
                  <Route path="/hr/employees" element={<EmployeesPage />} />
                </Route>
              </Routes>
            ) : (
              <EmployeesPage />
            )}
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    return { requestedUrls };
  }

  it('replaces the includeDeleted checkbox with a Dihapus option in the Status dropdown', async () => {
    const user = userEvent.setup();
    const { requestedUrls } = setupPage();

    await waitFor(() => {
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    });

    expect(screen.queryByText(/tampilkan karyawan dihapus/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Filter Status' }));
    await user.click(screen.getByRole('option', { name: 'Dihapus' }));

    await waitFor(() => {
      expect(
        requestedUrls.some((u) => u.includes('/api/employees') && u.includes('status=DELETED')),
      ).toBe(true);
    });
  }, 15000);

  it('automatically switches department to Human Resources and locks it when role changes to Admin HRD', async () => {
    const user = userEvent.setup();
    setupPage();

    const budiRow = (await screen.findByText('Budi Santoso')).closest('tr');
    expect(budiRow).not.toBeNull();
    await user.click(within(budiRow!).getByTitle('Edit Karyawan'));

    const deptTrigger = await screen.findByRole('combobox', { name: 'Departemen' });
    expect(deptTrigger).toHaveTextContent('Engineering (ENG)');
    expect(deptTrigger).not.toBeDisabled();

    await user.click(screen.getByRole('combobox', { name: 'Peran Akses' }));
    await user.click(screen.getByRole('option', { name: 'Admin HRD' }));

    await waitFor(() => {
      expect(deptTrigger).toHaveTextContent('Human Resources (HR)');
      expect(deptTrigger).toBeDisabled();
    });
    expect(
      screen.getByText(/Admin HRD otomatis tergabung di departemen Human Resources/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Peran Akses' }));
    await user.click(screen.getByRole('option', { name: 'Karyawan' }));

    await waitFor(() => {
      expect(deptTrigger).not.toBeDisabled();
    });
  }, 15000);

  it('immediately updates the sidebar when editing the currently logged-in admin info', async () => {
    const user = userEvent.setup();
    setupPage({ withLayout: true });

    const sidebar = await waitFor(
      () => {
        const aside = document.querySelector('aside');
        expect(aside).not.toBeNull();
        expect(within(aside!).getByText('Rina Wijaya')).toBeInTheDocument();
        return aside!;
      },
      { timeout: 3000 },
    );

    const rinaRow = (await screen.findByText('hr@dexahris.local', {}, { timeout: 3000 })).closest(
      'tr',
    );
    expect(rinaRow).not.toBeNull();
    await user.click(within(rinaRow!).getByTitle('Edit Karyawan'));

    const nameInput = await screen.findByLabelText('Nama Lengkap');
    fireEvent.change(nameInput, { target: { value: 'Rina Kusuma' } });

    const codeInput = screen.getByLabelText('NIK / Kode Karyawan');
    fireEvent.change(codeInput, { target: { value: 'HR-001' } });

    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan/i }));

    await waitFor(
      () => {
        expect(within(sidebar).getByText('Rina Kusuma')).toBeInTheDocument();
        expect(within(sidebar).getByText(/HR-001/)).toBeInTheDocument();
      },
      { timeout: 2000 },
    );
  }, 15000);
});
