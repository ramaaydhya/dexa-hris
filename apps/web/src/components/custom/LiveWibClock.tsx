import * as React from 'react';
import { Clock } from 'lucide-react';
import { formatWibDate, formatWibFullTime } from '@/lib/date';

interface LiveWibClockProps {
  serverTimeIso?: string;
}

export function LiveWibClock({ serverTimeIso }: LiveWibClockProps) {
  const offsetRef = React.useRef(0);
  const [now, setNow] = React.useState<Date>(() => new Date());

  React.useEffect(() => {
    if (serverTimeIso) {
      const serverMs = new Date(serverTimeIso).getTime();
      if (!Number.isNaN(serverMs)) {
        offsetRef.current = serverMs - Date.now();
        setNow(new Date(Date.now() + offsetRef.current));
      }
    }
  }, [serverTimeIso]);

  React.useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date(Date.now() + offsetRef.current));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      aria-label="Waktu Server WIB"
      className="rounded-lg border border-primary/20 bg-gradient-to-br from-primary to-primary/85 px-3.5 py-3 text-primary-foreground shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground/80">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          Waktu Server
        </span>
        <span className="rounded bg-primary-foreground/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide">
          WIB
        </span>
      </div>
      <p className="mt-1.5 font-mono text-xl font-bold leading-none tracking-wider tabular-nums">
        {formatWibFullTime(now)}
      </p>
      <p className="mt-1.5 text-xs text-primary-foreground/85 truncate">
        {formatWibDate(now)}
      </p>
    </div>
  );
}
