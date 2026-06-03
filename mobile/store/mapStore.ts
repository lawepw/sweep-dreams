import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { MMKV } from 'react-native-mmkv';
import type { NeighborhoodId } from '../config/neighborhoods';
import type { StreetSegment } from '../types/parking';
import { ACTIVE_NEIGHBORHOODS } from '../config/neighborhoods';

const storage = new MMKV({ id: 'sweep-dreams-store' });

interface MapState {
  activeNeighborhood: NeighborhoodId;
  setActiveNeighborhood: (n: NeighborhoodId) => void;

  // Time scrubber — offset in minutes from now (0 = live)
  timeOffsetMinutes: number;
  setTimeOffsetMinutes: (offset: number) => void;
  effectiveTime: () => Date;

  selectedSegment: { segment: StreetSegment; side: 'Even' | 'Odd' } | null;
  setSelectedSegment: (s: { segment: StreetSegment; side: 'Even' | 'Odd' } | null) => void;

  // Duration filter: null = no filter, number = minimum hours required
  minParkingHours: number | null;
  setMinParkingHours: (h: number | null) => void;
}

export const useMapStore = create<MapState>()(
  persist(
    (set, get) => ({
      activeNeighborhood: ACTIVE_NEIGHBORHOODS[0],
      setActiveNeighborhood: (n) => set({ activeNeighborhood: n }),

      timeOffsetMinutes: 0,
      setTimeOffsetMinutes: (offset) => set({ timeOffsetMinutes: offset }),
      effectiveTime: () => {
        const offset = get().timeOffsetMinutes;
        return new Date(Date.now() + offset * 60_000);
      },

      selectedSegment: null,
      setSelectedSegment: (s) => set({ selectedSegment: s }),

      minParkingHours: null,
      setMinParkingHours: (h) => set({ minParkingHours: h }),
    }),
    {
      name: 'map-store',
      storage: createJSONStorage(() => ({
        getItem: (key) => storage.getString(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: (key) => storage.delete(key),
      })),
      partialize: (state) => ({
        activeNeighborhood: state.activeNeighborhood,
        minParkingHours: state.minParkingHours,
      }),
    }
  )
);
