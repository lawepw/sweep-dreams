import * as Notifications from 'expo-notifications';
import type { ParkedCar } from '../store/parkedCarStore';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const PARK_NOTIFICATION_ID_KEY = 'park-notification';

export async function requestNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

/**
 * Schedule a notification before the next restriction on the parked street.
 * Cancels any existing park notification first.
 */
export async function scheduleParkNotification(
  car: ParkedCar,
  minutesBefore = 60
): Promise<void> {
  await cancelParkNotification();
  if (!car.nextRestriction) return;

  const restrictionTime = new Date(car.nextRestriction).getTime();
  const notifyAt = restrictionTime - minutesBefore * 60 * 1000;
  if (notifyAt <= Date.now()) return; // too late to schedule

  await Notifications.scheduleNotificationAsync({
    identifier: PARK_NOTIFICATION_ID_KEY,
    content: {
      title: '🚗 Move your car',
      body: `${car.streetName} (${car.side} side) gets swept in ${minutesBefore} minutes.`,
      data: { segmentId: car.segmentId },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(notifyAt) },
  });
}

export async function cancelParkNotification(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(PARK_NOTIFICATION_ID_KEY);
}

/** Fire an urgent alert immediately — used when a new permit appears on the parked street */
export async function fireUrgentPermitAlert(streetName: string, endsAt: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: '⚠️ New permit on your street',
      body: `${streetName} has a new occupancy permit. Check if you need to move.`,
      data: {},
    },
    trigger: null, // immediate
  });
}
