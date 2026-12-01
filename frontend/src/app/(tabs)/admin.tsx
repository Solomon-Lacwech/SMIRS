import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSchoolStore } from '../../context/AppContext';
import { AccessRequest, ApiUser, createUser, getAccessRequests, getUsers, logout, ManagedUser, resolveAccessRequest, resetUserPassword, ROLE_LABELS, USER_ROLES } from '../../services/api';

const roles: ApiUser['role'][] = [...USER_ROLES];

export default function AdminScreen() {
  const { setUser } = useSchoolStore();
  const [currentUser, setCurrentUser] = useState<ApiUser | null>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<ApiUser['role']>('head_teacher');
  const [loading, setLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [requestNotice, setRequestNotice] = useState('');
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const knownRequestIds = useRef<Set<string> | null>(null);

  useEffect(() => {
    let refreshTimer: ReturnType<typeof setInterval> | undefined;
    const load = async () => {
      const stored = await AsyncStorage.getItem('smirs.user');
      const user = stored ? JSON.parse(stored) as ApiUser : null;
      setCurrentUser(user);
      if (user?.role === 'administrator') {
        try {
          const [managedUsers, requests] = await Promise.all([getUsers(), getAccessRequests()]);
          setUsers(managedUsers.data);
          setAccessRequests(requests.data);
          const requestIds = new Set(requests.data.map((request) => request.id));
          knownRequestIds.current = requestIds;
          if (requests.data.length) {
            setRequestNotice(`${requests.data.length} account request${requests.data.length === 1 ? '' : 's'} awaiting approval.`);
          }

          const refreshRequests = async () => {
            try {
              const nextRequests = await getAccessRequests();
              const previousIds = knownRequestIds.current ?? new Set<string>();
              const hasNewRequest = nextRequests.data.some((request) => !previousIds.has(request.id));
              setAccessRequests(nextRequests.data);
              knownRequestIds.current = new Set(nextRequests.data.map((request) => request.id));
              if (hasNewRequest) {
                setRequestNotice('New account request received. Review it below to allow the user to sign in.');
              } else if (!nextRequests.data.length) {
                setRequestNotice('');
              }
            } catch (error) {
              console.warn('Could not refresh access requests', error);
            }
          };
          refreshTimer = setInterval(refreshRequests, 30000);
        } catch (error) {
          Alert.alert('Could not load users', error instanceof Error ? error.message : 'Server unavailable.');
        }
      }
      setLoading(false);
    };
    load();
    return () => {
      if (refreshTimer) clearInterval(refreshTimer);
    };
  }, []);

  const onResetPassword = async (user: ManagedUser) => {
    if (resetPassword.length < 12) {
      Alert.alert('Password too short', 'Enter a temporary password of at least 12 characters.');
      return;
    }
    try {
      await resetUserPassword(user.id, resetPassword);
      setResettingUserId(null);
      setResetPassword('');
      Alert.alert('Password reset', `${user.name} will need to use the temporary password on their next sign-in.`);
    } catch (error) {
      Alert.alert('Could not reset password', error instanceof Error ? error.message : 'Server unavailable.');
    }
  };

  const onCreate = async () => {
    if (!name.trim() || !email.trim() || password.length < 8) {
      Alert.alert('Incomplete account', 'Enter a name, email, and password of at least 8 characters.');
      return;
    }
    try {
      await createUser({ name: name.trim(), email: email.trim(), password, role });
      setUsers((await getUsers()).data);
      setName('');
      setEmail('');
      setPassword('');
      Alert.alert('User created', 'The account can now sign in.');
    } catch (error) {
      Alert.alert('Could not create user', error instanceof Error ? error.message : 'Server unavailable.');
    }
  };

  const onResolveRequest = async (request: AccessRequest, decision: 'approve' | 'reject') => {
    try {
      setResolvingId(request.id);
      await resolveAccessRequest(request.id, decision);
      setAccessRequests((current) => current.filter((item) => item.id !== request.id));
      if (decision === 'approve') setUsers((await getUsers()).data);
      Alert.alert(decision === 'approve' ? 'Account approved' : 'Request rejected', decision === 'approve'
        ? `${request.name} can now sign in as ${ROLE_LABELS[request.role]}.`
        : `The request from ${request.name} was rejected.`);
    } catch (error) {
      Alert.alert('Could not resolve request', error instanceof Error ? error.message : 'Server unavailable.');
    } finally {
      setResolvingId(null);
    }
  };

  const onLogout = async () => {
    try {
      await logout();
    } catch {
      Alert.alert('Signed out locally', 'The server session could not be closed.');
    } finally {
      setUser(null);
      router.replace('/');
    }
  };

  if (loading) return <View style={styles.center}><Text style={styles.meta}>Loading admin console...</Text></View>;
  if (currentUser?.role !== 'administrator') return (
    <View style={styles.center}>
      <Text style={styles.title}>Admin access required</Text>
      <Text style={styles.meta}>Your account does not have permission to manage users.</Text>
      <Pressable style={styles.logoutButton} onPress={onLogout}>
        <Text style={styles.logout}>Log out</Text>
      </Pressable>
    </View>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.headerRow}><Text style={styles.title}>Admin Console</Text><Pressable onPress={onLogout}><Text style={styles.logout}>Log out</Text></Pressable></View>
      <Text style={styles.subtitle}>Create and manage staff and leadership accounts.</Text>
      {!!requestNotice && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pending account approval notification"
          style={styles.requestNotice}
          onPress={() => setRequestNotice('')}
        >
          <Text style={styles.requestNoticeTitle}>Approval needed</Text>
          <Text style={styles.requestNoticeText}>{requestNotice}</Text>
          <Text style={styles.requestNoticeAction}>Tap to dismiss</Text>
        </Pressable>
      )}
      <View style={styles.noticeBox}>
        <Text style={styles.noticeTitle}>Admin reminder</Text>
        <Text style={styles.noticeText}>After a user completes registration, approve their request here so they can sign in successfully.</Text>
      </View>

      <Text style={styles.sectionTitle}>Access requests ({accessRequests.length})</Text>
      {accessRequests.map((request) => (
        <View key={request.id} style={styles.requestRow}>
          <View style={styles.requestInfo}>
            <Text style={styles.userName}>{request.name}</Text>
            <Text style={styles.meta}>{request.email}</Text>
            <Text style={styles.roleTextActive}>{ROLE_LABELS[request.role]}</Text>
          </View>
          <View style={styles.requestActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Approve account for ${request.name}`}
              disabled={resolvingId !== null}
              style={({ pressed }) => [styles.approveButton, pressed && styles.actionPressed, resolvingId !== null && styles.actionDisabled]}
              onPress={() => onResolveRequest(request, 'approve')}
            >
              <Text style={styles.approveText}>{resolvingId === request.id ? 'Approving...' : 'Approve account'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Reject account request for ${request.name}`}
              disabled={resolvingId !== null}
              style={({ pressed }) => [styles.rejectButton, pressed && styles.actionPressed, resolvingId !== null && styles.actionDisabled]}
              onPress={() => onResolveRequest(request, 'reject')}
            >
              <Text style={styles.rejectText}>Reject</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {!accessRequests.length && <Text style={styles.meta}>No pending requests.</Text>}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Create account</Text>
        <TextInput value={name} onChangeText={setName} style={styles.input} placeholder="Full name" />
        <TextInput value={email} onChangeText={setEmail} style={styles.input} placeholder="Email" autoCapitalize="none" keyboardType="email-address" />
        <View style={styles.secretInputRow}>
          <TextInput value={password} onChangeText={setPassword} style={styles.secretInput} placeholder="Temporary password" secureTextEntry={!showPassword} />
          <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword((visible) => !visible)} style={styles.visibilityButton}>
            <Text style={styles.visibilityText}>{showPassword ? 'Hide' : 'Show'}</Text>
          </Pressable>
        </View>
        <View style={styles.roleRow}>{roles.map((item) => <Pressable key={item} onPress={() => setRole(item)} style={[styles.role, role === item && styles.roleActive]}><Text style={[styles.roleText, role === item && styles.roleTextActive]}>{ROLE_LABELS[item]}</Text></Pressable>)}</View>
        <Pressable style={styles.button} onPress={onCreate}><Text style={styles.buttonText}>Create user</Text></Pressable>
      </View>

      <Text style={styles.sectionTitle}>Registered users</Text>
      {users.map((user) => (
        <View key={user.id} style={styles.userRow}>
          <View style={styles.userInfo}>
            <Text style={styles.userName}>{user.name}</Text>
            <Text style={styles.meta}>{user.email}</Text>
            <Text style={styles.roleTextActive}>{ROLE_LABELS[user.role as ApiUser['role']] || `Legacy ${user.role}`}</Text>
            {!user.isActive && <Text style={styles.meta}>Inactive</Text>}
            {resettingUserId === user.id && (
              <View style={styles.resetPanel}>
                <TextInput
                  value={resetPassword}
                  onChangeText={setResetPassword}
                  style={styles.resetInput}
                  placeholder="Temporary password (12+ chars)"
                  secureTextEntry
                  autoCapitalize="none"
                />
                <View style={styles.resetActions}>
                  <Pressable style={styles.resetButton} onPress={() => onResetPassword(user)}>
                    <Text style={styles.resetButtonText}>Reset</Text>
                  </Pressable>
                  <Pressable onPress={() => { setResettingUserId(null); setResetPassword(''); }}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
          {resettingUserId !== user.id && (
            <Pressable style={styles.resetLink} onPress={() => { setResettingUserId(user.id); setResetPassword(''); }}>
              <Text style={styles.resetLinkText}>Reset password</Text>
            </Pressable>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, backgroundColor: '#466c9e', alignItems: 'center', justifyContent: 'center', padding: 24 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a' },
  subtitle: { color: '#64748b', marginTop: 6, marginBottom: 18 },
  noticeBox: { backgroundColor: '#fef3c7', borderColor: '#f59e0b', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 18 },
  noticeTitle: { color: '#92400e', fontSize: 14, fontWeight: '800', marginBottom: 4 },
  noticeText: { color: '#78350f', fontSize: 13, lineHeight: 18 },
  requestNotice: { backgroundColor: '#dcfce7', borderColor: '#16a34a', borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 18 },
  requestNoticeTitle: { color: '#166534', fontSize: 15, fontWeight: '800', marginBottom: 4 },
  requestNoticeText: { color: '#14532d', fontSize: 13, lineHeight: 18 },
  requestNoticeAction: { color: '#15803d', fontSize: 12, fontWeight: '700', marginTop: 8 },
  logout: { color: '#dc2626', fontWeight: '800' },
  logoutButton: { marginTop: 20, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10, backgroundColor: '#fee2e2' },
  card: { backgroundColor: '#ffffff', borderRadius: 18, padding: 18, marginBottom: 22 },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '800', marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 10, color: '#0f172a' },
  secretInputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc', borderRadius: 12, marginBottom: 10 },
  secretInput: { flex: 1, minWidth: 0, paddingHorizontal: 14, paddingVertical: 12, color: '#0f172a' },
  visibilityButton: { paddingHorizontal: 14, paddingVertical: 12 },
  visibilityText: { color: '#16a34a', fontWeight: '700' },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  role: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#f1f5f9' },
  roleActive: { backgroundColor: '#dcfce7' },
  roleText: { color: '#475569', fontWeight: '700', textTransform: 'capitalize' },
  roleTextActive: { color: '#57595f', fontWeight: '800', textTransform: 'capitalize' },
  button: { backgroundColor: '#a6acbb', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#ffffff', fontWeight: '800' },
  userRow: { backgroundColor: '#ffffff', borderRadius: 14, padding: 15, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  userInfo: { flex: 1, marginRight: 10 },
  resetPanel: { marginTop: 10 },
  resetInput: { borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, color: '#0f172a' },
  resetActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  resetButton: { backgroundColor: '#16a34a', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  resetButtonText: { color: '#ffffff', fontWeight: '800' },
  cancelText: { color: '#64748b', fontWeight: '700' },
  resetLink: { backgroundColor: '#e0f2fe', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  resetLinkText: { color: '#0369a1', fontWeight: '800', fontSize: 12 },
  requestRow: { backgroundColor: '#ffffff', borderRadius: 14, padding: 15, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  requestInfo: { flex: 1 },
  requestActions: { gap: 7 },
  approveButton: { backgroundColor: '#16a34a', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, alignItems: 'center', minWidth: 132 },
  approveText: { color: '#ffffff', fontWeight: '800' },
  rejectButton: { backgroundColor: '#fee2e2', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  rejectText: { color: '#991b1b', fontWeight: '800' },
  actionPressed: { opacity: 0.75 },
  actionDisabled: { opacity: 0.5 },
  userName: { color: '#0f172a', fontWeight: '800', fontSize: 15 },
  meta: { color: '#64748b', marginTop: 4, textAlign: 'center' },
});