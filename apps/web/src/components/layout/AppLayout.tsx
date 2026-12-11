import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CalendarCheck2,
  ClipboardList,
  FolderKanban,
  History,
  LogOut,
  Menu,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { LiveWibClock } from '@/components/custom/LiveWibClock';
import { PasswordChangeBanner } from '@/components/custom/PasswordChangeBanner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/features/auth/auth-context';
import { apiRequestEnvelope } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const serverTimeQuery = useQuery({
    queryKey: ['server-time'],
    queryFn: async () => {
      const envelope = await apiRequestEnvelope<{ status: string; database: string }>('/health', {
        skipAuthRefresh: true,
      });
      return envelope.timestamp ?? null;
    },
    enabled: Boolean(user),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    retry: false,
  });

  if (!user) return null;

  const isHr = user.role === 'HR_ADMIN';

  const employeeLinks: NavItem[] = [
    { to: '/attendance', label: 'Presensi WFH', icon: <CalendarCheck2 className="h-4 w-4" /> },
    { to: '/attendance/history', label: 'Riwayat Presensi', icon: <History className="h-4 w-4" /> },
    { to: '/profile', label: 'Profil & Keamanan', icon: <UserCircle className="h-4 w-4" /> },
  ];

  const hrLinks: NavItem[] = [
    {
      to: '/hr/monitoring',
      label: 'Monitoring Presensi',
      icon: <ClipboardList className="h-4 w-4" />,
    },
    { to: '/hr/employees', label: 'Data Karyawan', icon: <Users className="h-4 w-4" /> },
    { to: '/hr/departments', label: 'Data Departemen', icon: <FolderKanban className="h-4 w-4" /> },
  ];

  const handleLogout = async () => {
    await logout();
    toast.success('Anda telah keluar dari sistem.');
    navigate('/login', { replace: true });
  };

  const renderLinks = (items: NavItem[]) =>
    items.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/attendance'}
        onClick={() => setMobileOpen(false)}
        className={({ isActive }) =>
          cn(
            'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
            isActive
              ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-xs'
              : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
          )
        }
      >
        {item.icon}
        <span>{item.label}</span>
      </NavLink>
    ));

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <p className="text-base font-bold leading-none text-foreground">DexaHRIS</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Absensi WFH & HRD</p>
        </div>
      </div>

      <Separator />

      <div className="px-3 pt-3">
        <LiveWibClock serverTimeIso={serverTimeQuery.data ?? undefined} />
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto p-3">
        {isHr && (
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Admin HRD
            </p>
            {renderLinks(hrLinks)}
          </div>
        )}

        <div className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Karyawan
          </p>
          {renderLinks(employeeLinks)}
        </div>
      </nav>

      <Separator />

      <div className="p-4 space-y-3">
        <div className="rounded-md border border-sidebar-border bg-sidebar-accent/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold truncate">{user.fullName}</p>
            <Badge variant={isHr ? 'info' : 'secondary'} className="text-[10px]">
              {isHr ? 'HRD' : 'Karyawan'}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground truncate">
            {user.employeeCode} • {user.department.name}
          </p>
        </div>
        <Button variant="outline" size="sm" className="w-full" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          Keluar
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-foreground/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-sidebar text-sidebar-foreground shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1.5 text-muted-foreground hover:bg-sidebar-accent cursor-pointer"
              aria-label="Tutup menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card px-4 py-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <span className="font-bold text-foreground">DexaHRIS</span>
          </div>
          <Badge variant={isHr ? 'info' : 'secondary'}>{isHr ? 'Admin HRD' : 'Karyawan'}</Badge>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-5">
          {user.mustChangePassword && <PasswordChangeBanner />}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
