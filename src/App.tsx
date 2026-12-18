import { useEffect, useState } from 'react';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { Provider, useSelector } from 'react-redux';
import { store, type RootState } from './store';
import { Sidebar, Topbar, Footer, DashboardContent, DashboardModals, DashboardBridge } from './components/DashboardParts';
import ContentLibrary from './ContentLibrary';
import AddContentLibrary from './components/AddContentLibrary';
import { Reports } from './reports/Reports';
import Login from './Login';
import PasswordRecovery from './PasswordRecovery';
import ComingSoon from './ComingSoon';
import HolidayMaster from './HolidayMaster';
import RoleManagement from './RoleManagement';
import Projects from './Projects';
import TrainingPlanPage from './components/TrainingPlan';
import Batches from './components/Batches';
import Attendance from './components/Attendance';
import SchoolnetDashboard from './components/SchoolnetDashboard';
import StateAdminDashboard from './components/StateAdminDashboard';
import SchoolAdminDashboard from './components/SchoolAdminDashboard';
import TrainerDashboard from './components/TrainerDashboard';
import TraineeDashboard from './components/TraineeDashboard';
import OpenRegistration from './components/OpenRegistration';
import RegistrationRequests from './components/RegistrationRequests';
import UploadTrainees from './components/UploadTrainees';
import RecoverTraineeId from './components/RecoverTraineeId';
import { ConsentDocument, TraineeConsentGate } from './components/ConsentForm';
import TrainerRepository from './components/TrainerRepository';
import TrainerEvidence from './components/TrainerEvidence';
import ChangePassword from './components/ChangePassword';
import AssessmentFeedback from './components/AssessmentFeedback';
import CertificateTemplates from './components/CertificateTemplates';
import ComplianceChecklist from './ComplianceChecklist';
import MyProfile from './components/MyProfile';
import { canAccessRoute, canManageContentLibrary, getSession, ROLE_LABELS } from './auth';

const theme = createTheme({
  palette: { primary: { main: '#176fba' }, background: { default: '#f4f7fb', paper: '#ffffff' }, text: { primary: '#173553', secondary: '#52677d' } },
  typography: { fontFamily: 'Poppins, "Segoe UI", Arial, sans-serif' },
  components: { MuiCssBaseline: { styleOverrides: { body: { minWidth: 320, fontSize: 13 } } } },
});
function DashboardFrame() {
  const { audience, selectedPhase, sidebarCollapsed, filters } = useSelector((state: RootState) => state.dashboard);
  const session = getSession();
  const effectiveAudience = session?.role === 'sponsor-admin' ? audience : 'Teacher';
  useEffect(() => { document.body.classList.add('react-dashboard'); return () => document.body.classList.remove('react-dashboard'); }, []);
  if (session?.role === 'schoolnet-super-admin' || session?.role === 'schoolnet-project-admin') return <ThemeProvider theme={theme}><CssBaseline /><SchoolnetDashboard /></ThemeProvider>;
  if (session?.role === 'state-admin') return <ThemeProvider theme={theme}><CssBaseline /><StateAdminDashboard /></ThemeProvider>;
  if (session?.role === 'school-admin') return <ThemeProvider theme={theme}><CssBaseline /><SchoolAdminDashboard /></ThemeProvider>;
  if (session?.role === 'trainer') return <ThemeProvider theme={theme}><CssBaseline /><TrainerDashboard /></ThemeProvider>;
  if (session?.role === 'trainee') return <ThemeProvider theme={theme}><CssBaseline /><TraineeConsentGate /></ThemeProvider>;
  return <ThemeProvider theme={theme}><CssBaseline /><div className="app" data-audience={effectiveAudience} data-selected-phase={selectedPhase ?? ''} data-sidebar-collapsed={sidebarCollapsed} data-active-filters={Object.values(filters).filter(Boolean).length}><Sidebar /><main className="main" id="main-content"><Topbar /><DashboardContent /><Footer /></main></div><DashboardModals /><DashboardBridge /></ThemeProvider>;
}
function AppContent() {
  const [, setRouteVersion] = useState(0);
  useEffect(() => {
    const syncHashRoute = () => setRouteVersion(version => version + 1);
    window.addEventListener('hashchange', syncHashRoute);
    return () => window.removeEventListener('hashchange', syncHashRoute);
  }, []);
  const basePath = import.meta.env.BASE_URL;
  const pathname = window.location.pathname;
  const hashRoute = window.location.hash.startsWith('#/') ? window.location.hash.slice(1) : '';
  const path = (hashRoute || (pathname.startsWith(basePath) ? `/${pathname.slice(basePath.length)}` : pathname)).replace(/\/$/, '');
  const session = getSession();
  useEffect(() => {
    document.body.classList.toggle('compact-form-controls', Boolean(session && /^Demo[2-8]$/i.test(session.userId)));
    const main = document.querySelector('main');
    if (main && !main.id) main.id = 'main-content';
    const pages: Record<string, string> = {
      '/login': 'Sign In', '/privacy-policy': 'Privacy Policy', '/consent-form': 'Consent Form', '/register': 'Open Registration', '/recover-trainee': 'Recover Trainee ID',
      '/projects': 'Projects', '/training-plans': 'Training Plans', '/batches': 'Batches',
      '/upload-trainees': 'Assign Trainees',
      '/registration-requests': 'Registration Requests', '/trainers': 'Trainer Directory', '/trainer-evidence': 'Trainer Evidence', '/trainee-evidence': 'Training Evidence', '/upload-documents': 'Training Evidence', '/change-password': 'Change Password', '/profile': 'My Profile',
      '/attendance': 'Attendance', '/holiday-master': 'Holiday Master', '/role-management': 'Role Management',
      '/content-library': 'Learning Library', '/content-library/add': 'Add Content Library', '/assessments': 'Assessments and Feedback',
      '/certificates': 'Certificate Templates',
      '/compliance': 'GIGW 3.0 Compliance Checklist',
      '/reports/batch-performance': 'Batch Performance', '/reports/training-summary': 'Training Summary',
      '/reports/attendance-report': 'Attendance Report', '/reports/assessment-feedback': 'Assessment and Feedback Report', '/reports/participant-feedback': 'Participant Wise Feedback Report',
    };
    const role = session ? ROLE_LABELS[session.role] : '';
    const loginView = path === '/login' || path === '/forgot-password' || (!session && !['/privacy-policy', '/consent-form', '/register', '/recover-trainee'].includes(path));
    const page = pages[path] ?? 'Dashboard';
    const title = loginView ? 'Sign In | Training Portal' : session ? `${role} · ${page} · ${session.userId} | Training Portal` : `${page} | Training Portal`;
    const roleDescription = session ? `Signed in as ${session.userId}, ${role}. Access the Training Portal.` : 'Training Portal for projects, training plans, batches, learning resources, and registration.';
    document.title = title;
    const updateMeta = (selector: string, attribute: string, value: string, create: () => HTMLMetaElement) => {
      let element = document.head.querySelector<HTMLMetaElement>(selector);
      if (!element) { element = create(); document.head.appendChild(element); }
      element.setAttribute(attribute, value);
    };
    updateMeta('meta[name="description"]', 'content', roleDescription, () => { const meta = document.createElement('meta'); meta.name = 'description'; return meta; });
    updateMeta('meta[name="application-name"]', 'content', session ? `${role} | Training Portal` : 'Training Portal', () => { const meta = document.createElement('meta'); meta.name = 'application-name'; return meta; });
    updateMeta('meta[property="og:title"]', 'content', title, () => { const meta = document.createElement('meta'); meta.setAttribute('property', 'og:title'); return meta; });
    updateMeta('meta[property="og:description"]', 'content', roleDescription, () => { const meta = document.createElement('meta'); meta.setAttribute('property', 'og:description'); return meta; });
  }, [path, session?.userId, session?.role]);
  if (path === '/login') return <Login />;
  if (path === '/forgot-password') return <PasswordRecovery />;
  if (path === '/privacy-policy') return <ConsentDocument privacy />;
  if (path === '/consent-form') return <ConsentDocument />;
  if (path === '/register') return <OpenRegistration />;
  if (path === '/recover-trainee') return <RecoverTraineeId />;
  if (!session) return <Login />;
  if (path === '/profile') {
    const profilePage = <ThemeProvider theme={theme}><CssBaseline /><MyProfile /></ThemeProvider>;
    return session.role === 'trainee' ? <TraineeConsentGate>{profilePage}</TraineeConsentGate> : profilePage;
  }
  if (path === '/content-library/add') return canManageContentLibrary(session.userId) ? <AddContentLibrary /> : <DashboardFrame />;
  if (path === '/upload-trainees') return canAccessRoute(session.role, path) ? <UploadTrainees /> : <DashboardFrame />;
  if (path === '/change-password') return <ThemeProvider theme={theme}><CssBaseline /><ChangePassword /></ThemeProvider>;
  if (session.role === 'trainee') {
    const traineePage = canAccessRoute(session.role, path)
      ? path === '/projects' ? <Projects />
        : path === '/content-library' ? <ContentLibrary />
          : path === '/assessments' ? <AssessmentFeedback />
            : path === '/certificates' ? <TraineeDashboard certificatesOnly />
              : path === '/trainee-evidence' ? <TrainerEvidence />
            : <TraineeDashboard />
      : <TraineeDashboard />;
    return <ThemeProvider theme={theme}><CssBaseline /><TraineeConsentGate>{traineePage}</TraineeConsentGate></ThemeProvider>;
  }
  if (!canAccessRoute(session.role, path)) return <DashboardFrame />;
  if (path === '/compliance') return <ComplianceChecklist />;
  if (path === '/projects') return <Projects />;
  if (path === '/training-plans') return <TrainingPlanPage />;
  if (path === '/batches') return <Batches />;
  if (path === '/registration-requests') return <RegistrationRequests />;
  if (path === '/trainers') return <TrainerRepository />;
  if (path === '/trainer-evidence') return <TrainerEvidence />;
  if (path === '/upload-documents') return <TrainerEvidence />;
  if (path === '/attendance') return <Attendance />;
  if (path === '/holiday-master') return <HolidayMaster />;
  if (path === '/role-management') return <RoleManagement />;
  if (path === '/content-library') return <ContentLibrary />;
  if (path === '/assessments') return <AssessmentFeedback />;
  if (path === '/certificates') return <CertificateTemplates />;
  if (path.startsWith('/reports/')) return <Reports report={path.slice('/reports/'.length)} />;
  return <DashboardFrame />;
}
function DashboardApp() { return <Provider store={store}><a className="a11y-skip-link" href="#main-content">Skip to main content</a><AppContent /></Provider>; }
export default DashboardApp;
