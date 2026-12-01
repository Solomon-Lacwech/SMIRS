import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../context/AppContext';
import { configureNotifications } from '../services/device';

export default function RootLayout() {
  useEffect(() => {
    configureNotifications().catch((error) => console.warn('Notifications unavailable', error));
  }, []);

  return (
    <SafeAreaProvider>
      <AppProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </AppProvider>
    </SafeAreaProvider>
  );
}
