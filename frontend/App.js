import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView as ContextSafeAreaView } from 'react-native-safe-area-context';

const quickStats = [
  { label: 'Students', value: '2,486', tone: '#4f46e5' },
  { label: 'Teachers', value: '164', tone: '#0ea5e9' },
  { label: 'Attendance', value: '94.8%', tone: '#10b981' },
  { label: 'Fees Collected', value: '$184K', tone: '#f59e0b' },
];

const modules = [
  { name: 'Student Management', icon: '👨‍🎓', description: 'Profiles, enrollment, records', accent: '#4f46e5' },
  { name: 'Attendance', icon: '✅', description: 'Daily class check-ins', accent: '#10b981' },
  { name: 'Classes & Timetable', icon: '🗓️', description: 'Sections, schedules, rooms', accent: '#0ea5e9' },
  { name: 'Exams & Results', icon: '📝', description: 'Assessments and reports', accent: '#f59e0b' },
  { name: 'Fees & Payroll', icon: '💰', description: 'Collections and salaries', accent: '#ef4444' },
  { name: 'Reports & Analytics', icon: '📊', description: 'Summaries and trends', accent: '#8b5cf6' },
];

const attendanceRows = [
  { className: 'Grade 7A', present: 32, absent: 4, rate: '88.9%' },
  { className: 'Grade 8B', present: 30, absent: 2, rate: '93.8%' },
  { className: 'Grade 10C', present: 28, absent: 3, rate: '90.3%' },
];

const recentActivities = [
  'Student fee payment confirms for 14 parents.',
  'Math olympiad shortlist published for senior students.',
  'New teacher onboarding forms were approved.',
  'Mid-term exam timetable has been shared with all grades.',
];

const reportCards = [
  { title: 'Academic Score', value: '86.4%', detail: 'Average school-wide' },
  { title: 'Retention', value: '97.1%', detail: 'Annual retention' },
  { title: 'Staff Utilization', value: '89.7%', detail: 'Instructional load' },
];

export default function App() {
  const [search, setSearch] = useState('');

  const filteredModules = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return modules;
    return modules.filter((module) =>
      module.name.toLowerCase().includes(query) ||
      module.description.toLowerCase().includes(query)
    );
  }, [search]);

  return (
    <ContextSafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>School Dashboard</Text>
            <Text style={styles.title}>SMIRS</Text>
          </View>
          <TouchableOpacity style={styles.profileButton} activeOpacity={0.8}>
            <Text style={styles.profileText}>AD</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search features..."
            placeholderTextColor="#a5b4fc"
            style={styles.searchInput}
          />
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
          <TouchableOpacity>
            <Text style={styles.linkText}>View all</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.moduleGrid}>
          {filteredModules.map((module) => (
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
          <View style={styles.summaryHeader}>
            <Text style={styles.sectionTitle}>Daily Attendance</Text>
            <Text style={styles.badge}>Today</Text>
          </View>

          {attendanceRows.map((row) => (
            <View key={row.className} style={styles.rowItem}>
              <View>
                <Text style={styles.rowTitle}>{row.className}</Text>
                <Text style={styles.rowMeta}>{row.present} present · {row.absent} absent</Text>
              </View>
              <Text style={styles.rowRate}>{row.rate}</Text>
            </View>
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
          {recentActivities.map((item, index) => (
            <View key={index} style={styles.activityRow}>
              <View style={styles.dot} />
              <Text style={styles.activityText}>{item}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </ContextSafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#eff6ff',
  },
  scroll: {
    flex: 1,
  },
  container: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1d4ed8',
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 20,
    marginBottom: 18,
  },
  eyebrow: {
    color: '#dbeafe',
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
    backgroundColor: '#93c5fd',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileText: {
    color: '#0f172a',
    fontWeight: '800',
  },
  searchWrap: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 18,
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  searchInput: {
    height: 48,
    color: '#0f172a',
    fontSize: 15,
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
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  linkText: {
    color: '#2563eb',
    fontWeight: '700',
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
    backgroundColor: '#dbeafe',
    color: '#1d4ed8',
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
    backgroundColor: '#2563eb',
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
