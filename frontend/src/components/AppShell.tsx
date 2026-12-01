import { View, Text, StyleSheet } from 'react-native';

export default function AppShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <View style={styles.shell}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f0fdf4' },
  header: {
    backgroundColor: '#15803d',
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
  },
  title: { color: '#ffffff', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#dcfce7', marginTop: 6, fontSize: 13 },
});
