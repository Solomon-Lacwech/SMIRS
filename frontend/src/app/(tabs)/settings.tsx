import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSchoolStore } from '../../context/AppContext';
import { getProfile, ROLE_LABELS, updateProfile } from '../../services/api';
import { configureNotifications } from '../../services/device';
import { DEFAULT_APP_SETTINGS, getAppSettings, saveAppSettings, AppSettings } from '../../services/appSettings';

export default function SettingsScreen() {
  const { user, setUser } = useSchoolStore();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const profile = await getProfile();
        if (active) {
          setUser(profile);
          setName(profile.name);
          setEmail(profile.email);
        }
      } catch (error) {
        if (active) {
          setName(user?.name ?? '');
          setEmail(user?.email ?? '');
          if (error instanceof Error && !error.message.includes('401')) {
            Alert.alert('Could not load profile', error.message);
          }
        }
      } finally {
        if (active) setLoadingProfile(false);
      }
    };
    loadProfile();
    return () => {
      active = false;
    };
  }, [setUser, user?.email, user?.name]);

  useEffect(() => {
    getAppSettings().then(setSettings).catch((error) => {
      Alert.alert('Could not load settings', error instanceof Error ? error.message : 'Settings are unavailable.');
    });
  }, []);

  const updateSetting = async (key: keyof AppSettings, value: boolean) => {
    const next = { ...settings, [key]: value };
    setSettings(next);
    try {
      await saveAppSettings(next);
      if (key === 'pushNotifications' && value) {
        await configureNotifications();
      } else if (key === 'pushNotifications' && !value) {
        try {
          const Notifications = await import('expo-notifications');
          await Notifications.cancelAllScheduledNotificationsAsync();
        } catch (error) {
          console.warn('Could not cancel scheduled notifications', error);
        }
      }
    } catch (error) {
      setSettings(settings);
      Alert.alert('Could not save setting', error instanceof Error ? error.message : 'Settings are unavailable.');
    }
  };

  const saveProfile = async () => {
    if (!name.trim() || !email.trim()) {
      Alert.alert('Missing profile details', 'Enter your name and email address.');
      return;
    }
    if (newPassword && !currentPassword) {
      Alert.alert('Current password required', 'Enter your current password before setting a new password.');
      return;
    }
    try {
      setSaving(true);
      const updatedUser = await updateProfile({ name, email, currentPassword, newPassword });
      setUser(updatedUser);
      setCurrentPassword('');
      setNewPassword('');
      Alert.alert('Profile updated', 'Your account profile has been saved.');
    } catch (error) {
      Alert.alert('Could not update profile', error instanceof Error ? error.message : 'Server unavailable.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={[styles.screen, settings.darkMode && styles.darkScreen]} contentContainerStyle={styles.container}>
      <Text style={[styles.title, settings.darkMode && styles.darkText]}>Settings</Text>

      <View style={[styles.card, settings.darkMode && styles.darkCard]}>
        <Text style={[styles.sectionTitle, settings.darkMode && styles.darkText]}>Account profile</Text>
        <Text style={styles.role}>{user ? ROLE_LABELS[user.role] ?? user.role : ''}</Text>
        <Text style={[styles.label, settings.darkMode && styles.darkText]}>Full name</Text>
        <TextInput value={name} onChangeText={setName} style={[styles.input, settings.darkMode && styles.darkInput]} placeholder="Your name" autoCapitalize="words" />
        <Text style={[styles.label, settings.darkMode && styles.darkText]}>Email address</Text>
        <TextInput value={email} onChangeText={setEmail} style={[styles.input, settings.darkMode && styles.darkInput]} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" />
        <Text style={[styles.label, settings.darkMode && styles.darkText]}>Current password (only to change password)</Text>
        <TextInput value={currentPassword} onChangeText={setCurrentPassword} style={[styles.input, settings.darkMode && styles.darkInput]} placeholder="Current password" secureTextEntry />
        <Text style={[styles.label, settings.darkMode && styles.darkText]}>New password</Text>
        <TextInput value={newPassword} onChangeText={setNewPassword} style={[styles.input, settings.darkMode && styles.darkInput]} placeholder="At least 12 characters" secureTextEntry />
        <Pressable style={[styles.saveButton, (saving || loadingProfile) && styles.disabled]} onPress={saveProfile} disabled={saving || loadingProfile}>
          <Text style={styles.saveText}>{loadingProfile ? 'Loading profile...' : saving ? 'Saving...' : 'Save profile'}</Text>
        </Pressable>
      </View>

      <View style={[styles.card, settings.darkMode && styles.darkCard]}>
        <View style={styles.row}>
          <Text style={[styles.label, settings.darkMode && styles.darkText]}>Push notifications</Text>
          <Switch value={settings.pushNotifications} onValueChange={(value) => updateSetting('pushNotifications', value)} />
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, settings.darkMode && styles.darkText]}>Dark mode</Text>
          <Switch value={settings.darkMode} onValueChange={(value) => updateSetting('darkMode', value)} />
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, settings.darkMode && styles.darkText]}>Auto-sync data</Text>
          <Switch value={settings.autoSync} onValueChange={(value) => updateSetting('autoSync', value)} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 36 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a', marginBottom: 18 },
  card: { backgroundColor: '#ffffff', borderRadius: 18, padding: 18, marginBottom: 16 },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '800', marginBottom: 4 },
  role: { color: '#15803d', fontWeight: '700', marginBottom: 18 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, marginBottom: 14, color: '#0f172a' },
  saveButton: { backgroundColor: '#15803d', borderRadius: 10, alignItems: 'center', paddingVertical: 13, marginTop: 4 },
  disabled: { opacity: 0.65 },
  saveText: { color: '#ffffff', fontWeight: '800' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  label: { color: '#0f172a', fontWeight: '700' },
  darkScreen: { backgroundColor: '#0f172a' },
  darkCard: { backgroundColor: '#1e293b' },
  darkText: { color: '#f8fafc' },
  darkInput: { backgroundColor: '#334155', borderColor: '#475569', color: '#f8fafc' },
});
