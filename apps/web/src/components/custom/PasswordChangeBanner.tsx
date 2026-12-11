import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function PasswordChangeBanner() {
  return (
    <div
      role="status"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950"
    >
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-semibold">Disarankan Mengganti Kata Sandi Sementara</p>
          <p className="text-amber-900/90">
            Akun Anda masih menggunakan kata sandi sementara yang dibuat otomatis. Demi keamanan,
            segera ubah kata sandi Anda sendiri.
          </p>
        </div>
      </div>
      <Button asChild size="sm" variant="outline" className="shrink-0 bg-white border-amber-400">
        <Link to="/profile">Ubah Kata Sandi Sekarang</Link>
      </Button>
    </div>
  );
}
