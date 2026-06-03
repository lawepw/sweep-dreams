import type { NeighborhoodId } from '../config/neighborhoods';
import type { Restriction } from '../types/parking';

const WORKER_BASE = process.env.EXPO_PUBLIC_WORKER_URL ?? 'https://api.sweepdreams.workers.dev';

export interface OccupancyPermit {
  permitId: string;
  streetName: string;
  side: string;
  neighborhood: NeighborhoodId;
  startsAt: string;
  endsAt: string;
  label: string;
}

export async function fetchOccupancyPermits(
  neighborhood: NeighborhoodId
): Promise<OccupancyPermit[]> {
  const res = await fetch(`${WORKER_BASE}/permits?neighborhood=${neighborhood}`);
  if (!res.ok) throw new Error(`Permits fetch failed: ${res.status}`);
  return res.json();
}

// Converts a raw OccupancyPermit into a Restriction for merging into segment data
export function permitToRestriction(permit: OccupancyPermit): Restriction {
  return {
    kind: 'occupancy',
    startsAt: permit.startsAt,
    endsAt: permit.endsAt,
    label: permit.label,
    permitId: permit.permitId,
  };
}
