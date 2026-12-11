const WIB_TZ = 'Asia/Jakarta';

export function formatWibDate(dateInput: string | Date): string {
  const date = typeof dateInput === 'string'
    ? dateInput.length === 10
      ? new Date(`${dateInput}T00:00:00+07:00`)
      : new Date(dateInput)
    : dateInput;

  return new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatWibShortDate(dateInput: string | Date): string {
  const date = typeof dateInput === 'string'
    ? dateInput.length === 10
      ? new Date(`${dateInput}T00:00:00+07:00`)
      : new Date(dateInput)
    : dateInput;

  return new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatWibTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  const time = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(date)
    .replace('.', ':');
  return `${time} WIB`;
}

export function formatWibFullTime(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(date)
    .replace(/\./g, ':');
}

export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} menit`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} mnt`;
}
