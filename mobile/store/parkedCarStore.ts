import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { MMKV } from 'react-native-mmkv';
import type { StreetSegment } from '../types/parking';

const storage = new MMKV({ id: 'parked-car-store' });

export interface ParkedCar {
  segmentId: string;
  streetName: string;
  side: string;
  coords: { latitude: number; longitude: number };
  parkedAt: string; // ISO
  nextRestriction: string | null; // ISO — null means no upcoming restriction
}

interface ParkedCarState {
  parkedCar: ParkedCar | null;
  setPark: (car: ParkedCar) => void;
  clearPark: () => void;
}

export const useParkedCarStore = create<ParkedCarState>()(
  persist(
    (set) => ({
      parkedCar: null,
      setPark: (car) => set({ parkedCar: car }),
      clearPark: () => set({ parkedCar: null }),
    }),
    {
      name: 'parked-car',
      storage: createJSONStorage(() => ({
        getItem: (key) => storage.getString(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: (key) => storage.delete(key),
      })),
    }
  )
);

/** Format time remaining until a restriction in human-readable form */
export function formatTimeUntil(isoDate: string | null): string {
  if (!isoDate) return 'No upcoming restrictions';
  const ms = new Date(isoDate).getTime() - Date.now();
  if (ms <= 0) return 'Restriction active now';
  const totalMins = Math.floor(ms / 60000);
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

/** Find the next restriction ISO timestamp for a segment at a given time */
export function computeNextRestriction(
  restrictions: StreetSegment['restrictions'],
  from: Date = new Date()
): string | null {
  const upcoming = restrictions
    .filter(r => r.startsAt && new Date(r.startsAt).getTime() > from.getTime())
    .sort((a, b) => new Date(a.startsAt!).getTime() - new Date(b.startsAt!).getTime());
  return upcoming[0]?.startsAt ?? null;
}
