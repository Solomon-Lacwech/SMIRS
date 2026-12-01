import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ApiUser, getAnnouncements, getCurrentUser, getFees, getResults, getStudents, getTeachers, recordAttendance, updateFee, updateResult } from '../services/api';
import { getAppSettings } from '../services/appSettings';

export type StudentStatus = 'Present' | 'Late' | 'Absent';

export type Student = {
  id: string;
  code: string;
  name: string;
  className: string;
  guardian: string;
  status: StudentStatus;
  balance: number;
};

export type FeeRecord = {
  id: string;
  title: string;
  student: string;
  amount: number;
  paid: number;
  status: 'Collected' | 'Partial' | 'Pending';
};

export type ResultRecord = {
  id: string;
  studentId: string;
  student: string;
  subject: string;
  score: number;
  grade: string;
};

export type Teacher = {
  id: string;
  name: string;
  subject: string;
  room: string;
  status: 'Available' | 'On Duty' | 'Away';
};

export type Announcement = {
  id: string;
  text: string;
  priority: 'High' | 'Medium' | 'Low';
};

type AppContextType = {
  user: ApiUser | null;
  authReady: boolean;
  setUser: (user: ApiUser | null) => void;
  students: Student[];
  fees: FeeRecord[];
  results: ResultRecord[];
  teachers: Teacher[];
  announcements: Announcement[];
  lastUpdated: string;
  markStudentStatus: (id: string, nextStatus: StudentStatus) => Promise<void>;
  settleFee: (id: string) => Promise<void>;
  updateExamScore: (id: string, score: number) => Promise<void>;
  addStudent: (student: Student) => void;
  addTeacher: (teacher: Teacher) => void;
  addAnnouncement: (text: string, priority?: Announcement['priority']) => void;
  refreshFromApi: (role?: ApiUser['role']) => Promise<void>;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [results, setResults] = useState<ResultRecord[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string>(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const sessionLoaded = useRef(false);

  const markStudentStatus = async (id: string, nextStatus: StudentStatus) => {
    await recordAttendance(id, nextStatus);
    setStudents((current) =>
      current.map((student) =>
        student.id === id ? { ...student, status: nextStatus } : student
      )
    );
    setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  const settleFee = async (id: string) => {
    const fee = fees.find((item) => item.id === id);
    if (!fee) return;
    await updateFee(id, fee.amount, 'Collected');
    setFees((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        const nextPaid = item.amount;
        return {
          ...item,
          paid: nextPaid,
          status: 'Collected',
        };
      })
    );
    setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  const updateExamScore = async (id: string, score: number) => {
    const nextScore = Math.max(0, Math.min(100, score));
    await updateResult(id, nextScore);
    setResults((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          score: nextScore,
          grade: nextScore >= 90 ? 'A' : nextScore >= 80 ? 'B+' : nextScore >= 70 ? 'B' : 'C',
        };
      })
    );
    setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  const addStudent = (student: Student) => {
    setStudents((current) => [student, ...current]);
    setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  const addTeacher = (teacher: Teacher) => {
    setTeachers((current) => [teacher, ...current]);
    setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  const addAnnouncement = (text: string, priority: Announcement['priority'] = 'Medium') => {
    setAnnouncements((current) => [{
      id: `ann-${Date.now()}`,
      text,
      priority,
    }, ...current].slice(0, 6));
    setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  const refreshFromApi = useCallback(async (role: ApiUser['role'] = user?.role ?? 'administrator') => {
    setStudents([]);
    setFees([]);
    setResults([]);
    setTeachers([]);
    setAnnouncements([]);

    const announcementResponse = await getAnnouncements<Announcement>();
    setAnnouncements(announcementResponse.data);
    const requests: Promise<unknown>[] = [];
    const canReviewAcademicRecords = [
      'administrator',
      'head_teacher',
      'deputy_head_teacher',
      'director_of_studies',
    ].includes(role);
    const canReviewFinance = ['administrator', 'bursar'].includes(role);
    const canSelectStudentsForFees = role === 'bursar';
    if (canReviewAcademicRecords || canSelectStudentsForFees) {
      requests.push(getStudents<{ id: string; code: string; name: string; className: string; guardian: string; status: StudentStatus; balance: number }>());
    }
    if (canReviewAcademicRecords) {
      requests.push(
        getTeachers<Teacher>(),
        getResults<ResultRecord>(),
      );
    }
    if (canReviewFinance) requests.push(getFees<FeeRecord>());
    const responses = await Promise.all(requests);
    let responseIndex = 0;
    if (canReviewAcademicRecords || canSelectStudentsForFees) {
      const studentResponse = responses[responseIndex++] as { data: { id: string; code: string; name: string; className: string; guardian: string; status: StudentStatus; balance: number }[] };
      setStudents(studentResponse.data.map((student) => ({
        id: student.id,
        code: student.code,
        name: student.name,
        className: student.className,
        guardian: student.guardian,
        status: student.status,
        balance: Number(student.balance) || 0,
      })));
      if (!canReviewAcademicRecords) {
        setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    }
    if (canReviewAcademicRecords) {
      const teacherResponse = responses[responseIndex++] as { data: Teacher[] };
      const resultResponse = responses[responseIndex++] as { data: ResultRecord[] };
      setTeachers(teacherResponse.data);
      setResults(resultResponse.data.map((result) => ({ ...result, score: Number(result.score) })));
    }
    if (canReviewFinance) {
      const feeResponse = responses[responseIndex] as { data: FeeRecord[] };
      setFees(feeResponse.data.map((fee) => ({ ...fee, amount: Number(fee.amount), paid: Number(fee.paid) })));
    }
    setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }, [user?.role]);

  useEffect(() => {
    if (sessionLoaded.current) return;
    sessionLoaded.current = true;

    const loadUser = async () => {
      let restoredUser: ApiUser | null = null;
      try {
        restoredUser = await getCurrentUser();
        if (restoredUser) setUser(restoredUser);
      } catch (error) {
        console.warn('Failed to restore session', error);
      } finally {
        setAuthReady(true);
      }

      if (restoredUser) {
        try {
          await refreshFromApi(restoredUser.role);
        } catch (error) {
          console.warn('Failed to refresh records after restoring session', error);
        }
      }
    };

    loadUser();
  }, [refreshFromApi]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    getAppSettings().then((settings) => {
      if (active && settings.autoSync) {
        timer = setInterval(async () => {
          const currentSettings = await getAppSettings();
          if (!currentSettings.autoSync) return;
          refreshFromApi(user.role).catch((error) => console.warn('Auto-sync failed', error));
        }, 60000);
      }
    }).catch((error) => console.warn('Could not load app settings', error));
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [refreshFromApi, user]);

  return <AppContext.Provider value={{ user, authReady, setUser, students, fees, results, teachers, announcements, lastUpdated, markStudentStatus, settleFee, updateExamScore, addStudent, addTeacher, addAnnouncement, refreshFromApi }}>{children}</AppContext.Provider>;
}

export function useSchoolStore() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useSchoolStore must be used within AppProvider');
  }
  return context;
}
