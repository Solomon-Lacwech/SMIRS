import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const USER_ROLES = [
  'administrator',
  'head_teacher',
  'deputy_head_teacher',
  'director_of_studies',
  'bursar',
  'board_member',
] as const;

export const REGISTRATION_ROLES = [...USER_ROLES] as const;

export const REQUESTABLE_ROLES = [
  'head_teacher',
  'deputy_head_teacher',
  'director_of_studies',
  'bursar',
  'board_member',
] as const;

export type UserRole = typeof USER_ROLES[number];
export type RegistrationRole = typeof REGISTRATION_ROLES[number];
export type RequestableRole = typeof REQUESTABLE_ROLES[number];
export type ApiUser = { id: string; name: string; email: string; role: UserRole };
export type ManagedUser = Omit<ApiUser, 'role'> & { role: string; isActive: boolean; createdAt: string };
export type AccessRequest = { id: string; name: string; email: string; role: UserRole; createdAt: string };

export const ROLE_LABELS: Record<UserRole, string> = {
  administrator: 'Administrator',
  head_teacher: 'Head Teacher',
  deputy_head_teacher: 'Deputy Head Teacher',
  director_of_studies: 'Director of Studies',
  bursar: 'Bursar',
  board_member: 'Board Member',
};

const DEFAULT_API_BASE_URL = Platform.OS === 'android'
  ? 'http://10.0.2.2/SMIRS/backend/api/index.php'
  : 'http://localhost/SMIRS/backend/api/index.php';

const DEFAULT_API_BASE_URLS = Array.from(new Set([
  DEFAULT_API_BASE_URL,
  'http://localhost/SMIRS/backend/api/index.php',
  'http://10.0.2.2/SMIRS/backend/api/index.php',
]));

const CONFIGURED_API_BASE_URL = typeof process.env.EXPO_PUBLIC_SMIRS_API_URL === 'string'
  ? process.env.EXPO_PUBLIC_SMIRS_API_URL.trim().replace(/\/+$/, '')
  : '';

const API_BASE_URLS = (CONFIGURED_API_BASE_URL
  ? [CONFIGURED_API_BASE_URL]
  : Platform.OS === 'web'
    ? DEFAULT_API_BASE_URLS
    : [DEFAULT_API_BASE_URL])
  .filter((value): value is string => value.length > 0)
  .map((value) => value.trim().replace(/\/+$/, ''));

const API_BASE_URL = API_BASE_URLS[0] ?? DEFAULT_API_BASE_URLS[0];
const SESSION_TOKEN_KEY = 'smirs.token';
const USER_KEY = 'smirs.user';

function getRequestUrl(action: string, baseUrl = API_BASE_URL) {
  return `${baseUrl}?action=${encodeURIComponent(action)}`;
}

async function readStoredToken() {
  return AsyncStorage.getItem(SESSION_TOKEN_KEY);
}

async function writeSession(user: ApiUser, token: string) {
  await AsyncStorage.setItem(SESSION_TOKEN_KEY, token);
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
}

async function clearSession() {
  await AsyncStorage.removeItem(USER_KEY);
  await AsyncStorage.removeItem(SESSION_TOKEN_KEY);
}

async function apiRequest<T>(action: string, options: { method?: string; body?: unknown; formData?: FormData } = {}): Promise<T> {
  const token = await readStoredToken();
  const isFormData = !!options.formData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  if (!isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response | undefined;
  let lastNetworkError: unknown;
  for (const baseUrl of API_BASE_URLS) {
    try {
      response = await fetch(getRequestUrl(action, baseUrl), {
        method: options.method ?? 'GET',
        headers,
        body: isFormData ? options.formData : options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
      break;
    } catch (error) {
      lastNetworkError = error;
    }
  }

  if (!response) {
    const message = lastNetworkError instanceof Error ? lastNetworkError.message : 'Network request failed.';
    throw new Error(`Could not reach the SMIRS server at ${API_BASE_URL}. ${message}`);
  }

  const rawText = await response.text();
  let parsed: { error?: string; message?: string } & Record<string, unknown> = {};
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as typeof parsed;
    } catch {
      throw new Error(`The SMIRS server returned an invalid response (HTTP ${response.status}).`);
    }
  }

  if (!response.ok) {
    const message = parsed?.error ?? parsed?.message ?? 'The SMIRS server could not complete the request.';
    throw new ApiError(message, response.status);
  }

  return parsed as T;
}

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function getCurrentUser(): Promise<ApiUser | null> {
  const stored = await AsyncStorage.getItem(USER_KEY);
  if (!stored) return null;

  let cachedUser: Partial<ApiUser>;
  try {
    cachedUser = JSON.parse(stored) as Partial<ApiUser>;
  } catch {
    await clearSession();
    return null;
  }
  if (!cachedUser?.id || !cachedUser?.name || !cachedUser?.email || !cachedUser?.role) {
    await clearSession();
    return null;
  }

  try {
    const response = await apiRequest<{ user: ApiUser }>('me');
    const user = { ...response.user, id: String(response.user.id) };
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
    return user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await clearSession();
      return null;
    }
    throw error;
  }
}

export async function getProfile() {
  const response = await apiRequest<{ user: ApiUser }>('profile');
  const user = { ...response.user, id: String(response.user.id) };
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export async function updateProfile(input: { name: string; email: string; currentPassword?: string; newPassword?: string }) {
  const response = await apiRequest<{ user: ApiUser }>('profile', {
    method: 'PUT',
    body: {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      ...(input.currentPassword ? { currentPassword: input.currentPassword } : {}),
      ...(input.newPassword ? { newPassword: input.newPassword } : {}),
    },
  });
  const user = { ...response.user, id: String(response.user.id) };
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export async function login(email: string, password: string) {
  const response = await apiRequest<{ token: string; user: ApiUser }>('login', {
    method: 'POST',
    body: { email: email.trim(), password },
  });

  const user = { ...response.user, id: String(response.user.id) };
  await writeSession(user, response.token);
  return user;
}

export async function requestAccess(input: { name: string; email: string; password: string; role: RequestableRole }) {
  if (!REQUESTABLE_ROLES.includes(input.role)) throw new Error('Choose a valid staff role.');
  if (input.password.length < 12) throw new Error('Password must be at least 12 characters.');

  const response = await apiRequest<{ ok?: boolean; message: string }>('register', {
    method: 'POST',
    body: {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      password: input.password,
      role: input.role,
    },
  });

  return {
    ok: response.ok ?? true,
    message: response.message ?? 'Request submitted. An administrator must approve it before you can sign in.',
  };
}

export async function bootstrapAdministrator(input: { name: string; email: string; password: string }) {
  if (input.password.length < 12) throw new Error('Password must be at least 12 characters.');

  const response = await apiRequest<{ ok?: boolean; message: string }>('bootstrap-admin', {
    method: 'POST',
    body: {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      password: input.password,
    },
  });

  return {
    ok: response.ok ?? true,
    message: response.message ?? 'Administrator account created. You can now sign in.',
  };
}

export async function getAccessRequests() {
  const response = await apiRequest<{ data: { id: number; name: string; email: string; role: UserRole; createdAt: string }[] }>('access-requests');
  return {
    data: (response.data ?? []).map((request) => ({
      id: String(request.id),
      name: request.name,
      email: request.email,
      role: request.role,
      createdAt: request.createdAt,
    })),
  };
}

export async function resolveAccessRequest(id: string, decision: 'approve' | 'reject') {
  const response = await apiRequest<{ ok?: boolean; status?: 'approved' | 'rejected' }>('access-requests', {
    method: 'PUT',
    body: { id: Number(id), decision },
  });
  return {
    ok: response.ok ?? true,
    status: response.status ?? (decision === 'approve' ? 'approved' : 'rejected'),
  };
}

export async function logout() {
  try {
    await apiRequest<{ ok: true }>('logout', { method: 'POST' });
  } finally {
    await clearSession();
  }
}

export async function getStudents<T>() {
  const response = await apiRequest<{ data: (T & { id: string; balance?: number })[] }>('students');
  return {
    data: (response.data ?? []).map((student) => ({
      ...student,
      balance: Number((student as { balance?: number }).balance ?? 0),
    })) as T[],
  };
}

export async function getTeachers<T>() {
  const response = await apiRequest<{ data: T[] }>('teachers');
  return { data: response.data ?? [] };
}

export async function getFees<T>() {
  const response = await apiRequest<{ data: T[] }>('fees');
  return { data: response.data ?? [] };
}

export async function getResults<T>() {
  const response = await apiRequest<{ data: (T & { student?: string; studentId?: string })[] }>('results');
  return { data: response.data ?? [] };
}

export async function getAnnouncements<T>() {
  const response = await apiRequest<{ data: T[] }>('announcements');
  return { data: response.data ?? [] };
}

export async function getUsers() {
  const response = await apiRequest<{ data: { id: number; name: string; email: string; role: string; isActive: boolean; createdAt: string }[] }>('users');
  return {
    data: (response.data ?? []).map((user) => ({
      id: String(user.id),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: Boolean(user.isActive),
      createdAt: user.createdAt,
    })),
  };
}

export async function createUser(input: { name: string; email: string; password: string; role: UserRole }) {
  if (!USER_ROLES.includes(input.role)) throw new Error('Choose a valid staff role.');
  if (input.password.length < 8) throw new Error('Password must be at least 8 characters.');

  const response = await apiRequest<{ id: number }>('users', {
    method: 'POST',
    body: {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      password: input.password,
      role: input.role,
    },
  });

  return { id: String(response.id) };
}

export async function resetUserPassword(id: string, newPassword: string) {
  if (newPassword.length < 12) throw new Error('New password must be at least 12 characters.');
  const response = await apiRequest<{ ok: boolean; message: string }>('users', {
    method: 'PUT',
    body: { id: Number(id), newPassword },
  });
  return response;
}

export async function createStudent(student: { name: string; className: string; guardian: string; balance: number }) {
  const response = await apiRequest<{ id: number; code: string }>('students', {
    method: 'POST',
    body: {
      name: student.name.trim(),
      className: student.className.trim(),
      guardian: student.guardian.trim(),
      balance: Number(student.balance) || 0,
    },
  });

  return { id: String(response.id), code: response.code };
}

export async function createTeacher(teacher: { name: string; subject: string; room: string }) {
  const response = await apiRequest<{ id: number; code: string }>('teachers', {
    method: 'POST',
    body: {
      name: teacher.name.trim(),
      subject: teacher.subject.trim(),
      room: teacher.room.trim(),
    },
  });

  return { id: String(response.id), code: response.code };
}

export async function createResult(input: { studentId: string; subject: string; score: number; term?: string }) {
  const response = await apiRequest<{ id: number; grade: string }>('results', {
    method: 'POST',
    body: {
      studentId: Number(input.studentId),
      subject: input.subject.trim(),
      score: Number(input.score),
      term: input.term ?? 'Current Term',
    },
  });

  return { id: String(response.id), grade: response.grade };
}

export async function updateResult(id: string, score: number) {
  const response = await apiRequest<{ ok?: boolean; grade?: string }>('results', {
    method: 'PUT',
    body: {
      id: Number(id),
      score: Math.max(0, Math.min(100, score)),
    },
  });
  return { ok: response.ok ?? true, grade: response.grade ?? 'C' };
}

export async function updateFee(id: string, paid: number, status: 'Collected' | 'Partial' | 'Pending') {
  await apiRequest('fees', {
    method: 'PUT',
    body: {
      id: Number(id),
      paid: Number(paid),
      status,
    },
  });
  return { ok: true };
}

export async function createFee(input: { title: string; studentId: string; amount: number; paid?: number; status?: 'Collected' | 'Partial' | 'Pending' }) {
  const response = await apiRequest<{ id: number }>('fees', {
    method: 'POST',
    body: {
      title: input.title.trim(),
      studentId: Number(input.studentId),
      amount: Number(input.amount),
      paid: Number(input.paid ?? 0),
      status: input.status ?? 'Pending',
    },
  });
  return { id: String(response.id) };
}

export async function uploadStudentDocument(studentId: string, asset: { uri: string; name: string; mimeType?: string }) {
  const mimeType = asset.mimeType || 'application/octet-stream';
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(mimeType)) {
    throw new Error('Only PDF, JPG, and PNG documents are allowed.');
  }

  const formData = new FormData();
  formData.append('studentId', String(studentId));
  formData.append('document', {
    uri: asset.uri,
    name: asset.name,
    type: mimeType,
  } as unknown as Blob);

  const response = await apiRequest<{ url?: string; path?: string }>('student-document', {
    method: 'POST',
    formData,
  });

  return { path: response.url ?? response.path ?? '' };
}

export async function recordAttendance(studentId: string, status: 'Present' | 'Late' | 'Absent') {
  await apiRequest('attendance', {
    method: 'POST',
    body: {
      studentId: Number(studentId),
      status,
    },
  });
  return { ok: true };
}

export async function registerPushToken(token: string) {
  await apiRequest('push-token', {
    method: 'POST',
    body: {
      token,
      platform: Platform.OS,
    },
  });
  return { ok: true };
}

export async function getReport() {
  return apiRequest<{ data: Record<string, number | string | undefined> }>('report');
}
