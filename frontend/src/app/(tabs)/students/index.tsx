import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSchoolStore } from '../../../context/AppContext';

export default function StudentsScreen() {
  const { user, students, markStudentStatus } = useSchoolStore();
  const canManageStudents = ['administrator', 'head_teacher'].includes(user?.role ?? 'board_member');
  const canRecordAttendance = ['administrator', 'deputy_head_teacher'].includes(user?.role ?? 'board_member');

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Student List</Text>
        {canManageStudents && <TouchableOpacity style={styles.actionButton} activeOpacity={0.8} onPress={() => router.push('/(tabs)/students/add')}>
          <Text style={styles.actionText}>+ Add</Text>
        </TouchableOpacity>}
      </View>

      {students.map((student) => (
        <TouchableOpacity key={student.id} style={styles.card} onPress={() => router.push({ pathname: '/(tabs)/students/[id]', params: { id: student.id } })} activeOpacity={0.8}>
          <View style={styles.avatarWrap}>
            <Text style={styles.avatar}>{student.name.charAt(0)}</Text>
          </View>

          <View style={styles.infoWrap}>
            <Text style={styles.name}>{student.name}</Text>
            <Text style={styles.meta}>{student.className}</Text>
            <Text style={styles.meta}>ID: {student.id}</Text>
          </View>

          <View style={styles.statusWrap}>
            {canRecordAttendance ? <TouchableOpacity onPress={() => markStudentStatus(student.id, student.status === 'Present' ? 'Late' : 'Present')}>
              <Text style={[styles.status, student.status === 'Present' ? styles.good : student.status === 'Late' ? styles.warning : styles.bad]}>
                {student.status}
              </Text>
            </TouchableOpacity> : <Text style={[styles.status, student.status === 'Present' ? styles.good : student.status === 'Late' ? styles.warning : styles.bad]}>{student.status}</Text>}
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f0fdf4',
  },
  container: {
    padding: 20,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0f172a',
  },
  actionButton: {
    backgroundColor: '#15803d',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  actionText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  avatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatar: {
    fontWeight: '800',
    color: '#15803d',
    fontSize: 18,
  },
  infoWrap: {
    flex: 1,
  },
  name: {
    fontWeight: '800',
    color: '#0f172a',
    fontSize: 16,
  },
  meta: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 3,
  },
  statusWrap: {
    marginLeft: 8,
  },
  status: {
    fontWeight: '700',
    fontSize: 11,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  good: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
  },
  warning: {
    backgroundColor: '#fef3c7',
    color: '#b45309',
  },
  bad: {
    backgroundColor: '#fee2e2',
    color: '#b91c1c',
  },
});