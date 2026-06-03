import type { StreetSegment } from '../types/parking';

/**
 * Snap a GPS coordinate to the nearest street segment.
 * Returns the closest segment and the matched side (Even/Odd)
 * based on which offset line is geometrically nearer.
 */
export function snapToSegment(
  latitude: number,
  longitude: number,
  segments: StreetSegment[]
): { segment: StreetSegment; side: 'Even' | 'Odd' } | null {
  let best: StreetSegment | null = null;
  let bestDist = Infinity;
  let bestT = 0; // parameter along the segment (0..1)

  for (const seg of segments) {
    const { dist, t } = distToPolyline(longitude, latitude, seg.coordinates);
    if (dist < bestDist) {
      bestDist = dist;
      best = seg;
      bestT = t;
    }
  }

  if (!best || bestDist > 0.0003) return null; // ~30m threshold

  // Determine side: compute perpendicular direction at nearest point,
  // check which side of the centerline the GPS falls on
  const side = getSide(longitude, latitude, best.coordinates, bestT);
  return { segment: best, side };
}

function distToPolyline(
  lng: number,
  lat: number,
  coords: [number, number][]
): { dist: number; t: number } {
  let minDist = Infinity;
  let minT = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const [x1, y1] = coords[i];
    const [x2, y2] = coords[i + 1];
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((lng - x1) * dx + (lat - y1) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + t * dx - lng;
    const py = y1 + t * dy - lat;
    const d = Math.sqrt(px * px + py * py);
    if (d < minDist) { minDist = d; minT = (i + t) / (coords.length - 1); }
  }

  return { dist: minDist, t: minT };
}

function getSide(
  lng: number,
  lat: number,
  coords: [number, number][],
  t: number
): 'Even' | 'Odd' {
  // Find the segment index from t
  const idx = Math.min(Math.floor(t * (coords.length - 1)), coords.length - 2);
  const [x1, y1] = coords[idx];
  const [x2, y2] = coords[idx + 1];
  // Direction vector
  const dx = x2 - x1, dy = y2 - y1;
  // Cross product: positive = left of direction = Even offset
  const cross = (lng - x1) * dy - (lat - y1) * dx;
  return cross >= 0 ? 'Even' : 'Odd';
}
