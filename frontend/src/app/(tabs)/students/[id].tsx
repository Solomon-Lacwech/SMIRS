import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSchoolStore } from '../../../context/AppContext';
import { formatUGX } from '../../../services/currency';

export default function StudentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, students, markStudentStatus } = useSchoolStore();
  const canRecordAttendance = ['administrator', 'head_teacher', 'deputy_head_teacher'].includes(user?.role ?? 'board_member');
  const student = students.find((item) => item.id === id);

  if (!student) {
    return (
      <View style={styles.screen}>
        <Text style={styles.empty}>Student not found</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Student Profile</Text>

      <View style={styles.card}>
        <View style={styles.avatarWrap}>
          <Text style={styles.avatar}>{student.name.charAt(0)}</Text>
        </View>

        <Text style={styles.name}>{student.name}</Text>
        <Text style={styles.meta}>{student.className}</Text>
        <Text style={styles.meta}>ID: {student.id}</Text>
        <Text style={styles.meta}>Guardian: {student.guardian}</Text>
        {user?.role === 'administrator' && <Text style={styles.meta}>Balance: {formatUGX(student.balance)}</Text>}

        <View style={styles.row}>
          <Text style={styles.label}>Attendance status</Text>
          {canRecordAttendance ? <TouchableOpacity onPress={() => markStudentStatus(student.id, student.status === 'Present' ? 'Late' : 'Present')}>
            <Text style={[styles.status, student.status === 'Present' ? styles.good : student.status === 'Late' ? styles.warning : styles.bad]}>
              {student.status}
            </Text>
          </TouchableOpacity> : <Text style={[styles.status, student.status === 'Present' ? styles.good : student.status === 'Late' ? styles.warning : styles.bad]}>{student.status}</Text>}
        </View>
      </View>

      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backText}>Back to list</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 36 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a', marginBottom: 18 },
  card: { backgroundColor: '#ffffff', borderRadius: 20, padding: 20 },
  avatarWrap: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  avatar: { fontSize: 30, fontWeight: '800', color: '#15803d' },
  name: { color: '#0f172a', fontSize: 24, fontWeight: '800' },
  meta: { color: '#64748b', marginTop: 6, fontSize: 14 },
  row: { marginTop: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { color: '#334155', fontWeight: '700' },
  status: { fontWeight: '700', fontSize: 11, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
  good: { backgroundColor: '#dcfce7', color: '#15803d' },
  warning: { backgroundColor: '#fef3c7', color: '#b45309' },
  bad: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  backButton: { marginTop: 18, backgroundColor: '#15803d', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  backText: { color: '#ffffff', fontWeight: '800' },
  empty: { fontSize: 20, color: '#0f172a', textAlign: 'center', marginTop: 40 },
});
