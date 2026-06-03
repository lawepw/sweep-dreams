import { useMemo, useRef, useEffect, useState } from 'react';
import { StyleSheet, Pressable, Text, View } from 'react-native';
import MapLibreGL, { type MapViewRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useQuery } from '@tanstack/react-query';
import { useMapStore } from '../store/mapStore';
import { useParkedCarStore, computeNextRestriction } from '../store/parkedCarStore';
import { computeStatus, statusColor } from '../lib/parkingStatus';
import { fetchOccupancyPermits, permitToRestriction } from '../lib/api';
import { snapToSegment } from '../lib/snapToSegment';
import { scheduleParkNotification, requestNotificationPermission } from '../lib/notifications';
import { NEIGHBORHOODS } from '../config/neighborhoods';
import type { StreetSegment } from '../types/parking';

const SWEEP_SCHEDULE = require('../assets/sweep-schedule.beacon_hill.json');
const STREET_SEGMENTS = require('../assets/street-segments.beacon_hill.json');
const NEIGHBORHOOD_BOUNDARY = require('../assets/neighborhood-beacon_hill.json');
const OSM_PARKING = require('../assets/osm-parking.beacon_hill.json') as OsmParkingWay[];
const PARKING_OVERRIDES: { overrides: Array<{ name: string; leftParking: string | null; rightParking: string | null }> } =
  require('../assets/parking-overrides.beacon_hill.json');
const OSAP_SPACES: Array<{ streetName: string; numSpaces: number; coordinates: [number, number] }> =
  require('../assets/osap.beacon_hill.json');

interface OsmParkingWay {
  osmId: number;
  name: string | null;
  leftParking: 'no' | 'lane' | 'ticket' | null;
  rightParking: 'no' | 'lane' | 'ticket' | null;
  coords: [number, number][];
}

// OpenFreeMap positron style — free, no key needed
const BASE_STYLE = 'https://tiles.openfreemap.org/styles/positron';

// Lateral offset in degrees (~3m) for the two sides of each street
const OFFSET_DEG = 0.00003;

export function ParkingMap() {
  const mapRef = useRef<MapViewRef>(null);
  const { activeNeighborhood, effectiveTime, setSelectedSegment, minParkingHours } = useMapStore();
  const { setPark } = useParkedCarStore();
  const neighborhood = NEIGHBORHOODS[activeNeighborhood];
  const [locationGranted, setLocationGranted] = useState(false);

  useEffect(() => {
    Location.requestForegroundPermissionsAsync().then(({ status }) => {
      setLocationGranted(status === 'granted');
    });
  }, []);

  const { data: permits = [] } = useQuery({
    queryKey: ['permits', activeNeighborhood],
    queryFn: () => fetchOccupancyPermits(activeNeighborhood),
  });

  const segments: StreetSegment[] = useMemo(() => {
    return buildSegments(STREET_SEGMENTS, SWEEP_SCHEDULE, permits, OSM_PARKING, OSAP_SPACES);
  }, [permits]);

  // Merge SAM segments of the same street into continuous polylines for smooth rendering
  const mergedSegments = useMemo(() => mergeSegmentsByStreet(segments), [segments]);

  // Each segment becomes two features (left side / right side), offset from centerline
  const overlayGeoJSON = useMemo(() => {
    const now = effectiveTime();
    const features: any[] = [];

    for (const seg of mergedSegments) {
      if (seg.coordinates.length < 2) continue;

      // Normalize sweep side labels to Even/Odd
      // "Residential", "Boston Common", "" → shown on both offset lines
      // OSM parking: left offset = Even side, right offset = Odd side
      const sides = ['Even', 'Odd'] as const;
      for (const side of sides) {
        const osmSide = side === 'Even' ? 'left' : 'right';

        // Build base restrictions filtered to this side
        const sideRestrictions = seg.restrictions.filter(r => {
          const rs = (r as any).side ?? '';
          if (!rs || rs === 'Both') return true;
          if (rs === 'Even' || rs === 'Residential') return side === 'Even';
          if (rs === 'Odd' || rs === 'Boston Common') return side === 'Odd';
          return true;
        });

        // Add OSM no-parking as a permanent restriction if this side is blocked
        const osmParking = (seg as any).osmParking;
        if (osmParking?.[osmSide] === 'no') {
          sideRestrictions.push({
            kind: 'no_parking',
            startsAt: null,
            endsAt: null,
            label: 'No parking (OSM)',
            ruleKey: `no_parking-${seg.id}-${side}`,
          } as any);
        }

        const sideSeg: StreetSegment = {
          ...seg,
          id: `${seg.id}-${side}`,
          restrictions: sideRestrictions,
        };

        // Don't render permanently blocked sides at all
        const isPermanentBlock = sideSeg.restrictions.some(
          r => r.kind === 'no_parking' && r.startsAt === null
        );
        if (isPermanentBlock) continue;

        const status = computeStatus(sideSeg, now);
        const color = statusColor(status);
        const isHC = sideSeg.restrictions.some(r => r.kind === 'handicapped');

        // Offset left for Even (left of direction of travel), right for Odd
        const direction = side === 'Even' ? 1 : -1;
        const offsetCoords = offsetLineString(seg.coordinates, OFFSET_DEG * direction);

        // Apply duration filter — dim segments that don't meet the minimum
        const meetsFilter = minParkingHours === null ||
          (status.kind === 'available' && status.minutesRemaining >= minParkingHours * 60) ||
          status.kind === 'unrestricted';
        const opacity = meetsFilter ? 1 : 0.15;

        features.push({
          type: 'Feature',
          id: sideSeg.id,
          geometry: { type: 'LineString', coordinates: offsetCoords },
          properties: {
            segmentId: seg.id,
            side,
            color,
            isHC,
            opacity,
            minutesRemaining: status.kind === 'available' ? status.minutesRemaining : null,
          },
        });
      }
    }

    return { type: 'FeatureCollection' as const, features };
  }, [segments, effectiveTime()]);

  const initialBounds = neighborhood.bounds;

  async function handleParkHere() {
    if (!locationGranted) {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      setLocationGranted(true);
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    const snapped = snapToSegment(loc.coords.latitude, loc.coords.longitude, mergedSegments);
    if (!snapped) return;

    const { segment, side } = snapped;
    const sideRestrictions = segment.restrictions.filter(r => {
      const rs = (r as any).side ?? '';
      if (!rs || rs === 'Both') return true;
      if (rs === 'Even' || rs === 'Residential') return side === 'Even';
      if (rs === 'Odd' || rs === 'Boston Common') return side === 'Odd';
      return true;
    });

    const nextRestriction = computeNextRestriction(sideRestrictions as any);
    const parkedCar = {
      segmentId: segment.id,
      streetName: segment.streetName,
      side,
      coords: { latitude: loc.coords.latitude, longitude: loc.coords.longitude },
      parkedAt: new Date().toISOString(),
      nextRestriction,
    };
    setPark(parkedCar);
    const granted = await requestNotificationPermission();
    if (granted) await scheduleParkNotification(parkedCar);
  }

  return (
    <View style={styles.map}>
    <MapLibreGL.MapView
      ref={mapRef}
      style={styles.map}
      mapStyle={BASE_STYLE}
      logoEnabled={false}
    >
      <MapLibreGL.Camera
        bounds={{
          ne: [initialBounds[2], initialBounds[3]],
          sw: [initialBounds[0], initialBounds[1]],
          paddingTop: 20,
          paddingBottom: 120,
          paddingLeft: 20,
          paddingRight: 20,
        }}
        minZoomLevel={14}
        animationMode="moveTo"
      />
      {locationGranted && (
        <MapLibreGL.UserLocation visible animated />
      )}

      {/* Neighborhood boundary outline */}
      <MapLibreGL.ShapeSource id="neighborhood-boundary" shape={NEIGHBORHOOD_BOUNDARY}>
        <MapLibreGL.LineLayer
          id="neighborhood-outline"
          style={{ lineColor: '#888', lineWidth: 1.5, lineDasharray: [4, 3] }}
        />
      </MapLibreGL.ShapeSource>

      {/* Parking status overlay — two offset lines per street */}
      <MapLibreGL.ShapeSource
        id="parking-segments"
        shape={overlayGeoJSON}
        onPress={(e) => {
          const feature = e.features[0];
          if (!feature) return;
          const { segmentId, side } = feature.properties ?? {};
          const seg = mergedSegments.find(s => s.id === segmentId);
          if (seg) setSelectedSegment({ segment: seg, side: side as 'Even' | 'Odd' });
        }}
      >
        <MapLibreGL.LineLayer
          id="parking-color"
          style={{
            lineColor: ['get', 'color'],
            lineWidth: 5,
            lineOpacity: ['get', 'opacity'],
            lineCap: 'round',
            lineJoin: 'round',
          }}
        />
        <MapLibreGL.LineLayer
          id="parking-hc-hatch"
          filter={['==', ['get', 'isHC'], true]}
          style={{
            lineColor: '#FFFFFF',
            lineWidth: 2.5,
            lineDasharray: [2, 4],
            lineCap: 'butt',
          }}
          aboveLayerID="parking-color"
        />
      </MapLibreGL.ShapeSource>
    </MapLibreGL.MapView>

    <Pressable style={styles.parkBtn} onPress={handleParkHere}>
      <Text style={styles.parkBtnIcon}>🅿</Text>
      <Text style={styles.parkBtnText}>I parked here</Text>
    </Pressable>
    </View>
  );
}

// Offset a LineString laterally by `offsetDeg` degrees (positive = left, negative = right)
function offsetLineString(coords: [number, number][], offsetDeg: number): [number, number][] {
  return coords.map((pt, i) => {
    const prev = coords[i - 1] ?? coords[i];
    const next = coords[i + 1] ?? coords[i];
    // Direction vector along the line
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    // Perpendicular (rotated 90° left)
    const px = -dy / len;
    const py = dx / len;
    return [pt[0] + px * offsetDeg, pt[1] + py * offsetDeg];
  });
}

// Normalize a street name to a bare root for fuzzy matching
// "Joy Street" → "joy", "Mount Vernon ST" → "mount vernon", "Mt Vernon" → "mount vernon"
function bareStreetName(name: string): string {
  return name.toLowerCase()
    .replace(/\bmt\b/g, 'mount')
    .replace(/\b(street|place|avenue|way|road|lane|court|square|terrace|boulevard)\b/g, '')
    .replace(/\b(st|pl|ave|rd|ln|ct|sq|ter|blvd)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Find parking lane info for a street: OSM first, then manual overrides
function findOsmParking(streetName: string, midCoord: [number, number], osmWays: OsmParkingWay[]) {
  const bare = bareStreetName(streetName);
  const candidates = osmWays.filter(w => w.name && bareStreetName(w.name) === bare);

  if (candidates.length > 0) {
    let best = candidates[0];
    let bestDist = Infinity;
    for (const w of candidates) {
      const mid = w.coords[Math.floor(w.coords.length / 2)];
      const d = Math.hypot(mid[0] - midCoord[0], mid[1] - midCoord[1]);
      if (d < bestDist) { bestDist = d; best = w; }
    }
    if (bestDist < 0.002) return best;
  }

  // Fall back to manual overrides for streets not yet tagged in OSM
  const override = PARKING_OVERRIDES.overrides.find(
    o => bareStreetName(o.name) === bare
  );
  if (override) {
    return {
      osmId: -1,
      name: streetName,
      leftParking: override.leftParking as any,
      rightParking: override.rightParking as any,
      coords: [midCoord],
    };
  }

  return null;
}

// Merge SAM segments of the same street+osmParking into continuous polylines.
// Segments are connected end-to-end when an endpoint of one is within ~5m of an endpoint of another.
// This produces smooth parallel lines at intersections instead of choppy per-segment offsets.
function mergeSegmentsByStreet(segments: StreetSegment[]): StreetSegment[] {
  const SNAP_DIST = 0.00005; // ~5m

  // Group by street name + osmParking signature (different OSM parking = different visual treatment)
  const groups = new Map<string, StreetSegment[]>();
  for (const seg of segments) {
    const osm = (seg as any).osmParking;
    const key = `${seg.streetName}||${osm?.left ?? ''}||${osm?.right ?? ''}`;
    const g = groups.get(key) ?? [];
    g.push(seg);
    groups.set(key, g);
  }

  const merged: StreetSegment[] = [];

  for (const [, group] of groups) {
    if (group.length === 1) { merged.push(group[0]); continue; }

    // Chain segments end-to-end greedily
    const used = new Set<string>();
    const chains: StreetSegment[][] = [];

    for (const start of group) {
      if (used.has(start.id)) continue;
      const chain = [start];
      used.add(start.id);

      let extended = true;
      while (extended) {
        extended = false;
        const tail = chain[chain.length - 1].coordinates;
        const tailEnd = tail[tail.length - 1];
        for (const seg of group) {
          if (used.has(seg.id)) continue;
          const c = seg.coordinates;
          const headDist = Math.hypot(c[0][0] - tailEnd[0], c[0][1] - tailEnd[1]);
          const tailDist = Math.hypot(c[c.length-1][0] - tailEnd[0], c[c.length-1][1] - tailEnd[1]);
          if (headDist < SNAP_DIST) {
            chain.push(seg);
            used.add(seg.id);
            extended = true;
            break;
          } else if (tailDist < SNAP_DIST) {
            // Reverse the segment coords to connect
            const reversed = { ...seg, coordinates: [...seg.coordinates].reverse() as [number,number][] };
            chain.push(reversed);
            used.add(seg.id);
            extended = true;
            break;
          }
        }
      }
      chains.push(chain);
    }

    // Flatten each chain into a single merged segment
    for (const chain of chains) {
      if (chain.length === 1) { merged.push(chain[0]); continue; }
      const allCoords: [number, number][] = [];
      for (let i = 0; i < chain.length; i++) {
        const coords = chain[i].coordinates;
        // Skip duplicate endpoint when chaining
        allCoords.push(...(i === 0 ? coords : coords.slice(1)));
      }
      // Use the first segment's metadata, merge restrictions from all
      const allRestrictions = chain.flatMap(s => s.restrictions);
      const seen = new Set<string>();
      const dedupedRestrictions = allRestrictions.filter(r => {
        const k = (r as any).ruleKey ?? `${r.kind}-${r.startsAt}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      merged.push({
        ...chain[0],
        id: `merged-${chain[0].id}`,
        coordinates: allCoords,
        restrictions: dedupedRestrictions,
      } as any);
    }
  }

  return merged;
}

// Expand sweep CSV abbreviations to full words to match OSM names.
// "Mt Vernon St" → "Mount Vernon Street", "West Cedar St" → "West Cedar Street"
const ABBREV_EXPAND: Record<string, string> = {
  'St': 'Street', 'Pl': 'Place', 'Ave': 'Avenue', 'Rd': 'Road',
  'Ln': 'Lane', 'Ct': 'Court', 'Sq': 'Square', 'Blvd': 'Boulevard',
  'Mt': 'Mount', 'Dr': 'Drive', 'Ter': 'Terrace',
};

function expandSweepName(name: string): string {
  return name.split(' ').map(w => ABBREV_EXPAND[w] ?? w).join(' ');
}

function buildSegments(segmentsGeoJSON: any, sweepSchedule: any[], permits: any[], osmWays: OsmParkingWay[], osapSpaces: typeof OSAP_SPACES): StreetSegment[] {
  return segmentsGeoJSON.features.map((feature: any, idx: number) => {
    // OSM format: properties.name is the full street name, geometry.coordinates is already [[lng,lat],...]
    const streetName = feature.properties.name as string;
    const segId = String(feature.properties.osmId ?? idx);
    const coordinates = feature.geometry.coordinates as [number, number][];

    // Match sweep records: expand abbreviations in sweep name, compare to OSM full name
    const sweepRecords = sweepSchedule.filter(r =>
      expandSweepName(r.st_name).toLowerCase() === streetName.toLowerCase()
    );

    // HC spaces: snap OSAP points to nearest segment by street name + proximity
    const hcOnThisSegment = osapSpaces.some(sp => {
      if (sp.streetName.toLowerCase() !== streetName.toLowerCase()) return false;
      // Check if the HC point is close to this segment's midpoint
      const mid = coordinates[Math.floor(coordinates.length / 2)];
      return mid && Math.hypot(sp.coordinates[0] - mid[0], sp.coordinates[1] - mid[1]) < 0.001;
    });

    const restrictions = [
      ...sweepRecordsToRestrictions(sweepRecords),
      ...permits
        .filter(p => expandSweepName(p.streetName ?? '').toLowerCase() === streetName.toLowerCase())
        .map(permitToRestriction),
      ...(hcOnThisSegment ? [{
        kind: 'handicapped' as const,
        startsAt: null,
        endsAt: null,
        label: 'Handicapped parking space(s)',
        ruleKey: `hc-${segId}`,
      }] : []),
    ];

    // OSM parking lane data — matched by name (both already in OSM full-name format)
    const mid = coordinates[Math.floor(coordinates.length / 2)] ?? coordinates[0];
    const osmParking = findOsmParking(streetName, mid, osmWays);

    return {
      id: segId, streetName, side: 'Both', neighborhood: 'beacon_hill',
      coordinates, restrictions,
      osmParking: osmParking ? { left: osmParking.leftParking, right: osmParking.rightParking } : null,
    } as any;
  }).filter((seg: any) => seg.coordinates.length >= 2);
}

function sweepRecordsToRestrictions(records: any[]) {
  const restrictions: any[] = [];
  const now = new Date();

  for (const r of records) {
    const days: number[] = [];
    DAY_NAMES.forEach((d, i) => { if (r[d] === 't') days.push(i); });
    const weekFlags = [r.week_1, r.week_2, r.week_3, r.week_4, r.week_5];
    const activeWeeks = [1,2,3,4,5].filter((_,i) => weekFlags[i] === 't');

    // Build human-readable recurrence summary
    const dayStr = days.map(d => DAY_SHORT[DAY_NAMES[d]]).join('/');
    const weekStr = activeWeeks.length === 5 ? 'every week' : `wks ${activeWeeks.join(',')}`;
    const timeStr = `${r.start_time}–${r.end_time}`;
    const sideStr = r.side ? ` · ${r.side} side` : '';
    const recurrenceSummary = `${dayStr} · ${weekStr} · ${timeStr}${sideStr}`;
    const ruleKey = `${r.main_id ?? r.st_name}-${r.side}-${dayStr}-${weekStr}`;

    for (let weekOffset = -1; weekOffset <= 3; weekOffset++) {
      for (const dayOfWeek of days) {
        const date = new Date(now);
        date.setDate(now.getDate() - now.getDay() + dayOfWeek + weekOffset * 7);
        const weekOfMonth = Math.ceil(date.getDate() / 7);
        if (weekFlags[weekOfMonth - 1] !== 't') continue;

        const [startH, startM] = (r.start_time ?? '00:00').split(':').map(Number);
        const [endH, endM] = (r.end_time ?? '00:00').split(':').map(Number);

        const starts = new Date(date);
        starts.setHours(startH, startM, 0, 0);
        const ends = new Date(date);
        ends.setHours(endH, endM, 0, 0);

        restrictions.push({
          kind: 'sweep',
          side: r.side,
          startsAt: starts.toISOString(),
          endsAt: ends.toISOString(),
          label: recurrenceSummary,
          recurrenceSummary,
          ruleKey,
        });
      }
    }
  }
  return restrictions;
}

const DAY_NAMES = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const DAY_SHORT: Record<string,string> = {
  sunday:'Sun', monday:'Mon', tuesday:'Tue', wednesday:'Wed',
  thursday:'Thu', friday:'Fri', saturday:'Sat'
};


const styles = StyleSheet.create({
  map: { flex: 1 },
  parkBtn: {
    position: 'absolute',
    bottom: 140,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(20,20,20,0.92)',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#2ECC71',
  },
  parkBtnIcon: { fontSize: 18 },
  parkBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
});
