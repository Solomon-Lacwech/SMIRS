import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSchoolStore } from '../../../context/AppContext';

export default function TeachersScreen() {
  const { user, teachers } = useSchoolStore();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Teachers</Text>
        {['administrator', 'head_teacher'].includes(user?.role ?? 'board_member') && <Pressable style={styles.addButton} onPress={() => router.push('/(tabs)/teachers/add')}>
          <Text style={styles.addButtonText}>+ Add</Text>
        </Pressable>}
      </View>
      {teachers.map((teacher) => (
        <View key={teacher.id} style={styles.card}>
          <View style={styles.avatarWrap}><Text style={styles.avatar}>{teacher.name.charAt(0)}</Text></View>
          <View style={styles.info}>
            <Text style={styles.name}>{teacher.name}</Text>
            <Text style={styles.meta}>{teacher.subject}</Text>
            <Text style={styles.meta}>{teacher.room}</Text>
            <Text style={[styles.meta, teacher.status === 'Available' ? styles.available : teacher.status === 'On Duty' ? styles.onDuty : styles.away]}>{teacher.status}</Text>
          </View>
        </View>
      ))}
      {teachers.length === 0 && <Text style={styles.empty}>No teachers have been added yet.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 36 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a' },
  addButton: { backgroundColor: '#15803d', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  addButtonText: { color: '#ffffff', fontWeight: '700' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  avatarWrap: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatar: { color: '#15803d', fontWeight: '800', fontSize: 18 },
  info: { flex: 1 },
  name: { color: '#0f172a', fontWeight: '800', fontSize: 16 },
  meta: { color: '#64748b', marginTop: 4, fontSize: 12 },
  available: { color: '#16a34a', fontWeight: '700' },
  onDuty: { color: '#16a34a', fontWeight: '700' },
  away: { color: '#f59e0b', fontWeight: '700' },
  empty: { color: '#64748b', textAlign: 'center', paddingVertical: 20 },
});