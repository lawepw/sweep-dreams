import { StyleSheet, View } from 'react-native';
import { ParkingMap } from '../components/ParkingMap';
import { TimeScrubber } from '../components/TimeScrubber';
import { SegmentSheet } from '../components/SegmentSheet';
import { ParkedCarCard } from '../components/ParkedCarCard';
import { DurationFilter } from '../components/DurationFilter';
import { MapLegend } from '../components/MapLegend';
import { useMapStore } from '../store/mapStore';

export default function HomeScreen() {
  const { selectedSegment } = useMapStore();

  return (
    <View style={styles.container}>
      <ParkingMap />
      <DurationFilter />
      <ParkedCarCard />
      <MapLegend />
      {/* Scrubber sits above sheet when sheet is open */}
      <TimeScrubber style={selectedSegment ? styles.scrubberWithSheet : styles.scrubberDefault} />
      {selectedSegment && <SegmentSheet />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrubberDefault: { bottom: 32 },
  scrubberWithSheet: { bottom: 360 },
});
