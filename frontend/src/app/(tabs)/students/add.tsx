import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useSchoolStore } from '../../../context/AppContext';
import { createStudent, uploadStudentDocument } from '../../../services/api';

export default function AddStudentScreen() {
  const { addStudent } = useSchoolStore();
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [guardian, setGuardian] = useState('');
  const [balance, setBalance] = useState('0');
  const [documentName, setDocumentName] = useState('');
  const [documentAsset, setDocumentAsset] = useState<{ uri: string; name: string; mimeType?: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (!result.canceled) {
      const asset = result.assets[0];
      setDocumentName(asset.name);
      setDocumentAsset({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType });
    }
  };

  const onSave = async () => {
    if (!name.trim() || !className.trim() || !guardian.trim()) {
      Alert.alert('Missing fields', 'Please complete all student details.');
      return;
    }

    try {
      setSaving(true);
      const studentInput = {
        name: name.trim(),
        className: className.trim(),
        guardian: guardian.trim(),
        balance: Number(balance) || 0,
      };
      const created = await createStudent(studentInput);
      addStudent({ ...studentInput, id: String(created.id), code: created.code, status: 'Present' });
      if (documentAsset) {
        try {
          await uploadStudentDocument(created.id, documentAsset);
        } catch (error) {
          Alert.alert(
            'Student saved; document upload failed',
            error instanceof Error ? error.message : 'The document could not be uploaded.',
            [{ text: 'OK', onPress: () => router.back() }],
          );
          return;
        }
      }
      router.back();
    } catch (error) {
      Alert.alert('Could not save student', error instanceof Error ? error.message : 'Check the server connection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Add Student</Text>

      <View style={styles.form}>
        <Text style={styles.label}>Full name</Text>
        <TextInput value={name} onChangeText={setName} style={styles.input} placeholder="Student name" />

        <Text style={styles.label}>Class</Text>
        <TextInput value={className} onChangeText={setClassName} style={styles.input} placeholder="Grade 9A" />

        <Text style={styles.label}>Guardian</Text>
        <TextInput value={guardian} onChangeText={setGuardian} style={styles.input} placeholder="Guardian name" />

        <Text style={styles.label}>Current balance (UGX)</Text>
        <TextInput
          value={balance}
          onChangeText={setBalance}
          keyboardType="numeric"
          style={styles.input}
          placeholder="0"
        />

        <Pressable style={styles.documentButton} onPress={pickDocument}>
          <Text style={styles.documentText}>{documentName || 'Attach student document'}</Text>
        </Pressable>

        <Pressable style={styles.button} onPress={onSave} disabled={saving}>
          <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Save Student'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 20, paddingBottom: 36 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a', marginBottom: 18 },
  form: { backgroundColor: '#ffffff', borderRadius: 20, padding: 18 },
  label: { marginBottom: 8, color: '#334155', fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
    color: '#0f172a',
  },
  button: {
    backgroundColor: '#15803d',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: { color: '#ffffff', fontWeight: '800' },
  documentButton: { borderWidth: 1, borderColor: '#86efac', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginBottom: 16 },
  documentText: { color: '#15803d', fontWeight: '700' },
});
