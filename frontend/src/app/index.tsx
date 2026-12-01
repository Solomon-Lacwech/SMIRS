import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSchoolStore } from '../context/AppContext';
import { bootstrapAdministrator, login, requestAccess, REGISTRATION_ROLES, ROLE_LABELS, RegistrationRole } from '../services/api';

export default function LoginScreen() {
  const { refreshFromApi, setUser } = useSchoolStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<RegistrationRole>('head_teacher');
  const [showRegistration, setShowRegistration] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState('');
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');
  const [registering, setRegistering] = useState(false);
  const [loading, setLoading] = useState(false);
  const isAdministratorSetup = role === 'administrator';

  const handleLogin = async () => {
    if (!email || !password) {
      setNoticeMessage('Please enter both email and password.');
      setNoticeTone('error');
      return;
    }

    if (!email.includes('@') || password.length < 4) {
      setNoticeMessage('Enter a valid email and password.');
      setNoticeTone('error');
      return;
    }

    try {
      setLoading(true);
      const user = await login(email.trim(), password);
      setUser(user);
      await refreshFromApi(user.role);
      router.replace('/(tabs)');
    } catch (error) {
      setNoticeMessage(error instanceof Error ? error.message : 'Could not connect to the SMIRS server.');
      setNoticeTone('error');
    } finally {
      setLoading(false);
    }
  };

  const handleAccessRequest = async () => {
    if (!name.trim() || !email.trim() || password.length < 12) {
      setNoticeMessage(
        isAdministratorSetup
          ? 'Enter your name, administrator email, and a password of at least 12 characters.'
          : 'Enter your name, a valid email, and a password of at least 12 characters.',
      );
      setNoticeTone('error');
      return;
    }

    try {
      setRegistering(true);
      if (isAdministratorSetup) {
        await bootstrapAdministrator({ name: name.trim(), email: email.trim(), password });
        setShowRegistration(false);
        setNoticeMessage('Administrator account created. You can now sign in with the same email and password.');
        setNoticeTone('success');
      } else {
        const result = await requestAccess({ name: name.trim(), email: email.trim(), password, role });
        setNoticeMessage(result.message);
        setNoticeTone('success');
        setShowRegistration(false);
      }
    } catch (error) {
      setNoticeMessage(error instanceof Error ? error.message : 'Check the server connection and try again.');
      setNoticeTone('error');
    } finally {
      setRegistering(false);
    }
  };

  const toggleRegistration = () => {
    setNoticeMessage('');
    setNoticeTone('success');
    setShowRegistration((visible) => !visible);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.badge}>SMIRS</Text>
          <Text style={styles.title}>{showRegistration ? (isAdministratorSetup ? 'Set up administrator' : 'Request access') : 'Welcome back'}</Text>
          <Text style={styles.subtitle}>{showRegistration ? (isAdministratorSetup ? 'Create the first administrator account.' : 'Choose the role you are requesting. An administrator must approve it.') : 'School management system'}</Text>

          {!!noticeMessage && (
            <View
              style={[styles.successNotice, noticeTone === 'error' && styles.errorNotice]}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              <Text style={[styles.successMessage, noticeTone === 'error' && styles.errorMessage]}>{noticeMessage}</Text>
            </View>
          )}

          {showRegistration && (
            <>
              <Text style={styles.label}>Full name</Text>
              <TextInput value={name} onChangeText={setName} autoCapitalize="words" style={styles.input} placeholder="Enter your name" />
            </>
          )}

          <Text style={styles.label}>{showRegistration && isAdministratorSetup ? 'Administrator email' : 'Email'}</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            style={styles.input}
            placeholder={showRegistration && isAdministratorSetup ? 'Enter administrator email' : 'Enter email'}
          />

          <Text style={styles.label}>{showRegistration ? 'Create password (12 characters minimum)' : 'Password'}</Text>
          <View style={styles.secretInputRow}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              style={styles.secretInput}
              placeholder="Enter password"
            />
            <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword((visible) => !visible)} style={styles.visibilityButton}>
              <Text style={styles.visibilityText}>{showPassword ? 'Hide' : 'Show'}</Text>
            </Pressable>
          </View>

          {showRegistration && (
            <>
              <Text style={styles.label}>{isAdministratorSetup ? 'Account role' : 'Requested role'}</Text>
              <View style={styles.roleRow}>
                {REGISTRATION_ROLES.map((item) => (
                  <Pressable key={item} onPress={() => setRole(item)} style={[styles.role, role === item && styles.roleActive]}>
                    <Text style={[styles.roleText, role === item && styles.roleTextActive]}>{ROLE_LABELS[item]}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}

          <Pressable style={styles.button} onPress={showRegistration ? handleAccessRequest : handleLogin} disabled={loading || registering}>
            <Text style={styles.buttonText}>{showRegistration ? (registering ? (isAdministratorSetup ? 'Creating...' : 'Submitting...') : (isAdministratorSetup ? 'Create administrator' : 'Submit request')) : (loading ? 'Connecting...' : 'Login')}</Text>
          </Pressable>

          <View style={styles.row}>
            <Text style={styles.rowText}>{showRegistration ? 'Account activation requires approval.' : 'No account yet?'}</Text>
            <Pressable onPress={toggleRegistration}>
              <Text style={styles.rowTextAccent}>{showRegistration ? 'Back to login' : 'Request access'}</Text>
            </Pressable>
          </View>
          {!showRegistration && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setNoticeTone('success');
                setNoticeMessage('Forgot your password? Contact an Administrator to reset it. The administrator can set a temporary password in the Admin Console.');
              }}
            >
              <Text style={[styles.rowTextAccent, styles.forgotPassword]}>Forgot password?</Text>
            </Pressable>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#102A43',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#0f172a',
    shadowOpacity: 0.15,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#dcfce7',
    color: '#15803d',
    fontWeight: '800',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 16,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#0f172a',
  },
  subtitle: {
    color: '#64748b',
    marginTop: 6,
    marginBottom: 24,
    fontSize: 15,
  },
  successNotice: {
    backgroundColor: '#ecfdf5',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  successMessage: {
    color: '#166534',
    fontWeight: '700',
  },
  errorNotice: {
    backgroundColor: '#fef2f2',
  },
  errorMessage: {
    color: '#b91c1c',
  },
  label: {
    color: '#334155',
    fontWeight: '700',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
    fontSize: 15,
    color: '#0f172a',
  },
  secretInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  secretInput: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0f172a',
  },
  visibilityButton: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  visibilityText: {
    color: '#16a34a',
    fontWeight: '700',
  },
  button: {
    backgroundColor: '#15803d',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  rowText: {
    color: '#64748b',
    fontSize: 13,
  },
  rowTextAccent: {
    color: '#16a34a',
    fontWeight: '700',
    fontSize: 13,
  },
  forgotPassword: {
    alignSelf: 'center',
    marginTop: 12,
  },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  role: { backgroundColor: '#f1f5f9', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9 },
  roleActive: { backgroundColor: '#dcfce7' },
  roleText: { color: '#475569', fontWeight: '700', textTransform: 'capitalize' },
  roleTextActive: { color: '#15803d', fontWeight: '800' },
});
