import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useState } from 'react';
import { useSchoolStore } from '../../context/AppContext';
import { formatUGX } from '../../services/currency';
import { createFee } from '../../services/api';

export default function FeesScreen() {
  const { user, students, fees, settleFee, refreshFromApi } = useSchoolStore();
  const canEnterFinance = ['administrator', 'bursar'].includes(user?.role ?? 'board_member');
  const [title, setTitle] = useState('');
  const [studentId, setStudentId] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const totalCollected = fees.reduce((sum, item) => sum + item.paid, 0);

  const onCreateFee = async () => {
    if (!title.trim() || !studentId.trim() || Number(amount) <= 0) {
      Alert.alert('Missing fee details', 'Enter a title, student ID, and positive amount.');
      return;
    }
    try {
      setSaving(true);
      await createFee({ title, studentId, amount: Number(amount) });
      setTitle('');
      setStudentId('');
      setAmount('');
      await refreshFromApi(user?.role);
    } catch (error) {
      Alert.alert('Could not save fee', error instanceof Error ? error.message : 'Server unavailable.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Fees & Payroll</Text>
      {canEnterFinance && <View style={styles.form}>
        <Text style={styles.formTitle}>Add fee record</Text>
        <TextInput value={title} onChangeText={setTitle} style={styles.input} placeholder="Fee title" />
        <TextInput value={studentId} onChangeText={setStudentId} style={styles.input} placeholder={`Student ID (${students.length} available)`} keyboardType="numeric" />
        <TextInput value={amount} onChangeText={setAmount} style={styles.input} placeholder="Amount (UGX)" keyboardType="numeric" />
        <TouchableOpacity style={styles.addButton} onPress={onCreateFee} disabled={saving}><Text style={styles.addText}>{saving ? 'Saving...' : 'Add fee'}</Text></TouchableOpacity>
      </View>}

      <View style={styles.totalCard}>
        <Text style={styles.label}>Total collected</Text>
        <Text style={styles.value}>{formatUGX(totalCollected)}</Text>
      </View>

      {fees.map((item) => (
        <View key={item.id} style={styles.card}>
          <View>
            <Text style={styles.name}>{item.title}</Text>
            <Text style={styles.amount}>{item.student}</Text>
            <Text style={styles.amount}>{formatUGX(item.amount)}</Text>
          </View>
          <View style={styles.actions}>
            <Text style={[styles.status, item.status === 'Collected' ? styles.success : item.status === 'Pending' ? styles.pending : styles.partial]}>
              {item.status}
            </Text>
            {canEnterFinance && item.status !== 'Collected' && (
              <TouchableOpacity style={styles.payButton} onPress={() => settleFee(item.id)}>
                <Text style={styles.payText}>Mark paid</Text>
              </TouchableOpacity>
            )}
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
  totalCard: {
    backgroundColor: '#10b981',
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
  },
  label: { color: '#ecfdf5', fontSize: 13 },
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
  name: { color: '#0f172a', fontWeight: '700', fontSize: 16 },
  amount: { color: '#64748b', marginTop: 5, fontSize: 13 },
  actions: { alignItems: 'flex-end', gap: 8 },
  status: { fontWeight: '700', fontSize: 11, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
  success: { backgroundColor: '#dcfce7', color: '#15803d' },
  pending: { backgroundColor: '#fef3c7', color: '#b45309' },
  partial: { backgroundColor: '#dcfce7', color: '#15803d' },
  payButton: { backgroundColor: '#dcfce7', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  payText: { color: '#15803d', fontWeight: '800', fontSize: 11 },
  form: { backgroundColor: '#ffffff', borderRadius: 18, padding: 16, marginBottom: 18 },
  formTitle: { color: '#0f172a', fontWeight: '800', fontSize: 16, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10, color: '#0f172a' },
  addButton: { backgroundColor: '#15803d', borderRadius: 10, alignItems: 'center', paddingVertical: 12 },
  addText: { color: '#ffffff', fontWeight: '800' },
});
