import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSchoolStore } from '../../../context/AppContext';
import { createTeacher } from '../../../services/api';

export default function AddTeacherScreen() {
  const { addTeacher } = useSchoolStore();
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [room, setRoom] = useState('');
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    if (!name.trim() || !subject.trim() || !room.trim()) {
      Alert.alert('Missing fields', 'Enter the teacher name, subject, and room.');
      return;
    }

    try {
      setSaving(true);
      const teacher = {
        name: name.trim(),
        subject: subject.trim(),
        room: room.trim(),
      };
      const created = await createTeacher(teacher);
      addTeacher({ id: created.code || String(created.id), ...teacher, status: 'Available' });
      router.back();
    } catch (error) {
      Alert.alert('Could not save teacher', error instanceof Error ? error.message : 'Check the server connection and admin permissions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Add Teacher</Text>
      <View style={styles.form}>
        <Text style={styles.label}>Full name</Text>
        <TextInput value={name} onChangeText={setName} style={styles.input} placeholder="Teacher name" autoCapitalize="words" />

        <Text style={styles.label}>Subject</Text>
        <TextInput value={subject} onChangeText={setSubject} style={styles.input} placeholder="Subject taught" />

        <Text style={styles.label}>Room</Text>
        <TextInput value={room} onChangeText={setRoom} style={styles.input} placeholder="Room or office" />

        <Pressable style={[styles.button, saving && styles.buttonDisabled]} onPress={onSave} disabled={saving}>
          <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Save Teacher'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 36 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a', marginBottom: 18 },
  form: { backgroundColor: '#ffffff', borderRadius: 16, padding: 18 },
  label: { marginBottom: 8, color: '#334155', fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
    color: '#0f172a',
  },
  button: { backgroundColor: '#15803d', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: '#ffffff', fontWeight: '800' },
});