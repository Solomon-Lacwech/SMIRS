import AsyncStorage from '@react-native-async-storage/async-storage';

const SETTINGS_KEY = 'smirs.settings';

export type AppSettings = {
  pushNotifications: boolean;
  darkMode: boolean;
  autoSync: boolean;
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  pushNotifications: true,
  darkMode: false,
  autoSync: true,
};

export async function getAppSettings(): Promise<AppSettings> {
  const stored = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!stored) return DEFAULT_APP_SETTINGS;
  try {
    const parsed = JSON.parse(stored) as Partial<AppSettings>;
    return {
      pushNotifications: parsed.pushNotifications ?? DEFAULT_APP_SETTINGS.pushNotifications,
      darkMode: parsed.darkMode ?? DEFAULT_APP_SETTINGS.darkMode,
      autoSync: parsed.autoSync ?? DEFAULT_APP_SETTINGS.autoSync,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export async function saveAppSettings(settings: AppSettings) {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
