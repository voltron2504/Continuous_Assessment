import { Role, Faculty, Student } from '../types/types';

export const handleDevLogin = (
  role: Role,
  data: any,
  faculty: Faculty[],
  students: Student[],
): { success: boolean; user?: any; view?: any } | null => {
  if (!data.isDev) return null;

  if (role === 'admin') {
    const u = { name: 'Dev Admin', role: 'admin', isDev: true };
    return { success: true, user: u, view: 'admin' };
  } else if (role === 'faculty') {
    const fac = faculty[0] || {
      id: 'dev_fac',
      name: 'Dev Faculty',
      email: 'dev@niu.edu',
      dept: 'System',
    };
    const u = { ...fac, role: 'faculty', isDev: true };
    return { success: true, user: u, view: 'faculty' };
  } else if (role === 'student') {
    const std = students[0] || {
      id: 'dev_std',
      name: 'Dev Student',
      prfId: 'DEV001',
      specialization: 'Testing',
      semester: '1',
      year: '2025',
    };
    const u = { ...std, role: 'student', isDev: true };
    return { success: true, user: u, view: 'student' };
  }
  return null;
};

export const shouldSkipFirestore = (user: any): boolean => {
  return !!(user && user.isDev);
};
