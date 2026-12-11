import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import WorkspacePremiumOutlinedIcon from '@mui/icons-material/WorkspacePremiumOutlined';
import FolderCopyOutlinedIcon from '@mui/icons-material/FolderCopyOutlined';
import CheckCircleOutlineOutlinedIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { formatDate } from '../dateFormat';
import { openCertificateForPrint } from '../certificateRendering';

type Row = Record<string, unknown>;
type Batch = Row & { id: string; batchCode?: string; uniqueId?: string; name?: string; projectId?: string; projectName?: string; phaseId?: string; phaseName?: string; phase?: string; trainingDates?: string[]; trainingStartDate?: string; trainingEndAuto?: string; trainingDuration?: number; trainingDurationUnit?: string; weeklyOffDays?: number[]; trainingStartTime?: string; trainingEndTime?: string; status?: string; venue?: string; schoolUdiseVenue?: string; meetingUrl?: string; meetingLink?: string; meetingDetails?: string; trainingPlanName?: string; trainingPlanCode?: string; resources?: string[] };
type Resource = { name: string; range: string; batch: Batch };
type Activity = { type: string; title: string; date: string; detail: string };
type AttendanceDay = { date: string; status: string };
type Props = {
  name: string; projects: Row[]; batches: Batch[]; sessions: { batch: Batch; date: string }[]; attendanceRecords: Row[]; today: string;
  resources: Resource[]; pendingAssessments: Row[]; pendingFeedback: Row[];
  assessmentResourcesPending: Resource[]; feedbackResourcesPending: Resource[];
  certificates: Row[]; recentActivities: Activity[];
};
const value = (row: Row, ...keys: string[]) => { for (const key of keys) if (typeof row[key] === 'string' && row[key]) return row[key] as string; return ''; };
const dateLabel = (date: string) => date ? formatDate(date) : 'Date pending';
function scheduledDates(batch: Batch): string[] {
  if (Array.isArray(batch.trainingDates) && batch.trainingDates.length) return [...new Set(batch.trainingDates.map(item => String(item).slice(0, 10)).filter(Boolean))].sort();
  const start = value(batch, 'trainingStartDate').slice(0, 10);
  const duration = Math.max(1, Math.min(365, Number(batch.trainingDuration) || 1));
  if (!start) return [];
  const calendarDays = value(batch, 'trainingDurationUnit').toLowerCase() === 'calendar days';
  const weeklyOffDays = Array.isArray(batch.weeklyOffDays) ? batch.weeklyOffDays : calendarDays ? [] : [0, 6];
  const cursor = new Date(`${start}T12:00:00`);
  const dates: string[] = [];
  for (let checked = 0; checked < 1000 && dates.length < duration; checked++, cursor.setDate(cursor.getDate() + 1)) {
    if (weeklyOffDays.includes(cursor.getDay())) continue;
    dates.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`);
  }
  return dates;
}
function currentBusinessTime() {
  const timeZone = import.meta.env.VITE_BUSINESS_TIME_ZONE?.trim() || 'Asia/Kolkata';
  try { return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()); } catch { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()); }
}
function PanelTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <Stack direction="row" spacing={.8} alignItems="center" sx={{ mb: 1.25, color: '#123c83' }}>{icon}<Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{children}</Typography></Stack>;
}
function Empty({ children }: { children: ReactNode }) { return <Box sx={{ py: 3, textAlign: 'center', color: '#687b91' }}><Typography variant="body2">{children}</Typography></Box>; }
function DashboardEmptyState({ kind, title, description }: { kind: 'tasks' | 'certificate'; title: string; description: string }) {
  return <Box sx={{ minHeight: 150, px: 1, py: 1.25, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
    <Box component="svg" viewBox="0 0 220 132" role="img" aria-label={kind === 'tasks' ? 'No pending tasks illustration' : 'No certificate illustration'} sx={{ display: 'block', width: 'min(100%, 190px)', height: 112, mb: .5 }}>
      <path d="M47 96c-15 0-25-9-25-21 0-11 9-20 21-21 3-17 18-29 35-29 14 0 26 8 32 20 5-5 12-8 20-8 17 0 30 13 30 29 13 0 23 7 23 17 0 8-8 13-19 13H47Z" fill="#e0edff" />
      {kind === 'tasks' ? <>
        <rect x="70" y="25" width="80" height="88" rx="8" fill="#fff" stroke="#1670d2" strokeWidth="4" />
        <path d="M96 24v-8c0-5 4-9 9-9h10c5 0 9 4 9 9v8" fill="#fff" stroke="#1670d2" strokeWidth="4" />
        <path d="m86 55 5 5 9-11m10 7h24m-48 21 5 5 9-11m10 7h24" fill="none" stroke="#1670d2" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </> : <>
        <path d="M69 25a8 8 0 0 1 8-8h62l20 20v61a8 8 0 0 1-8 8H77a8 8 0 0 1-8-8V25Z" fill="#fff" stroke="#1670d2" strokeWidth="4" strokeLinejoin="round" />
        <path d="M139 18v21h20m-70-5h39m-39 14h49m-49 14h25" fill="none" stroke="#8ab7f0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="151" cy="93" r="17" fill="#fff" stroke="#1670d2" strokeWidth="4" />
        <path d="m141 107-3 17 13-7 11 8 1-19" fill="#d8e9ff" stroke="#1670d2" strokeWidth="3.5" strokeLinejoin="round" />
      </>}
    </Box>
    <Typography variant="subtitle1" sx={{ color: '#14264f', fontWeight: 850, lineHeight: 1.3 }}>{title}</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 380, lineHeight: 1.45 }}>{description}</Typography>
  </Box>;
}

export default function TraineeDashboardOverview(props: Props) {
  const { name, projects, batches, attendanceRecords, today, certificates, recentActivities } = props;
  const phaseRows = projects.flatMap(project => {
    const projectPhases = Array.isArray(project.phases) ? project.phases.filter((item): item is Row => Boolean(item) && typeof item === 'object') : [];
    return projectPhases.map((phase, index) => {
      const batch = batches.find(item => value(item, 'projectId') === value(project, 'id') && value(item, 'phaseId') === value(phase, 'id'));
      const phaseStatus = value(phase, 'status').toLowerCase();
      const batchStatus = value(batch ?? {}, 'status').toLowerCase();
      const completed = /complete|passed|done/.test(phaseStatus) || /complete|passed|done/.test(batchStatus);
      const sessionDates = batch ? scheduledDates(batch) : [];
      const startTime = value(batch ?? {}, 'trainingStartTime');
      const endTime = value(batch ?? {}, 'trainingEndTime');
      const now = currentBusinessTime();
      const isTodayInProgress = Boolean(batch && sessionDates.includes(today) && !completed && (!startTime || now >= startTime) && (!endTime || now < endTime));
      const status = completed ? 'Completed' : /progress|active|ongoing/.test(phaseStatus) || /progress|active|ongoing/.test(batchStatus) || isTodayInProgress ? 'In progress' : 'Upcoming';
      const refs = new Set([value(batch ?? {}, 'id'), value(batch ?? {}, 'batchCode'), value(batch ?? {}, 'uniqueId')].filter(Boolean).map(item => item.toLowerCase()));
      const batchMarks = attendanceRecords.filter(mark => [value(mark, 'batchId'), value(mark, 'batchCode'), value(mark, 'uniqueId')].some(ref => refs.has(ref.toLowerCase())));
      const dates = [...new Set([...sessionDates, ...batchMarks.map(mark => value(mark, 'trainingDate', 'attendanceDate', 'date').slice(0, 10)).filter(Boolean)])].sort().slice(0, 4);
      const attendanceDays: AttendanceDay[] = dates.map(day => {
        const mark = batchMarks.find(item => value(item, 'trainingDate', 'attendanceDate', 'date').slice(0, 10) === day);
        const savedStatus = value(mark ?? {}, 'status');
        const activeToday = day === today && Boolean(batch && !completed && (!startTime || now >= startTime) && (!endTime || now < endTime));
        return { date: day, status: savedStatus === 'Present' || savedStatus === 'Absent' ? savedStatus : activeToday ? 'In Progress' : day > today ? 'Upcoming' : 'Not marked' };
      });
      return { id: value(phase, 'id') || `${value(project, 'id')}-${index}`, name: value(phase, 'name') || `Phase ${index + 1}`, status, phaseStartDate: value(phase, 'startDate'), batchStartDate: value(batch ?? {}, 'trainingStartDate'), batchId: value(batch ?? {}, 'batchCode', 'id'), attendanceDays };
    });
  });
  const showMyCertificate = phaseRows.length > 0 && phaseRows.every(phase => phase.status === 'Completed') && certificates.length > 0;
  return <div className="app"><Sidebar /><main className="main"><Topbar title="Trainee Dashboard" description={`Your assigned training at a glance - ${name}`} />
    <Box sx={{ width: '100%', maxWidth: 1440, mx: 'auto', pb: 3 }}>
      <Paper elevation={0} sx={{ p: { xs: 1.25, sm: 2 }, mb: 1.5, border: '1px solid #d8e5f6', borderRadius: 2, background: 'linear-gradient(110deg,#f5f9ff 0%,#eaf2ff 72%,#dceaff 100%)' }}>
        <Stack direction="row" spacing={1.25} alignItems="center" useFlexGap flexWrap="wrap">
          <Box sx={{ width: 42, height: 42, flex: '0 0 auto', borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: '#fff', color: '#1769aa', boxShadow: '0 2px 8px #1d4ed81a' }}><FolderCopyOutlinedIcon /></Box>
          <Box sx={{ minWidth: { xs: 'calc(100% - 60px)', sm: 220 }, flex: '1 1 280px' }}><Typography variant="h6" sx={{ fontWeight: 850, color: '#172d55', overflowWrap: 'anywhere', lineHeight: 1.2 }}>{projects.length ? projects.map(project => value(project, 'name') || 'Assigned Project').join(' · ') : 'Your Assigned Project'}</Typography></Box>
        </Stack>
      </Paper>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5,minmax(200px,1fr))', gap: 1.25, mb: 1.5, overflowX: 'auto', pb: 1 }}>
        {phaseRows.length ? phaseRows.map((phase, index) => {
          const done = phase.status === 'Completed';
          const active = phase.status === 'In progress';
          const accent = ['#3396ff', '#35c779', '#9b6af2', '#ff9b3d', '#37c9c9'][index % 5];
          const tint = done ? '#d8f4e4' : active ? '#d9f4e4' : '#e9e4ff';
          const statusIcon = done ? <CheckCircleOutlineOutlinedIcon sx={{ fontSize: 15 }} /> : active ? <PlayCircleOutlineIcon sx={{ fontSize: 15 }} /> : <ScheduleOutlinedIcon sx={{ fontSize: 15 }} />;
          return <Paper key={phase.id} elevation={0} sx={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 286, p: 1.25, border: '1px solid #e1e9f3', borderTop: `4px solid ${accent}`, borderRadius: 2, boxShadow: '0 2px 8px rgba(24,57,93,.06)' }}>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
              <Box sx={{ width: 32, height: 32, flex: '0 0 auto', display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: accent, color: '#fff', fontWeight: 800 }}>{index + 1}</Box>
              <Typography variant="subtitle1" sx={{ minWidth: 0, fontWeight: 850, color: '#15345f', overflowWrap: 'anywhere' }}>Phase {index + 1}</Typography>
            </Stack>
            <Typography variant="body2" sx={{ minHeight: 38, mb: .75, fontWeight: 700, color: '#294c74', overflowWrap: 'anywhere' }}>{phase.name}</Typography>
            <Chip size="small" icon={statusIcon} label={phase.status} sx={{ alignSelf: 'center', mb: 1, px: .5, bgcolor: tint, color: done ? '#147442' : active ? '#16804c' : '#5942ae', fontWeight: 750, '& .MuiChip-icon': { color: 'inherit' } }} />
            <Box sx={{ borderTop: '1px solid #e6edf5', pt: .8, display: 'grid', gap: .75 }}>
              <Stack direction="row" spacing={.75} alignItems="flex-start"><CalendarMonthOutlinedIcon sx={{ fontSize: 17, mt: .2, color: '#1670d2' }} /><Box sx={{ minWidth: 0 }}><Typography variant="caption" color="text.secondary">Phase Start Date</Typography><Typography variant="body2" fontWeight={750}>{phase.phaseStartDate ? dateLabel(phase.phaseStartDate) : 'Not scheduled'}</Typography></Box></Stack>
              <Stack direction="row" spacing={.75} alignItems="flex-start"><GroupsOutlinedIcon sx={{ fontSize: 17, mt: .2, color: '#1670d2' }} /><Box sx={{ minWidth: 0 }}><Typography variant="caption" color="text.secondary">Batch ID</Typography><Typography variant="body2" fontWeight={750} sx={{ overflowWrap: 'anywhere' }}>{phase.batchId || 'Not assigned'}</Typography></Box></Stack>
              <Stack direction="row" spacing={.75} alignItems="flex-start"><CalendarMonthOutlinedIcon sx={{ fontSize: 17, mt: .2, color: '#1670d2' }} /><Box sx={{ minWidth: 0 }}><Typography variant="caption" color="text.secondary">Batch Start Date</Typography><Typography variant="body2" fontWeight={750}>{phase.batchStartDate ? dateLabel(phase.batchStartDate) : 'Not scheduled'}</Typography></Box></Stack>
            </Box>
            <Box sx={{ mt: 1.1, pt: .8, borderTop: '1px solid #e6edf5' }}>
              <Typography variant="caption" sx={{ color: '#526b88', fontWeight: 750 }}>Attendance by date</Typography>
              {phase.attendanceDays.length ? <Stack spacing={.45} sx={{ mt: .45 }}>{phase.attendanceDays.map(day => {
                const color = day.status === 'Present' ? 'success' : day.status === 'Absent' ? 'error' : day.status === 'In Progress' ? 'primary' : day.status === 'Not marked' ? 'warning' : 'default';
                return <Stack key={day.date} direction="row" justifyContent="space-between" alignItems="center" spacing={.5}><Typography variant="caption" sx={{ color: '#294c74' }}>{dateLabel(day.date)}</Typography><Chip size="small" color={color} label={day.status} sx={{ height: 22, fontSize: 10, fontWeight: 700 }} /></Stack>;
              })}</Stack> : <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: .4 }}>No training dates assigned.</Typography>}
            </Box>
          </Paper>;
        }) : <Paper elevation={0} sx={{ gridColumn: '1 / -1', p: 2, border: '1px solid #e1e9f3', borderRadius: 2 }}><Typography variant="body2" color="text.secondary">No training phases are configured for your assigned project yet.</Typography></Paper>}
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: showMyCertificate ? '1fr 1fr' : '1fr' }, gap: 1.5, mt: 1.5 }}>
        <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, border: '1px solid #dfe8f5', borderRadius: 2, minWidth: 0 }}>
          <PanelTitle icon={<EventAvailableOutlinedIcon fontSize="small" />}>Recent activity</PanelTitle>
          {recentActivities.length ? <Stack spacing={0}>{recentActivities.slice(0, 4).map((activity, index) => <Stack key={`${activity.type}-${activity.date}-${index}`} direction="row" spacing={1} alignItems="flex-start" sx={{ py: .8, borderTop: index ? '1px solid #edf1f6' : 'none' }}><Box sx={{ mt: .65, width: 8, height: 8, borderRadius: '50%', bgcolor: activity.type === 'Certificate' ? '#8b5cf6' : activity.type === 'Assessment' ? '#f59e0b' : '#2580c7', flexShrink: 0 }} /><Box sx={{ minWidth: 0, flex: 1 }}><Typography variant="body2" fontWeight={700} noWrap>{activity.title}</Typography><Typography variant="caption" color="text.secondary" noWrap>{activity.detail}</Typography></Box><Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>{dateLabel(activity.date)}</Typography></Stack>)}</Stack> : <Empty>Your completed sessions, assessments, and certificates will show here.</Empty>}
        </Paper>
        {showMyCertificate && <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, border: '1px solid #dfe8f5', borderRadius: 2, minHeight: 180 }}>
          <PanelTitle icon={<WorkspacePremiumOutlinedIcon fontSize="small" />}>My Certificate</PanelTitle>
          {certificates.length ? <Stack spacing={.7}>{certificates.slice(0, 3).map((certificate, index) => { const link = value(certificate, 'downloadUrl', 'certificateUrl'); return <Box key={`${value(certificate, 'id')}-${index}`} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, borderTop: '1px solid #edf1f6', py: .8 }}><Box><Typography variant="body2" fontWeight={700}>{value(certificate, 'title', 'certificateName') || 'Training certificate'}</Typography><Typography variant="caption" color="text.secondary">{value(certificate, 'certificateNumber') || 'Issued certificate'}</Typography></Box>{link ? <Button size="small" href={link} target="_blank" rel="noreferrer" sx={{ textTransform: 'none' }}>Download</Button> : <Button size="small" onClick={() => openCertificateForPrint(certificate)} sx={{ textTransform: 'none' }}>Download / Print</Button>}</Box>; })}<Button size="small" href={`${import.meta.env.BASE_URL}certificates`} sx={{ textTransform: 'none' }}>View certificates</Button></Stack> : <DashboardEmptyState kind="certificate" title="No certificate issued yet." description="Certificates will appear here once you complete the training requirements." />}
        </Paper>}
      </Box>
    </Box><Footer /></main></div>;
}
