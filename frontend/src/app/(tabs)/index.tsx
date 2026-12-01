import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSchoolStore } from '../../context/AppContext';
import { formatUGX } from '../../services/currency';
import {
  BoardMemberDashboard,
  BursarDashboard,
  DeputyHeadTeacherDashboard,
  DirectorOfStudiesDashboard,
  HeadTeacherDashboard,
} from '../../components/RoleDashboards';

const modules = [
  { name: 'Student Management', icon: '\uD83C\uDF93', description: 'Profiles, enrollment, records', accent: '#166534' },
  { name: 'Attendance', icon: '\u2705', description: 'Daily class check-ins', accent: '#10b981' },
  { name: 'Classes & Timetable', icon: '\uD83D\uDCC5', description: 'Sections, schedules, rooms', accent: '#059669' },
  { name: 'Exams & Results', icon: '\uD83D\uDCDD', description: 'Assessments and reports', accent: '#f59e0b' },
  { name: 'Fees & Payroll', icon: '\uD83D\uDCB0', description: 'Collections and salaries', accent: '#ef4444' },
  { name: 'Reports & Analytics', icon: '\uD83D\uDCCA', description: 'Summaries and trends', accent: '#8b5cf6' },
];

export default function DashboardScreen() {
  const { user, students, teachers, fees, results, announcements, lastUpdated } = useSchoolStore();

  const presentCount = students.filter((student) => student.status === 'Present').length;
  const totalCollected = fees.reduce((sum, fee) => sum + fee.paid, 0);
  const averageScore = results.length
    ? Math.round(results.reduce((sum, item) => sum + item.score, 0) / results.length)
    : 0;
  const attendanceRate = students.length
    ? Math.round((presentCount / students.length) * 100)
    : 0;

  const quickStats = [
    { label: 'Students', value: students.length.toString(), tone: '#166534' },
    { label: 'Teachers', value: teachers.length.toString(), tone: '#059669' },
    { label: 'Attendance', value: `${attendanceRate}%`, tone: '#10b981' },
    { label: 'Fees Collected', value: formatUGX(totalCollected), tone: '#f59e0b' },
  ];

  const reportCards = [
    { title: 'Academic Score', value: `${averageScore}%`, detail: `${results.length} recorded results` },
    { title: 'Students with balance', value: students.filter((student) => student.balance > 0).length.toString(), detail: 'Based on current student records' },
    { title: 'Announcements', value: announcements.length.toString(), detail: 'Current school notices' },
  ];

  if (user?.role === 'head_teacher') return <HeadTeacherDashboard />;
  if (user?.role === 'deputy_head_teacher') return <DeputyHeadTeacherDashboard />;
  if (user?.role === 'director_of_studies') return <DirectorOfStudiesDashboard />;
  if (user?.role === 'bursar') return <BursarDashboard />;
  if (user?.role === 'board_member') return <BoardMemberDashboard />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>School Dashboard</Text>
          <Text style={styles.title}>SMIRS</Text>
        </View>
        <View style={styles.metaWrap}>
          <Text style={styles.metaText}>Updated {lastUpdated}</Text>
          <TouchableOpacity style={styles.profileButton} activeOpacity={0.8}>
            <Text style={styles.profileText}>AD</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsGrid}>
        {quickStats.map((stat) => (
          <View key={stat.label} style={[styles.statCard, { borderColor: stat.tone + '55' }]}>
            <Text style={[styles.statValue, { color: stat.tone }]}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Core Modules</Text>
      </View>

      <View style={styles.moduleGrid}>
        {modules.map((module) => (
          <TouchableOpacity
            key={module.name}
            activeOpacity={0.8}
            style={[styles.moduleCard, { borderTopColor: module.accent }]}
          >
            <View style={[styles.iconWrap, { backgroundColor: module.accent + '22' }]}>
              <Text style={styles.iconText}>{module.icon}</Text>
            </View>
            <Text style={styles.moduleName}>{module.name}</Text>
            <Text style={styles.moduleDescription}>{module.description}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.summaryPanel}>
        <Text style={styles.sectionTitle}>School Overview</Text>
        <View style={styles.reportGrid}>
          {reportCards.map((card) => (
            <View key={card.title} style={styles.reportCard}>
              <Text style={styles.reportTitle}>{card.title}</Text>
              <Text style={styles.reportValue}>{card.value}</Text>
              <Text style={styles.reportDetail}>{card.detail}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.summaryPanel}>
        <Text style={styles.sectionTitle}>Recent Activities</Text>
        {announcements.map((item) => (
          <View key={item.id} style={styles.activityRow}>
            <View style={styles.dot} />
            <Text style={styles.activityText}>{item.text}</Text>
          </View>
        ))}
      </View>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#15803d',
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 20,
    marginBottom: 18,
  },
  metaWrap: { alignItems: 'flex-end' },
  metaText: { color: '#dcfce7', fontSize: 11, marginBottom: 8 },
  eyebrow: {
    color: '#dcfce7',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  title: {
    color: '#ffffff',
    fontSize: 30,
    fontWeight: '800',
    marginTop: 5,
  },
  profileButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#86efac',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileText: {
    color: '#0f172a',
    fontWeight: '800',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  statCard: {
    width: '48%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 18,
    paddingHorizontal: 14,
    marginBottom: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
  },
  statLabel: {
    marginTop: 8,
    color: '#475569',
    fontSize: 13,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  moduleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  moduleCard: {
    width: '48%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderTopWidth: 5,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconText: {
    fontSize: 21,
  },
  moduleName: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 6,
  },
  moduleDescription: {
    color: '#64748b',
    fontSize: 12,
    lineHeight: 18,
  },
  summaryPanel: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  badge: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  rowItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  rowTitle: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 15,
  },
  rowMeta: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 4,
  },
  rowRate: {
    color: '#16a34a',
    fontWeight: '800',
    fontSize: 15,
  },
  reportGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  reportCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 14,
    marginRight: 8,
  },
  reportTitle: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700',
  },
  reportValue: {
    color: '#0f172a',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 8,
  },
  reportDetail: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 6,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 12,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16a34a',
    marginTop: 7,
    marginRight: 10,
  },
  activityText: {
    flex: 1,
    color: '#334155',
    fontSize: 14,
    lineHeight: 22,
  },
});
