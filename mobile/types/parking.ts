import type { NeighborhoodId } from '../config/neighborhoods';

export type StreetSide = 'N' | 'S' | 'E' | 'W' | 'NE' | 'NW' | 'SE' | 'SW';

export type RestrictionKind =
  | 'sweep'           // street sweeping window
  | 'occupancy'       // street occupancy permit (construction, moving, etc.)
  | 'meter'           // metered spot — caps duration at posted limit
  | 'no_parking'      // permanent no parking (fire hydrant, bus stop, loading zone, etc.)
  | 'resident_only'   // resident permit required; non-residents face posted time limit
  | 'visitor'         // visitor spots — time-limited for everyone including residents
  | 'handicapped';    // HC placard/plate required

export interface Restriction {
  kind: RestrictionKind;
  // For time-bounded restrictions (sweep, occupancy, meter, visitor, resident_only)
  // null = permanent (no_parking, handicapped overlay)
  startsAt: string | null;  // ISO 8601
  endsAt: string | null;    // ISO 8601
  // Human-readable label for the detail sheet
  label: string;
  // For sweep restrictions: human-readable recurrence summary for grouping in the sheet
  // e.g. "Mon · weeks 1,3,5 · 8:00–12:00"
  recurrenceSummary?: string;
  // Groups all instances from the same sweep rule for dedup in the detail sheet
  ruleKey?: string;
  // For occupancy permits
  permitId?: string;
}

export interface StreetSegment {
  id: string;               // SAM segment ID
  streetName: string;
  side: StreetSide;
  neighborhood: NeighborhoodId;
  // GeoJSON LineString coordinates [[lng, lat], ...]
  coordinates: [number, number][];
  restrictions: Restriction[];
  // Derived at render time from restrictions + current clock
  minutesUntilRestriction?: number;  // null = permanently blocked
}

// What the color spectrum is keyed off of
export type ParkingStatus =
  | { kind: 'unavailable' }            // active restriction right now
  | { kind: 'available'; minutesRemaining: number }  // time until next restriction
  | { kind: 'unrestricted' };          // no upcoming restrictions in foreseeable window
