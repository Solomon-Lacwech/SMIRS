import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';
import { registerPushToken } from './api';
import { getAppSettings } from './appSettings';

function supportsNativeNotifications() {
  return Platform.OS !== 'web' && !isRunningInExpoGo();
}

export async function configureNotifications() {
  if (!supportsNativeNotifications()) return null;
  const settings = await getAppSettings();
  if (!settings.pushNotifications) return null;

  const Notifications = await import('expo-notifications');
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('school-operations', {
      name: 'School operations',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#16a34a',
    });
  }

  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return null;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await registerPushToken(token);
  return token;
}

export async function scheduleAttendanceReminder() {
  if (!supportsNativeNotifications()) return null;
  const Notifications = await import('expo-notifications');
  const date = new Date(Date.now() + 60 * 60 * 1000);
  return Notifications.scheduleNotificationAsync({
    content: {
      title: 'Attendance reminder',
      body: 'Please complete today\'s attendance register.',
      data: { url: '/(tabs)/attendance' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
}

export async function subscribeToNotificationNavigation(onUrl: (url: string) => void) {
  if (!supportsNativeNotifications()) return () => undefined;
  const Notifications = await import('expo-notifications');
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string') onUrl(url);
  });
  return () => subscription.remove();
}
