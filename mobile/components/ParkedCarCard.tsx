import { StyleSheet, Text, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useParkedCarStore, formatTimeUntil } from '../store/parkedCarStore';
import { cancelParkNotification } from '../lib/notifications';

export function ParkedCarCard() {
  const { parkedCar, clearPark } = useParkedCarStore();
  const router = useRouter();

  if (!parkedCar) return null;

  const timeUntil = formatTimeUntil(parkedCar.nextRestriction);
  const isUrgent = parkedCar.nextRestriction
    ? new Date(parkedCar.nextRestriction).getTime() - Date.now() < 2 * 60 * 60 * 1000 // < 2hrs
    : false;

  const parkedAgo = (() => {
    const mins = Math.floor((Date.now() - new Date(parkedCar.parkedAt).getTime()) / 60000);
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  })();

  async function handleRepark() {
    await cancelParkNotification();
    clearPark();
  }

  return (
    <View style={[styles.card, isUrgent && styles.cardUrgent]}>
      <View style={styles.left}>
        <Text style={styles.street}>{parkedCar.streetName}</Text>
        <Text style={styles.sub}>{parkedCar.side} side · parked {parkedAgo}</Text>
        <Text style={[styles.timer, isUrgent && styles.timerUrgent]}>
          {isUrgent ? '⚠️ ' : '✓ '}{timeUntil}
        </Text>
      </View>
      <View style={styles.actions}>
        <Pressable style={styles.btn} onPress={handleRepark}>
          <Text style={styles.btnText}>Re-park</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    top: 52,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(20,20,20,0.92)',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#2ECC71',
  },
  cardUrgent: {
    borderLeftColor: '#E74C3C',
  },
  left: { flex: 1 },
  street: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  sub: { color: '#999', fontSize: 12, marginTop: 2 },
  timer: { color: '#2ECC71', fontSize: 13, fontWeight: '600', marginTop: 4 },
  timerUrgent: { color: '#E74C3C' },
  actions: { marginLeft: 12 },
  btn: {
    backgroundColor: '#333',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  btnText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
});
