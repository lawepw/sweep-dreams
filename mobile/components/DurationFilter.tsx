import { StyleSheet, Text, View, Pressable, ScrollView } from 'react-native';
import { useMapStore } from '../store/mapStore';

interface Preset {
  label: string;
  sub: string;
  hours: number | null; // null = no filter
}

const PRESETS: Preset[] = [
  { label: 'Any',       sub: 'Show all',         hours: null   },
  { label: 'Tonight',  sub: '>6 hours',          hours: 6      },
  { label: 'Weekend',  sub: '>48 hours',         hours: 48     },
  { label: '1 week',   sub: '>7 days',           hours: 168    },
  { label: 'Max',      sub: '>2 weeks',          hours: 336    },
];

export function DurationFilter() {
  const { minParkingHours, setMinParkingHours } = useMapStore();

  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {PRESETS.map(p => {
          const active = (p.hours ?? -1) === (minParkingHours ?? -1);
          return (
            <Pressable
              key={p.label}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setMinParkingHours(p.hours)}
            >
              <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>{p.label}</Text>
              <Text style={[styles.chipSub, active && styles.chipSubActive]}>{p.sub}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
  },
  row: {
    paddingHorizontal: 12,
    gap: 8,
  },
  chip: {
    backgroundColor: 'rgba(20,20,20,0.85)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chipActive: {
    borderColor: '#2ECC71',
  },
  chipLabel: {
    color: '#DDD',
    fontSize: 13,
    fontWeight: '600',
  },
  chipLabelActive: {
    color: '#2ECC71',
  },
  chipSub: {
    color: '#777',
    fontSize: 10,
    marginTop: 1,
  },
  chipSubActive: {
    color: '#1A8A4A',
  },
});
