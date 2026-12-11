import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatWibShortDate, formatWibTime } from '@/lib/date';

export interface LightboxPhotoData {
  url: string;
  kindLabel: 'Foto Clock-In' | 'Foto Clock-Out';
  employeeName: string;
  employeeCode?: string;
  attendanceDate: string;
  timestampIso: string | null;
}

interface PhotoLightboxModalProps {
  photo: LightboxPhotoData | null;
  onClose: () => void;
}

export function PhotoLightboxModal({ photo, onClose }: PhotoLightboxModalProps) {
  return (
    <Dialog open={Boolean(photo)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        {photo && (
          <>
            <DialogHeader>
              <DialogTitle>
                {photo.kindLabel} — {photo.employeeName}
                {photo.employeeCode ? ` (${photo.employeeCode})` : ''}
              </DialogTitle>
              <DialogDescription>
                Tanggal {formatWibShortDate(photo.attendanceDate)} • Pukul{' '}
                {formatWibTime(photo.timestampIso)}
              </DialogDescription>
            </DialogHeader>
            <div className="overflow-hidden rounded-md border border-border bg-muted">
              <img
                src={photo.url}
                alt={`${photo.kindLabel} ${photo.employeeName}`}
                className="max-h-[65vh] w-full object-contain"
              />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
