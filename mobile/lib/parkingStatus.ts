import type { StreetSegment, Restriction, ParkingStatus } from '../types/parking';

// Duration thresholds in minutes for color spectrum anchors
const SPECTRUM = [
  { minutes: 0,      hex: '#C0392B' }, // deep red   — unavailable now
  { minutes: 60,     hex: '#E74C3C' }, // red        — < 1 hr
  { minutes: 240,    hex: '#E67E22' }, // orange     — 1–4 hrs
  { minutes: 720,    hex: '#F1C40F' }, // yellow     — 4–12 hrs
  { minutes: 2880,   hex: '#ADFF2F' }, // yellow-grn — 12 hrs – 2 days
  { minutes: 10080,  hex: '#2ECC71' }, // green      — 2–7 days
  { minutes: 20160,  hex: '#1A8A4A' }, // deep green — 7–14+ days
];

export function statusColor(status: ParkingStatus): string {
  if (status.kind === 'unavailable') return SPECTRUM[0].hex;
  if (status.kind === 'unrestricted') return SPECTRUM[SPECTRUM.length - 1].hex;

  const minutes = status.minutesRemaining;
  for (let i = SPECTRUM.length - 1; i >= 0; i--) {
    if (minutes >= SPECTRUM[i].minutes) {
      // Interpolate between this anchor and the next
      const lo = SPECTRUM[i];
      const hi = SPECTRUM[i + 1] ?? lo;
      if (lo === hi) return lo.hex;
      const t = (minutes - lo.minutes) / (hi.minutes - lo.minutes);
      return lerpHex(lo.hex, hi.hex, Math.min(t, 1));
    }
  }
  return SPECTRUM[0].hex;
}

export function computeStatus(segment: StreetSegment, at: Date): ParkingStatus {
  const now = at.getTime();

  // Check for active permanent blocks first
  const permanentBlock = segment.restrictions.find(
    r => (r.kind === 'no_parking' || r.kind === 'handicapped') && r.startsAt === null
  );
  if (permanentBlock) return { kind: 'unavailable' };

  // Check for active time-bounded restrictions
  const activeRestriction = segment.restrictions.find(r => {
    if (!r.startsAt || !r.endsAt) return false;
    return new Date(r.startsAt).getTime() <= now && new Date(r.endsAt).getTime() > now;
  });
  if (activeRestriction) return { kind: 'unavailable' };

  // Find soonest upcoming restriction
  const upcoming = segment.restrictions
    .filter(r => r.startsAt && new Date(r.startsAt).getTime() > now)
    .sort((a, b) => new Date(a.startsAt!).getTime() - new Date(b.startsAt!).getTime());

  if (upcoming.length === 0) return { kind: 'unrestricted' };

  const minutesRemaining = (new Date(upcoming[0].startsAt!).getTime() - now) / 60_000;
  return { kind: 'available', minutesRemaining };
}

function lerpHex(a: string, b: string, t: number): string {
  const ar = parseInt(a.slice(1, 3), 16);
  const ag = parseInt(a.slice(3, 5), 16);
  const ab = parseInt(a.slice(5, 7), 16);
  const br = parseInt(b.slice(1, 3), 16);
  const bg = parseInt(b.slice(3, 5), 16);
  const bb = parseInt(b.slice(5, 7), 16);
  const r = Math.round(ar + (br - ar) * t).toString(16).padStart(2, '0');
  const g = Math.round(ag + (bg - ag) * t).toString(16).padStart(2, '0');
  const bh = Math.round(ab + (bb - ab) * t).toString(16).padStart(2, '0');
  return `#${r}${g}${bh}`;
}
