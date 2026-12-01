import { Redirect, Tabs, useSegments } from 'expo-router';
import { Text, View } from 'react-native';
import { ApiUser } from '../../services/api';
import { useSchoolStore } from '../../context/AppContext';

const roleTabs: Record<ApiUser['role'], string[]> = {
  administrator: ['index', 'students', 'teachers', 'attendance', 'fees', 'results', 'reports', 'settings', 'admin'],
  head_teacher: ['index', 'students', 'teachers', 'attendance', 'results', 'reports', 'settings'],
  deputy_head_teacher: ['index', 'students', 'attendance', 'results', 'reports', 'settings'],
  director_of_studies: ['index', 'students', 'results', 'reports', 'settings'],
  bursar: ['index', 'fees', 'reports', 'settings'],
  board_member: ['index', 'reports', 'settings'],
};

const studentEditors: ApiUser['role'][] = ['administrator', 'head_teacher'];

function TabIcon({ label, active }: { label: string; active: boolean }) {
  const iconMap: Record<string, string> = {
    Dashboard: '\uD83C\uDFE0',
    Students: '\uD83C\uDF93',
    Teachers: '\uD83D\uDC69',
    Attendance: '\u2705',
    Fees: '\uD83D\uDCB0',
    Results: '\uD83D\uDCDD',
    Reports: '\uD83D\uDCCA',
    Settings: '\u2699\uFE0F',
    Admin: '\u2699\uFE0F',
  };

  return <Text style={{ fontSize: 18, opacity: active ? 1 : 0.7 }}>{iconMap[label]}</Text>;
}

export default function TabsLayout() {
  const { user, authReady } = useSchoolStore();
  const segments = useSegments() as string[];

  if (!authReady) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text>Loading session...</Text></View>;
  if (!user) return <Redirect href="/" />;

  const route = String(segments[1] ?? 'index');
  if (!roleTabs[user.role].includes(route)) return <Redirect href="/(tabs)" />;
  const nestedRoute = String(segments[2] ?? '');
  if (nestedRoute === 'add' && route === 'students' && !studentEditors.includes(user.role)) return <Redirect href="/(tabs)/students" />;
  if (nestedRoute === 'add' && route === 'teachers' && !['administrator', 'head_teacher'].includes(user.role)) return <Redirect href="/(tabs)/teachers" />;

  const canSee = (name: string) => roleTabs[user.role].includes(name);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#22c55e',
        tabBarInactiveTintColor: '#64748b',
        tabBarStyle: {
          backgroundColor: '#ffffff',
          borderTopWidth: 0,
          height: 72,
          paddingTop: 10,
          paddingBottom: 12,
          shadowColor: '#0f172a',
          shadowOpacity: 0.08,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: -4 },
          elevation: 8,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ focused }) => <TabIcon label="Dashboard" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="students"
        options={{
          href: canSee('students') ? undefined : null,
          title: 'Students',
          tabBarIcon: ({ focused }) => <TabIcon label="Students" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="teachers"
        options={{
          href: canSee('teachers') ? undefined : null,
          title: 'Teachers',
          tabBarIcon: ({ focused }) => <TabIcon label="Teachers" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          href: canSee('attendance') ? undefined : null,
          title: 'Attendance',
          tabBarIcon: ({ focused }) => <TabIcon label="Attendance" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="fees"
        options={{
          href: canSee('fees') ? undefined : null,
          title: 'Fees',
          tabBarIcon: ({ focused }) => <TabIcon label="Fees" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="results"
        options={{
          href: canSee('results') ? undefined : null,
          title: 'Results',
          tabBarIcon: ({ focused }) => <TabIcon label="Results" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          href: canSee('reports') ? undefined : null,
          title: 'Reports',
          tabBarIcon: ({ focused }) => <TabIcon label="Reports" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ focused }) => <TabIcon label="Settings" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="admin"
        options={{
          href: canSee('admin') ? undefined : null,
          title: 'Admin',
          tabBarIcon: ({ focused }) => <TabIcon label="Admin" active={focused} />,
        }}
      />
    </Tabs>
  );
}
