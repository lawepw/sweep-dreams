import { StyleSheet, Text, View, ScrollView, Pressable } from 'react-native';
import { useMapStore } from '../store/mapStore';
import type { Restriction } from '../types/parking';

function deduplicateRestrictions(restrictions: Restriction[]): Restriction[] {
  const seen = new Set<string>();
  return restrictions.filter(r => {
    // For sweep restrictions, deduplicate by ruleKey (same recurring rule)
    const key = (r as any).ruleKey ?? `${r.kind}-${r.startsAt}-${r.endsAt}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
import { computeStatus, statusColor } from '../lib/parkingStatus';

const KIND_LABEL: Record<string, string> = {
  sweep: 'Street sweeping',
  occupancy: 'Occupancy permit',
  meter: 'Metered',
  no_parking: 'No parking',
  resident_only: 'Resident only',
  visitor: 'Visitor parking',
  handicapped: 'Handicapped only',
};

const KIND_ICON: Record<string, string> = {
  sweep: '🧹',
  occupancy: '🚧',
  meter: '🅿️',
  no_parking: '🚫',
  resident_only: 'Ⓡ',
  visitor: '👤',
  handicapped: '♿',
};

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d}d ${h % 24}h`;
  return `${h}h`;
}

function RestrictionRow({ r }: { r: Restriction }) {
  const icon = KIND_ICON[r.kind] ?? '•';
  const kindLabel = KIND_LABEL[r.kind] ?? r.kind;
  return (
    <View style={styles.restrictionRow}>
      <Text style={styles.restrictionIcon}>{icon}</Text>
      <View style={styles.restrictionText}>
        <Text style={styles.restrictionKind}>{kindLabel}</Text>
        <Text style={styles.restrictionLabel}>{r.label}</Text>
      </View>
    </View>
  );
}

export function SegmentSheet() {
  const { selectedSegment, setSelectedSegment, effectiveTime } = useMapStore();

  if (!selectedSegment) return null;

  const { segment, side } = selectedSegment;

  // Filter restrictions to the tapped side
  const sideRestrictions = segment.restrictions.filter(r => {
    const rs = (r as any).side ?? '';
    if (!rs || rs === 'Both') return true;
    if (rs === 'Even' || rs === 'Residential') return side === 'Even';
    if (rs === 'Odd' || rs === 'Boston Common') return side === 'Odd';
    return true;
  });

  // Build a side-only segment for status computation
  const sideSeg = { ...segment, restrictions: sideRestrictions };
  const status = computeStatus(sideSeg, effectiveTime());
  const color = statusColor(status);

  const statusText =
    status.kind === 'unavailable'
      ? 'No parking now'
      : status.kind === 'unrestricted'
      ? 'Park freely — no upcoming restrictions'
      : `~${formatDuration(status.minutesRemaining)} until next restriction`;

  const isHC = sideRestrictions.some(r => r.kind === 'handicapped');
  const sideLabel = side === 'Even' ? 'Even (left) side' : 'Odd (right) side';

  return (
    <View style={styles.sheet}>
      <Pressable style={styles.closeBtn} onPress={() => setSelectedSegment(null)}>
        <Text style={styles.closeBtnText}>✕</Text>
      </Pressable>

      <View style={[styles.colorBar, { backgroundColor: color }]} />

      <Text style={styles.streetName}>
        {segment.streetName}
        {isHC ? '  ♿' : ''}
      </Text>
      <Text style={styles.sideLabel}>{sideLabel}</Text>
      <Text style={[styles.statusText, { color }]}>{statusText}</Text>

      <Text style={styles.restrictionsHeader}>Restrictions</Text>
      <ScrollView style={styles.restrictionsList} showsVerticalScrollIndicator={false}>
        {sideRestrictions.length === 0 ? (
          <Text style={styles.noRestrictions}>No restrictions for this side.</Text>
        ) : (
          deduplicateRestrictions(sideRestrictions).map((r, i) => (
            <RestrictionRow key={i} r={r} />
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    bottom: 100,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(20,20,20,0.95)',
    borderRadius: 16,
    padding: 16,
    maxHeight: 340,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 14,
    zIndex: 1,
  },
  closeBtnText: {
    color: '#AAA',
    fontSize: 18,
  },
  colorBar: {
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
    width: 40,
  },
  streetName: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  sideLabel: {
    color: '#AAA',
    fontSize: 13,
    marginTop: 2,
    marginBottom: 8,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 14,
  },
  restrictionsHeader: {
    color: '#888',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  restrictionsList: {
    maxHeight: 160,
  },
  restrictionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  restrictionIcon: {
    fontSize: 16,
    marginRight: 10,
    marginTop: 1,
  },
  restrictionText: {
    flex: 1,
  },
  restrictionKind: {
    color: '#DDD',
    fontSize: 13,
    fontWeight: '600',
  },
  restrictionLabel: {
    color: '#999',
    fontSize: 12,
    marginTop: 1,
  },
  noRestrictions: {
    color: '#666',
    fontSize: 13,
  },
});
