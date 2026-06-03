import { StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useMapStore } from '../store/mapStore';

const MAX_HOURS = 336; // 2 weeks forward

function formatOffset(minutes: number): string {
  if (minutes === 0) return 'Now';
  const h = Math.floor(minutes / 60);
  const d = Math.floor(h / 24);
  if (d >= 1) return `+${d}d ${h % 24}h`;
  return `+${h}h ${minutes % 60}m`;
}

export function TimeScrubber({ style }: { style?: object }) {
  const { timeOffsetMinutes, setTimeOffsetMinutes } = useMapStore();

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.label}>{formatOffset(timeOffsetMinutes)}</Text>
      <Slider
        style={styles.slider}
        minimumValue={0}
        maximumValue={MAX_HOURS * 60}
        step={15}
        value={timeOffsetMinutes}
        onValueChange={setTimeOffsetMinutes}
        minimumTrackTintColor="#2ECC71"
        maximumTrackTintColor="#555"
        thumbTintColor="#FFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: 'rgba(20,20,20,0.88)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  label: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 4,
  },
  slider: {
    width: '100%',
    height: 32,
  },
});
