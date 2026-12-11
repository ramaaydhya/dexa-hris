import { Badge } from '@/components/ui/badge';
import type { AttendanceStatus } from '@/lib/types';

export function AttendanceStatusBadge({ status }: { status: AttendanceStatus }) {
  switch (status) {
    case 'COMPLETED':
      return <Badge variant="success">Lengkap</Badge>;
    case 'CLOCKED_IN':
      return <Badge variant="warning">Belum Clock-Out</Badge>;
    case 'INCOMPLETE':
      return <Badge variant="destructive">Tidak Lengkap</Badge>;
  }
}
