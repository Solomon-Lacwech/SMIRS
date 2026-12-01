import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSchoolStore } from '../../context/AppContext';
import { formatUGX } from '../../services/currency';
import { getReport } from '../../services/api';

export default function ReportsScreen() {
  const { user } = useSchoolStore();
  const [report, setReport] = useState<{ students?: number; attendanceRate?: number; feesCollected?: number; averageScore?: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getReport().then((response) => setReport(response.data)).catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : 'Could not load reports.');
    });
  }, []);

  const metrics = [
    ...(report?.students !== undefined ? [{ label: 'Students', value: String(report.students) }] : []),
    ...(report?.attendanceRate !== undefined ? [{ label: 'Attendance rate', value: `${report.attendanceRate}%` }] : []),
    ...(report?.averageScore !== undefined ? [{ label: 'Academic performance', value: `${report.averageScore}%` }] : []),
    ...(report?.feesCollected !== undefined ? [{ label: 'Fees collected', value: formatUGX(report.feesCollected) }] : []),
  ];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Reports</Text>
      {user?.role === 'board_member' && <Text style={styles.subtitle}>Read-only governance overview</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!error && !report && <Text style={styles.subtitle}>Loading permitted report metrics...</Text>}

      {metrics.map((item) => (
        <View key={item.label} style={styles.card}>
          <Text style={styles.label}>{item.label}</Text>
          <Text style={styles.value}>{item.value}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 36 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a', marginBottom: 18 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 18,
    marginBottom: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  label: { color: '#64748b', fontSize: 13 },
  value: { color: '#0f172a', fontWeight: '800', fontSize: 24, marginTop: 8 },
  subtitle: { color: '#64748b', marginBottom: 16 },
  error: { color: '#b91c1c', padding: 12, backgroundColor: '#fee2e2', borderRadius: 10 },
});
