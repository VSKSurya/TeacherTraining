export type UserRole =
  | 'sponsor-admin'
  | 'schoolnet-super-admin'
  | 'schoolnet-project-admin'
  | 'state-admin'
  | 'school-admin'
  | 'trainer'
  | 'trainee'
  | 'reporting-audit-user';

export type MenuKey =
  | 'dashboard'
  | 'projects'
  | 'training-plans'
  | 'batches'
  | 'attendance'
  | 'content-library'
  | 'assessments'
  | 'assessment-feedback'
  | 'certificates'
  | 'mis-reports'
  | 'holiday-master'
  | 'role-management'
  | 'trainer-repository'
  | 'trainer-evidence'
  | 'trainee-evidence'
  | 'upload-documents'
  | 'upload-trainees';

export type UserRecord = { userId: string; role: UserRole; active: boolean; email?: string; password?: string; passwordHistory?: string[] };
export type SessionUser = Pick<UserRecord, 'userId' | 'role'>;

export const DEMO_PASSWORD = 'demo1@123';
export const TRAINER_DEFAULT_PASSWORD = DEMO_PASSWORD;
export const ROLE_LABELS: Record<UserRole, string> = {
  'sponsor-admin': 'ERNET Admin',
  'schoolnet-super-admin': 'Schoolnet Super Admin',
  'schoolnet-project-admin': 'Schoolnet Project Admin',
  'state-admin': 'State Admin',
  'school-admin': 'School Admin',
  trainer: 'Trainer',
  trainee: 'Trainee',
  'reporting-audit-user': 'Reporting/Audit User',
};

export const ROLES = Object.keys(ROLE_LABELS) as UserRole[];

const ROLE_MENUS: Record<UserRole, readonly MenuKey[]> = {
  'sponsor-admin': ['dashboard', 'content-library', 'assessment-feedback', 'mis-reports', 'trainer-repository', 'trainer-evidence'],
  'schoolnet-super-admin': ['dashboard', 'projects', 'training-plans', 'batches', 'upload-trainees', 'attendance', 'content-library', 'assessment-feedback', 'certificates', 'mis-reports', 'holiday-master', 'role-management', 'trainer-repository', 'trainer-evidence'],
  'schoolnet-project-admin': ['dashboard', 'projects', 'training-plans', 'batches', 'upload-trainees', 'attendance', 'content-library', 'assessment-feedback', 'certificates', 'mis-reports', 'trainer-repository', 'trainer-evidence'],
  'state-admin': ['dashboard', 'projects', 'training-plans', 'batches', 'upload-trainees', 'attendance', 'assessment-feedback', 'mis-reports', 'trainer-repository', 'trainer-evidence'],
  'school-admin': ['dashboard', 'projects', 'training-plans', 'batches', 'upload-trainees', 'attendance', 'content-library', 'assessment-feedback', 'trainer-repository'],
  trainer: ['dashboard', 'batches', 'upload-trainees', 'attendance', 'content-library', 'assessment-feedback', 'upload-documents'],
  trainee: ['dashboard', 'content-library', 'assessments', 'assessment-feedback', 'certificates', 'trainee-evidence'],
  'reporting-audit-user': ['dashboard', 'projects', 'mis-reports'],
};

export function canAccessMenu(role: UserRole, menu: MenuKey) {
  if (menu === 'role-management') return role === 'schoolnet-super-admin';
  try {
    const saved = JSON.parse(localStorage.getItem('teacher-training-role-menus') ?? 'null') as Partial<Record<UserRole, MenuKey[]>> | null;
    if (saved?.[role]) return saved[role]!.includes(menu);
  } catch { /* fall back to the default role menu */ }
  return ROLE_MENUS[role].includes(menu);
}

export function getRoleMenus(): Record<UserRole, MenuKey[]> {
  let saved: Partial<Record<UserRole, MenuKey[]>> = {};
  try { saved = JSON.parse(localStorage.getItem('teacher-training-role-menus') ?? '{}') as Partial<Record<UserRole, MenuKey[]>>; } catch { /* use defaults */ }
  return Object.fromEntries(ROLES.map(role => [role, [...new Set((saved[role] ?? ROLE_MENUS[role]).filter(menu => menu !== 'role-management'))]])) as Record<UserRole, MenuKey[]>;
}

export function saveRoleMenus(menus: Record<UserRole, MenuKey[]>) {
  localStorage.setItem('teacher-training-role-menus', JSON.stringify(menus));
}

export function canManageContentLibrary(userId: string | undefined) {
  return Boolean(userId && /^Demo[2-6]$/i.test(userId.trim()));
}

export function canAccessRoute(role: UserRole, path: string) {
  if (path === '/compliance') return canAccessMenu(role, 'dashboard');
  if (path === '/certificates') return ['sponsor-admin', 'schoolnet-super-admin', 'schoolnet-project-admin', 'trainee'].includes(role);
  if (path === '/assessments') return canAccessMenu(role, 'assessment-feedback');
  if (path === '/trainers') return canAccessMenu(role, 'trainer-repository');
  if (path === '/trainer-evidence') return canAccessMenu(role, 'trainer-evidence');
  if (path === '/trainee-evidence') return canAccessMenu(role, 'trainee-evidence');
  if (path === '/upload-documents') return canAccessMenu(role, 'upload-documents');
  if (path === '/registration-requests') return ['schoolnet-super-admin', 'schoolnet-project-admin', 'state-admin', 'school-admin', 'trainer'].includes(role);
  if (!path || path === '/') return canAccessMenu(role, 'dashboard');
  if (path === '/holiday-master') return canAccessMenu(role, 'holiday-master');
  if (path === '/role-management') return role === 'schoolnet-super-admin';
  if (path === '/content-library') return canAccessMenu(role, 'content-library');
  if (path === '/projects') return canAccessMenu(role, 'projects');
  if (path === '/training-plans') return canAccessMenu(role, 'training-plans');
  if (path === '/batches') return canAccessMenu(role, 'batches');
  if (path === '/upload-trainees') return canAccessMenu(role, 'upload-trainees');
  if (path === '/attendance') return canAccessMenu(role, 'attendance');
  if (path.startsWith('/reports/')) return canAccessMenu(role, 'mis-reports');
  return canAccessMenu(role, 'dashboard');
}

const USERS_KEY = 'teacher-training-users';
const SESSION_KEY = 'teacher-training-session';
const TRAINER_PASSWORD_MIGRATION_KEY = 'teacher-training-trainer-default-password-v1';
const DEFAULT_USERS: UserRecord[] = [
  { userId: 'Demo1', role: 'sponsor-admin', active: true, email: 'Demo1@gmail.com' },
  { userId: 'Demo2', role: 'schoolnet-super-admin', active: true, email: 'Demo2@gmail.com' },
  { userId: 'Demo3', role: 'schoolnet-project-admin', active: true, email: 'Demo3@gmail.com' },
  { userId: 'Demo4', role: 'state-admin', active: true, email: 'Demo4@gmail.com' },
  { userId: 'Demo5', role: 'school-admin', active: true, email: 'Demo5@gmail.com' },
  { userId: 'Demo6', role: 'trainer', active: true, email: 'Demo6@gmail.com' },
  { userId: 'Demo7', role: 'trainee', active: true, email: 'Demo7@gmail.com' },
  { userId: 'Demo8', role: 'reporting-audit-user', active: true, email: 'Demo8@gmail.com' },
  { userId: 'Kalidas', role: 'trainee', active: true, password: 'demo1@123' },
  { userId: 'Trainee1', role: 'trainee', active: true, email: 'Trainee1@gmail.com', password: 'Pass@12345' },
  { userId: 'Trainee2', role: 'trainee', active: true, email: 'Trainee2@gmail.com', password: 'Pass@12345' },
  { userId: 'Trainee3', role: 'trainee', active: true, email: 'Trainee3@gmail.com', password: 'Pass@12345' },
  { userId: 'Trainee4', role: 'trainee', active: true, email: 'Trainee4@gmail.com', password: 'Pass@12345' },
  { userId: 'Trainee5', role: 'trainee', active: true, email: 'Trainee5@gmail.com', password: 'Pass@12345' },
];
const roleValues = new Set<UserRole>(ROLES);
const legacyRoleMap: Record<string, UserRole> = {
  admin: 'schoolnet-super-admin',
  planner: 'schoolnet-project-admin',
  viewer: 'reporting-audit-user',
};

function normalizedRole(value: unknown, userId: string): UserRole {
  if (typeof value === 'string' && roleValues.has(value as UserRole)) return value as UserRole;
  const demo = DEFAULT_USERS.find(user => user.userId.toLowerCase() === userId.toLowerCase());
  return demo?.role ?? (typeof value === 'string' ? legacyRoleMap[value] : undefined) ?? 'reporting-audit-user';
}

export function getUsers(): UserRecord[] {
  let saved: unknown;
  try { saved = JSON.parse(localStorage.getItem(USERS_KEY) ?? 'null'); } catch { saved = null; }

  const users: UserRecord[] = Array.isArray(saved)
    ? saved.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && typeof (item as Record<string, unknown>).userId === 'string'))
      .map(item => ({ userId: item.userId as string, role: normalizedRole(item.role, item.userId as string), active: item.active !== false, ...(typeof item.email === 'string' ? { email: item.email } : typeof item.emailAddress === 'string' ? { email: item.emailAddress } : {}), ...(typeof item.password === 'string' ? { password: item.password } : {}), ...(Array.isArray(item.passwordHistory) ? { passwordHistory: item.passwordHistory.filter((password): password is string => typeof password === 'string').slice(0, 2) } : {}) }))
    : [];

  for (const demoUser of DEFAULT_USERS) {
    const existing = users.find(user => user.userId.toLowerCase() === demoUser.userId.toLowerCase());
    if (!existing) users.push(demoUser);
    else if (!existing.email && demoUser.email) existing.email = demoUser.email;
  }

  if (localStorage.getItem(TRAINER_PASSWORD_MIGRATION_KEY) !== 'complete') {
    for (const user of users) {
      if (user.role === 'trainer') user.password = TRAINER_DEFAULT_PASSWORD;
    }
    localStorage.setItem(TRAINER_PASSWORD_MIGRATION_KEY, 'complete');
  }

  localStorage.setItem(USERS_KEY, JSON.stringify(users));
  return users;
}

export function saveUsers(users: UserRecord[]) { localStorage.setItem(USERS_KEY, JSON.stringify(users)); }

export function passwordWasRecentlyUsed(user: UserRecord, candidate: string) {
  return [user.password ?? DEMO_PASSWORD, ...(user.passwordHistory ?? [])].slice(0, 3).includes(candidate);
}

export function updateUserPassword(user: UserRecord, password: string): UserRecord {
  const passwordHistory = [user.password ?? DEMO_PASSWORD, ...(user.passwordHistory ?? [])].filter(Boolean).slice(0, 2);
  return { ...user, password, passwordHistory };
}

export function getSession(): SessionUser | null {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as SessionUser | null;
    if (!session) return null;
    const user = getUsers().find(item => item.userId.toLowerCase() === session.userId.toLowerCase() && item.active);
    if (!user) { localStorage.removeItem(SESSION_KEY); return null; }
    return { userId: user.userId, role: user.role };
  } catch { return null; }
}

export function signIn(userId: string, password: string): SessionUser | null {
  const identity = userId.trim().toLowerCase();
  const users = getUsers();
  let user = users.find(item => item.userId.toLowerCase() === identity && item.active);
  if (!user) {
    try {
      const profiles: unknown = JSON.parse(localStorage.getItem('teacher-training-trainer-profiles') ?? '[]');
      if (Array.isArray(profiles)) {
        const profile = profiles.find(item => item && typeof item === 'object' && typeof item.trainerCode === 'string' && item.trainerCode.trim().toLowerCase() === identity && item.active !== false) as { userId?: unknown; trainerCode: string } | undefined;
        const linkedUserId = typeof profile?.userId === 'string' && profile.userId.trim() ? profile.userId.trim() : profile?.trainerCode;
        if (linkedUserId) user = users.find(item => item.userId.toLowerCase() === linkedUserId.toLowerCase() && item.role === 'trainer' && item.active);
      }
    } catch { /* Malformed profile data should not prevent normal sign-in. */ }
  }
  const matchesPassword = user && (user.role === 'trainer'
    ? password === TRAINER_DEFAULT_PASSWORD
    : password === (user.password ?? DEMO_PASSWORD));
  if (!user || !matchesPassword) return null;
  const session = { userId: user.userId, role: user.role };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function signOut() { localStorage.removeItem(SESSION_KEY); }
