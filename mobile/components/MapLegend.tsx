import { useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';

const SWATCHES = [
  { color: '#1A8A4A', label: '7–14+ days' },
  { color: '#2ECC71', label: '2–7 days'   },
  { color: '#ADFF2F', label: '12h–2 days' },
  { color: '#F1C40F', label: '4–12 hrs'   },
  { color: '#E67E22', label: '1–4 hrs'    },
  { color: '#C0392B', label: 'Restricted' },
];

export function MapLegend() {
  const [expanded, setExpanded] = useState(false);

  return (
    <Pressable style={styles.container} onPress={() => setExpanded(e => !e)}>
      {expanded ? (
        <View style={styles.expanded}>
          <Text style={styles.title}>Time until restriction</Text>
          {SWATCHES.map(s => (
            <View key={s.color} style={styles.row}>
              <View style={[styles.swatch, { backgroundColor: s.color }]} />
              <Text style={styles.swatchLabel}>{s.label}</Text>
            </View>
          ))}
          <View style={styles.row}>
            <View style={styles.swatchHC}>
              <View style={styles.swatchHCLine} />
            </View>
            <Text style={styles.swatchLabel}>Handicapped only</Text>
          </View>
        </View>
      ) : (
        <View style={styles.collapsed}>
          {SWATCHES.map(s => (
            <View key={s.color} style={[styles.dot, { backgroundColor: s.color }]} />
          ))}
          <Text style={styles.hint}>?</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 140,
    right: 12,
    backgroundColor: 'rgba(20,20,20,0.88)',
    borderRadius: 12,
    padding: 10,
  },
  collapsed: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  hint: {
    color: '#888',
    fontSize: 10,
    marginTop: 3,
  },
  expanded: {
    minWidth: 150,
  },
  title: {
    color: '#AAA',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
    gap: 8,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 2,
  },
  swatchLabel: {
    color: '#CCC',
    fontSize: 12,
  },
  swatchHC: {
    width: 12,
    height: 12,
    borderRadius: 2,
    backgroundColor: '#2ECC71',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  swatchHCLine: {
    height: 2,
    backgroundColor: '#FFF',
  },
});
