import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useState } from 'react';
import { useSchoolStore } from '../../context/AppContext';
import { createResult } from '../../services/api';

export default function ResultsScreen() {
  const { user, students, results, updateExamScore, refreshFromApi } = useSchoolStore();
  const canEnterResults = ['administrator', 'director_of_studies'].includes(user?.role ?? 'board_member');
  const [studentId, setStudentId] = useState('');
  const [subject, setSubject] = useState('');
  const [score, setScore] = useState('');
  const [term, setTerm] = useState('Current Term');
  const [saving, setSaving] = useState(false);

  const onCreateResult = async () => {
    if (!studentId.trim() || !subject.trim() || Number(score) < 0 || Number(score) > 100) {
      Alert.alert('Missing result details', 'Enter a student ID, subject, and score from 0 to 100.');
      return;
    }
    try {
      setSaving(true);
      await createResult({ studentId, subject, score: Number(score), term });
      setStudentId('');
      setSubject('');
      setScore('');
      await refreshFromApi(user?.role);
    } catch (error) {
      Alert.alert('Could not save result', error instanceof Error ? error.message : 'Server unavailable.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Exam Results</Text>
      {canEnterResults && <View style={styles.form}>
        <Text style={styles.formTitle}>Add academic result</Text>
        <TextInput value={studentId} onChangeText={setStudentId} style={styles.input} placeholder={`Student ID (${students.length} available)`} keyboardType="numeric" />
        <TextInput value={subject} onChangeText={setSubject} style={styles.input} placeholder="Subject" />
        <TextInput value={score} onChangeText={setScore} style={styles.input} placeholder="Score (0-100)" keyboardType="numeric" />
        <TextInput value={term} onChangeText={setTerm} style={styles.input} placeholder="Term" />
        <TouchableOpacity style={styles.addButton} onPress={onCreateResult} disabled={saving}><Text style={styles.addText}>{saving ? 'Saving...' : 'Add result'}</Text></TouchableOpacity>
      </View>}

      <View style={styles.summaryCard}>
        <Text style={styles.label}>Average score</Text>
        <Text style={styles.value}>{results.length ? Math.round(results.reduce((sum, item) => sum + item.score, 0) / results.length) : 0}%</Text>
      </View>

      {results.map((item) => (
        <View key={item.id} style={styles.card}>
          <View>
            <Text style={styles.subject}>{item.subject}</Text>
            <Text style={styles.score}>{item.score}%</Text>
          </View>
          <View style={styles.controls}>
            <View style={styles.gradeBadge}><Text style={styles.gradeText}>{item.grade}</Text></View>
            {canEnterResults && <TouchableOpacity style={styles.updateButton} onPress={() => updateExamScore(item.id, item.score + 2)}>
              <Text style={styles.updateText}>+2</Text>
            </TouchableOpacity>}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 36 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a', marginBottom: 18 },
  summaryCard: {
    backgroundColor: '#f59e0b',
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
  },
  label: { color: '#fff7ed', fontSize: 13 },
  value: { color: '#ffffff', fontSize: 32, fontWeight: '800', marginTop: 10 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  subject: { color: '#0f172a', fontWeight: '800', fontSize: 16 },
  score: { color: '#64748b', marginTop: 5, fontSize: 13 },
  gradeBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeText: { color: '#b45309', fontWeight: '800' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  updateButton: { backgroundColor: '#dcfce7', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  updateText: { color: '#15803d', fontWeight: '800' },
  form: { backgroundColor: '#ffffff', borderRadius: 18, padding: 16, marginBottom: 18 },
  formTitle: { color: '#0f172a', fontWeight: '800', fontSize: 16, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10, color: '#0f172a' },
  addButton: { backgroundColor: '#15803d', borderRadius: 10, alignItems: 'center', paddingVertical: 12 },
  addText: { color: '#ffffff', fontWeight: '800' },
});
