import * as React from 'react';
import { Check, Copy, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface GeneratedPasswordInfo {
  title: string;
  employeeName: string;
  employeeCode: string;
  email: string;
  password: string;
}

interface GeneratedPasswordModalProps {
  info: GeneratedPasswordInfo | null;
  onClose: () => void;
}

export function GeneratedPasswordModal({ info, onClose }: GeneratedPasswordModalProps) {
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    setCopied(false);
  }, [info]);

  const handleCopy = async () => {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.password);
      setCopied(true);
      toast.success('Kata sandi sementara disalin ke clipboard.');
    } catch {
      toast.error('Gagal menyalin otomatis. Silakan salin secara manual.');
    }
  };

  return (
    <Dialog open={Boolean(info)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {info && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-primary" />
                {info.title}
              </DialogTitle>
              <DialogDescription>
                Kata sandi sementara dibuat otomatis untuk{' '}
                <strong className="text-foreground">{info.employeeName}</strong> (
                {info.employeeCode}). Karyawan akan disarankan untuk mengubah kata sandi setelah
                login.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
              <div className="text-xs text-muted-foreground">
                Email Login: <strong className="text-foreground">{info.email}</strong>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-white px-3 py-2.5">
                <code className="font-mono text-base font-bold tracking-wider text-foreground select-all">
                  {info.password}
                </code>
                <Button type="button" size="sm" variant="outline" onClick={handleCopy}>
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Salin Kata Sandi
                    </>
                  )}
                </Button>
              </div>
              <p className="text-xs text-amber-900">
                Catat dan bagikan kata sandi ini secara aman kepada karyawan. Kata sandi ini hanya
                ditampilkan <strong>satu kali</strong>.
              </p>
            </div>

            <DialogFooter>
              <Button type="button" onClick={onClose}>
                Saya Sudah Menyimpan
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
