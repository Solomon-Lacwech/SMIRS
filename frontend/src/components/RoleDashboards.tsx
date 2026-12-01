import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSchoolStore } from '../context/AppContext';
import { getReport } from '../services/api';
import { formatUGX } from '../services/currency';

function ActionButton({ label, detail, onPress, tone }: { label: string; detail: string; onPress: () => void; tone: string }) {
  return (
    <Pressable onPress={onPress} style={[styles.action, { borderLeftColor: tone }]}>
      <Text style={styles.actionLabel}>{label}</Text>
      <Text style={styles.actionDetail}>{detail}</Text>
    </Pressable>
  );
}

function Workspace({ label, userName, description, tone, children }: { label: string; userName: string; description: string; tone: string; children: React.ReactNode }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={[styles.hero, { backgroundColor: tone }]}>
        <Text style={styles.eyebrow}>{label.toUpperCase()}</Text>
        <Text style={styles.title}>Welcome, {userName.split(' ')[0]}</Text>
        <Text style={styles.heroText}>{description}</Text>
      </View>
      {children}
      <Text style={styles.sectionTitle}>School notices</Text>
      <Announcements />
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={styles.stat}><Text style={styles.statNumber}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

export function HeadTeacherDashboard() {
  const { user, students, teachers } = useSchoolStore();
  const present = students.filter((student) => student.status === 'Present').length;
  return (
    <Workspace label="Head Teacher" userName={user?.name ?? ''} description="School operations, staff coordination, and student welfare." tone="#173f35">
      <View style={styles.stats}><Stat label="Students" value={String(students.length)} /><Stat label="Teachers" value={String(teachers.length)} /><Stat label="Present today" value={`${present}/${students.length}`} /></View>
      <Text style={styles.sectionTitle}>School operations</Text>
      <ActionButton label="Review attendance" detail="Check the daily student register" tone="#15803d" onPress={() => router.push('/(tabs)/attendance')} />
      <ActionButton label="Manage student records" detail="Review records and add new students" tone="#0369a1" onPress={() => router.push('/(tabs)/students')} />
      <ActionButton label="Coordinate teaching staff" detail="Review teacher assignments" tone="#7c3aed" onPress={() => router.push('/(tabs)/teachers')} />
      <ActionButton label="School reports" detail="Review attendance and academic summaries" tone="#a16207" onPress={() => router.push('/(tabs)/reports')} />
    </Workspace>
  );
}

export function DeputyHeadTeacherDashboard() {
  const { user, students } = useSchoolStore();
  const followUp = students.filter((student) => student.status !== 'Present').length;
  const classes = new Set(students.map((student) => student.className)).size;
  return (
    <Workspace label="Deputy Head Teacher" userName={user?.name ?? ''} description="Daily attendance, student follow-up, and school coordination." tone="#285765">
      <View style={styles.stats}><Stat label="Students" value={String(students.length)} /><Stat label="Follow-up needed" value={String(followUp)} /><Stat label="Classes" value={String(classes)} /></View>
      <Text style={styles.sectionTitle}>Daily duties</Text>
      <ActionButton label="Take attendance" detail="Mark present, late, and absent students" tone="#15803d" onPress={() => router.push('/(tabs)/attendance')} />
      <ActionButton label="Follow up student records" detail="Review student status and contact details" tone="#0369a1" onPress={() => router.push('/(tabs)/students')} />
      <ActionButton label="Review school reports" detail="Monitor daily attendance and outcomes" tone="#a16207" onPress={() => router.push('/(tabs)/reports')} />
    </Workspace>
  );
}

export function DirectorOfStudiesDashboard() {
  const { user, students, results } = useSchoolStore();
  const average = results.length ? Math.round(results.reduce((sum, result) => sum + result.score, 0) / results.length) : 0;
  const subjects = new Set(results.map((result) => result.subject)).size;
  return (
    <Workspace label="Director of Studies" userName={user?.name ?? ''} description="Academic performance, assessment records, and curriculum oversight." tone="#354f75">
      <View style={styles.stats}><Stat label="Students" value={String(students.length)} /><Stat label="Recorded results" value={String(results.length)} /><Stat label="Average score" value={`${average}%`} /></View>
      <Text style={styles.sectionTitle}>Academic oversight</Text>
      <ActionButton label="Review examination results" detail={`${subjects} subjects with recorded results`} tone="#a16207" onPress={() => router.push('/(tabs)/results')} />
      <ActionButton label="Review student records" detail="Check class and enrollment information" tone="#0369a1" onPress={() => router.push('/(tabs)/students')} />
      <ActionButton label="Academic reports" detail="Review school-wide learning outcomes" tone="#7c3aed" onPress={() => router.push('/(tabs)/reports')} />
    </Workspace>
  );
}

export function BursarDashboard() {
  const { user, fees } = useSchoolStore();
  const collected = fees.reduce((sum, fee) => sum + fee.paid, 0);
  const outstanding = fees.reduce((sum, fee) => sum + Math.max(0, fee.amount - fee.paid), 0);
  const pending = fees.filter((fee) => fee.status !== 'Collected').length;
  return (
    <Workspace label="Bursar" userName={user?.name ?? ''} description="Fee collection, outstanding balances, and financial reporting." tone="#694b1c">
      <View style={styles.financeTotals}>
        <View style={styles.totalPanel}><Text style={styles.muted}>Collected</Text><Text style={styles.totalValue}>{formatUGX(collected)}</Text></View>
        <View style={styles.totalPanel}><Text style={styles.muted}>Outstanding</Text><Text style={styles.totalValue}>{formatUGX(outstanding)}</Text></View>
      </View>
      <Text style={styles.sectionTitle}>Finance activities</Text>
      <ActionButton label="Review fee accounts" detail={`${pending} payments need attention`} tone="#b45309" onPress={() => router.push('/(tabs)/fees')} />
      <ActionButton label="Financial reports" detail="Review school collection totals" tone="#0369a1" onPress={() => router.push('/(tabs)/reports')} />
    </Workspace>
  );
}

export function BoardMemberDashboard() {
  const { user } = useSchoolStore();
  const [report, setReport] = useState<{ students?: number; attendanceRate?: number; feesCollected?: number; averageScore?: number } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    getReport().then((response) => setReport(response.data)).catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : 'Could not load board reports.');
    });
  }, []);
  return (
    <Workspace label="Board Member" userName={user?.name ?? ''} description="Read-only school performance and financial oversight." tone="#51365f">
      {error ? <Text style={styles.error}>{error}</Text> : <View style={styles.stats}>
        <Stat label="Students" value={report?.students !== undefined ? String(report.students) : '—'} />
        <Stat label="Attendance" value={report?.attendanceRate !== undefined ? `${report.attendanceRate}%` : '—'} />
        <Stat label="Average score" value={report?.averageScore !== undefined ? `${report.averageScore}%` : '—'} />
      </View>}
      <View style={styles.financeTotals}><View style={styles.totalPanel}><Text style={styles.muted}>Fees collected</Text><Text style={styles.totalValue}>{report?.feesCollected !== undefined ? formatUGX(report.feesCollected) : '—'}</Text></View></View>
      <Text style={styles.sectionTitle}>Governance</Text>
      <ActionButton label="Open board reports" detail="Read-only school performance summary" tone="#7c3aed" onPress={() => router.push('/(tabs)/reports')} />
    </Workspace>
  );
}

function Announcements() {
  const { announcements } = useSchoolStore();
  if (!announcements.length) return <Text style={styles.muted}>No recent notices.</Text>;
  return <>{announcements.slice(0, 4).map((item) => <View key={item.id} style={styles.notice}><Text style={styles.noticePriority}>{item.priority}</Text><Text style={styles.noticeText}>{item.text}</Text></View>)}</>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f7f5' },
  container: { padding: 20, paddingBottom: 40 },
  hero: { padding: 22, borderRadius: 14, marginBottom: 16 },
  eyebrow: { color: '#e5e7eb', fontSize: 11, fontWeight: '800', marginBottom: 8 },
  title: { color: '#ffffff', fontSize: 26, fontWeight: '800' },
  heroText: { color: '#e2e8f0', fontSize: 14, marginTop: 8 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  stat: { flex: 1, backgroundColor: '#ffffff', padding: 14, borderRadius: 12 },
  statNumber: { color: '#0f172a', fontSize: 20, fontWeight: '800' },
  statLabel: { color: '#64748b', fontSize: 12, marginTop: 5 },
  sectionTitle: { color: '#18232b', fontSize: 17, fontWeight: '800', marginTop: 20, marginBottom: 10 },
  action: { backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderLeftWidth: 4, marginBottom: 10 },
  actionLabel: { color: '#18232b', fontSize: 15, fontWeight: '800' },
  actionDetail: { color: '#65727b', fontSize: 13, marginTop: 5 },
  muted: { color: '#65727b', fontSize: 13, marginTop: 5, lineHeight: 19 },
  error: { color: '#b91c1c', padding: 12, backgroundColor: '#fee2e2', borderRadius: 10 },
  notice: { backgroundColor: '#ffffff', borderRadius: 10, padding: 14, marginBottom: 9 },
  noticePriority: { color: '#64748b', textTransform: 'uppercase', fontSize: 10, fontWeight: '800', marginBottom: 5 },
  noticeText: { color: '#1f2933', lineHeight: 20 },
  financeTotals: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  totalPanel: { flex: 1, backgroundColor: '#ffffff', padding: 15, borderRadius: 12 },
  totalValue: { color: '#694b1c', fontWeight: '800', fontSize: 17, marginTop: 10 },
});
