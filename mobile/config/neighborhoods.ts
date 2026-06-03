export type NeighborhoodId =
  | 'beacon_hill'
  | 'north_end'
  | 'south_end'
  | 'back_bay'
  | 'fenway'
  | 'south_boston'
  | 'charlestown'
  | 'east_boston'
  | 'jamaica_plain'
  | 'roxbury'
  | 'dorchester';

export interface NeighborhoodConfig {
  id: NeighborhoodId;
  label: string;
  // Bounding box [west, south, east, north] — for initial viewport
  bounds: [number, number, number, number];
}

export const NEIGHBORHOODS: Record<NeighborhoodId, NeighborhoodConfig> = {
  beacon_hill: {
    id: 'beacon_hill',
    label: 'Beacon Hill',
    bounds: [-71.0694, 42.3574, -71.0575, 42.3635],
  },
  north_end: {
    id: 'north_end',
    label: 'North End',
    bounds: [-71.0578, 42.3633, -71.0488, 42.3688],
  },
  south_end: {
    id: 'south_end',
    label: 'South End',
    bounds: [-71.0825, 42.3375, -71.0644, 42.3508],
  },
  back_bay: {
    id: 'back_bay',
    label: 'Back Bay',
    bounds: [-71.0997, 42.3474, -71.0738, 42.3553],
  },
  fenway: {
    id: 'fenway',
    label: 'Fenway',
    bounds: [-71.1063, 42.3395, -71.0899, 42.3476],
  },
  south_boston: {
    id: 'south_boston',
    label: 'South Boston',
    bounds: [-71.0502, 42.3271, -71.0192, 42.3411],
  },
  charlestown: {
    id: 'charlestown',
    label: 'Charlestown',
    bounds: [-71.0684, 42.3733, -71.0482, 42.3838],
  },
  east_boston: {
    id: 'east_boston',
    label: 'East Boston',
    bounds: [-71.0388, 42.3644, -71.0068, 42.3877],
  },
  jamaica_plain: {
    id: 'jamaica_plain',
    label: 'Jamaica Plain',
    bounds: [-71.1337, 42.2998, -71.0999, 42.3261],
  },
  roxbury: {
    id: 'roxbury',
    label: 'Roxbury',
    bounds: [-71.1075, 42.3127, -71.0744, 42.3357],
  },
  dorchester: {
    id: 'dorchester',
    label: 'Dorchester',
    bounds: [-71.0799, 42.2802, -71.0384, 42.3218],
  },
};

// Only these neighborhoods have data bundled + enabled in the app.
// Add to this list when data is prepared for a new neighborhood.
export const ACTIVE_NEIGHBORHOODS: NeighborhoodId[] = ['beacon_hill'];
