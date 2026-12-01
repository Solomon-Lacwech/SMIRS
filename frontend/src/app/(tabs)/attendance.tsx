import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSchoolStore } from '../../context/AppContext';

export default function AttendanceScreen() {
  const { students } = useSchoolStore();
  const totalStudents = students.length;
  const presentStudents = students.filter((student) => student.status === 'Present').length;
  const attendanceRate = totalStudents ? Math.round((presentStudents / totalStudents) * 100) : 0;
  const classes = Object.values(students.reduce<Record<string, { name: string; total: number; present: number }>>((groups, student) => {
    const group = groups[student.className] ?? { name: student.className, total: 0, present: 0 };
    group.total += 1;
    if (student.status === 'Present') group.present += 1;
    groups[student.className] = group;
    return groups;
  }, {}));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Attendance</Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Today&apos;s summary</Text>
        <Text style={styles.summaryValue}>{attendanceRate}%</Text>
        <Text style={styles.summaryMeta}>{presentStudents} present out of {totalStudents} students</Text>
      </View>

      {classes.map((item) => (
        <View key={item.name} style={styles.card}>
          <View style={styles.rowTop}>
            <Text style={styles.className}>{item.name}</Text>
            <Text style={styles.rate}>{Math.round((item.present / item.total) * 100)}%</Text>
          </View>
          <Text style={styles.meta}>{item.present} present / {item.total} total</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${(item.present / item.total) * 100}%` }]} />
          </View>
        </View>
      ))}
      {classes.length === 0 && <Text style={styles.empty}>No student attendance records yet.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 36 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a', marginBottom: 18 },
  summaryCard: {
    backgroundColor: '#15803d',
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
  },
  summaryLabel: { color: '#dcfce7', fontSize: 13 },
  summaryValue: { color: '#ffffff', fontSize: 36, fontWeight: '800', marginTop: 8 },
  summaryMeta: { color: '#dcfce7', fontSize: 12, marginTop: 8 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  className: { color: '#0f172a', fontWeight: '800', fontSize: 16 },
  rate: { color: '#16a34a', fontWeight: '800', fontSize: 16 },
  meta: { color: '#64748b', marginTop: 8, marginBottom: 10, fontSize: 12 },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: '#e2e8f0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#10b981',
  },
  empty: { color: '#64748b', textAlign: 'center', paddingVertical: 20 },
});
