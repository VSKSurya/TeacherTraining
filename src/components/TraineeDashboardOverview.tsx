import { Box, Button, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import Groups2OutlinedIcon from '@mui/icons-material/Groups2Outlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import WorkspacePremiumOutlinedIcon from '@mui/icons-material/WorkspacePremiumOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import FolderCopyOutlinedIcon from '@mui/icons-material/FolderCopyOutlined';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { formatDate } from '../dateFormat';
import { openCertificateForPrint } from '../certificateRendering';
import { trainingSessionDates, type AttendanceSummary } from '../attendanceMetrics';

type Row = Record<string, unknown>;
type Batch = Row & { id: string; batchCode?: string; name?: string; projectId?: string; projectName?: string; phaseId?: string; phaseName?: string; phase?: string; trainingDates?: string[]; trainingStartDate?: string; trainingEndAuto?: string; trainingDuration?: number; trainingDurationUnit?: string; trainingStartTime?: string; trainingEndTime?: string; status?: string; venue?: string; schoolUdiseVenue?: string; meetingUrl?: string; meetingLink?: string; meetingDetails?: string; trainingPlanName?: string; trainingPlanCode?: string; resources?: string[] };
type Session = { batch: Batch; date: string };
type Resource = { name: string; range: string; batch: Batch };
type Props = {
  name: string; projects: Row[]; batches: Batch[]; sessions: Session[]; attendance: AttendanceSummary;
  resources: Resource[]; pendingAssessments: Row[]; pendingFeedback: Row[];
  assessmentResourcesPending: Resource[]; feedbackResourcesPending: Resource[];
  certificates: Row[];
};
const value = (row: Row, ...keys: string[]) => { for (const key of keys) if (typeof row[key] === 'string' && row[key]) return row[key] as string; return ''; };
const date = (value: unknown) => typeof value === 'string' ? value.slice(0, 10) : '';
const dateLabel = (date: string) => date ? formatDate(date) : 'Date pending';
const phaseOf = (batch: Batch, projects: Row[]) => {
  const project = projects.find(item => value(item, 'id') === value(batch, 'projectId'));
  const phases = Array.isArray(project?.phases) ? project.phases.filter((item): item is Row => Boolean(item) && typeof item === 'object') : [];
  const phase = phases.find(item => value(item, 'id') === value(batch, 'phaseId'));
  return value(phase ?? {}, 'name') || value(batch, 'phaseName', 'phase', 'trainingPlanName', 'trainingPlanCode') || 'Training phase';
};

function StatCard({ icon, label, value, detail, tint }: { icon: ReactNode; label: string; value: string | number; detail: string; tint: string }) {
  return <Paper elevation={0} sx={{ minWidth: 0, p: 1.5, border: '1px solid #dfe8f5', borderRadius: 2, display: 'flex', alignItems: 'center', gap: 1.25, background: 'linear-gradient(135deg,#fff,#f8fbff)' }}>
    <Box sx={{ width: 42, height: 42, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', color: tint, bgcolor: `${tint}18` }}>{icon}</Box>
    <Box sx={{ minWidth: 0 }}><Typography variant="caption" sx={{ display: 'block', fontWeight: 700, color: '#63758b' }}>{label}</Typography><Typography variant="h5" sx={{ fontWeight: 850, lineHeight: 1.15, color: '#172d55' }}>{value}</Typography><Typography variant="caption" color="text.secondary" noWrap>{detail}</Typography></Box>
  </Paper>;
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
  const { name, projects, batches, sessions, attendance, resources, pendingAssessments, pendingFeedback, assessmentResourcesPending, feedbackResourcesPending, certificates } = props;
  const phaseGroupKey = (batch: Batch) => value(batch, 'projectId') && value(batch, 'phaseId') ? `${value(batch, 'projectId')}|${value(batch, 'phaseId')}` : `batch|${batch.id}`;
  const phaseBatchMap = new Map<string, { primary: Batch; records: Batch[] }>();
  for (const batch of batches) {
    const groupKey = phaseGroupKey(batch);
    const group = phaseBatchMap.get(groupKey);
    if (group) group.records.push(batch); else phaseBatchMap.set(groupKey, { primary: batch, records: [batch] });
  }
  const canonicalBatchByPhase = new Map<string, Batch>();
  const phaseBatchRows = [...phaseBatchMap.entries()].map(([key, group]) => {
    const batch = group.records.find(item => !/complete|cancel|archive/i.test(value(item, 'status'))) ?? group.primary;
    canonicalBatchByPhase.set(key, batch);
    return { batch, dates: [...new Set(group.records.flatMap(item => trainingSessionDates(item).map(date)).filter(Boolean))].sort(), recordCount: group.records.length };
  });
  const phases = [...new Set(phaseBatchRows.map(({ batch }) => phaseOf(batch, projects)))];
  const scheduleSessions = [...new Map(sessions.map(session => {
    const phaseKey = phaseGroupKey(session.batch);
    const groupKey = `${phaseKey}|${session.date}`;
    return [groupKey, { ...session, batch: canonicalBatchByPhase.get(phaseKey) ?? session.batch }] as const;
  })).values()];
  const taskCount = pendingAssessments.length + pendingFeedback.length + assessmentResourcesPending.length + feedbackResourcesPending.length;
  const maxAttendance = Math.max(1, attendance.expected);
  const absentPct = attendance.absent / maxAttendance * 100;
  const presentPct = attendance.present / maxAttendance * 100;
  const attendanceBackground = `conic-gradient(#16a34a 0 ${presentPct}%, #ef4444 ${presentPct}% ${presentPct + absentPct}%, #dbe5f1 ${presentPct + absentPct}% 100%)`;
  return <div className="app"><Sidebar /><main className="main"><Topbar title="Trainee Dashboard" description={`Your assigned training at a glance · ${name}`} />
    <Box sx={{ width: '100%', maxWidth: 1440, mx: 'auto', pb: 3 }}>
      <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, mb: 1.5, border: '1px solid #d8e5f6', borderRadius: 2, background: 'linear-gradient(110deg,#f5f9ff 0%,#eaf2ff 72%,#dceaff 100%)' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} alignItems={{ xs: 'flex-start', sm: 'center' }}>
          <Box sx={{ width: 46, height: 46, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: '#fff', color: '#1769aa', boxShadow: '0 2px 8px #1d4ed81a' }}><FolderCopyOutlinedIcon /></Box>
          <Box sx={{ minWidth: 0, flex: 1 }}><Typography variant="h6" sx={{ fontWeight: 850, color: '#172d55', overflowWrap: 'anywhere' }}>{projects.length ? projects.map(project => value(project, 'name') || 'Assigned Project').join(' · ') : 'Your Assigned Project'}</Typography><Typography variant="body2" color="text.secondary">Your project and training details</Typography></Box>
          <Stack direction="row" spacing={.75} useFlexGap flexWrap="wrap">{projects.map((project, index) => <Chip key={`${value(project, 'id')}-${index}`} size="small" variant="outlined" label={[value(project, 'code'), value(project, 'status')].filter(Boolean).join(' · ') || `${phases.length} phase${phases.length === 1 ? '' : 's'}`} sx={{ bgcolor: '#ffffffb8' }} />)}</Stack>
        </Stack>
        {projects.length > 0 && <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3,minmax(0,1fr))' }, gap: 1, mt: 1.5 }}>{[
          ['Project period', projects.map(project => { const start = dateLabel(date(value(project, 'startDate'))); const end = dateLabel(date(value(project, 'endDate'))); return start === 'Date pending' && end === 'Date pending' ? '' : `${start} – ${end}`; }).filter(Boolean).join(' · ') || 'Dates to be confirmed'],
          ['Training phases', String(phases.length)],
          ['Assigned batches', String(phaseBatchRows.length)],
        ].map(([label, detail]) => <Box key={label} sx={{ p: 1, borderRadius: 1.25, bgcolor: '#ffffffa8', minWidth: 0 }}><Typography variant="caption" color="text.secondary" fontWeight={700}>{label}</Typography><Typography variant="body2" fontWeight={750} sx={{ overflowWrap: 'anywhere' }}>{detail}</Typography></Box>)}</Box>}
      </Paper>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr))' }, gap: 1.25 }}>
        <StatCard icon={<LayersOutlinedIcon />} label="Phases" value={phases.length} detail="In your training" tint="#8b5cf6" />
        <StatCard icon={<Groups2OutlinedIcon />} label="My Batches" value={phaseBatchRows.length} detail={`Across ${phases.length} phase${phases.length === 1 ? '' : 's'}`} tint="#3b82f6" />
        <StatCard icon={<CalendarMonthOutlinedIcon />} label="Upcoming Sessions" value={scheduleSessions.length} detail="In the next 7 days" tint="#16a34a" />
        <StatCard icon={<AssignmentTurnedInOutlinedIcon />} label="Pending Tasks" value={taskCount} detail={taskCount ? 'Assessments and feedback' : 'No pending tasks'} tint="#f97316" />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.05fr .95fr' }, gap: 1.5, mt: 1.5 }}>
        <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, border: '1px solid #dfe8f5', borderRadius: 2, minWidth: 0 }}>
          <PanelTitle icon={<LayersOutlinedIcon fontSize="small" />}>Batch Details by Phase</PanelTitle>
          {phaseBatchRows.length ? <TableContainer sx={{ width: '100%', maxWidth: '100%', overflowX: 'auto', border: '1px solid #e7edf5', borderRadius: 1.5 }}><Table size="small" sx={{ minWidth: 920, tableLayout: 'auto' }}>
            <TableHead><TableRow sx={{ bgcolor: '#f2f6fc' }}><TableCell sx={{ minWidth: 190, fontWeight: 800, color: '#566b84', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>Phase</TableCell><TableCell sx={{ minWidth: 190, fontWeight: 800, color: '#566b84', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>Batch ID &amp; Name</TableCell><TableCell sx={{ minWidth: 330, fontWeight: 800, color: '#566b84', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>Training Dates</TableCell><TableCell sx={{ minWidth: 125, fontWeight: 800, color: '#566b84', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>Duration</TableCell><TableCell sx={{ minWidth: 125, fontWeight: 800, color: '#566b84', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>Status</TableCell></TableRow></TableHead>
            <TableBody>{phaseBatchRows.map(({ batch, dates, recordCount }, index) => {
            const fallbackDate = date(value(batch, 'trainingStartDate'));
            const trainingDays = dates.length || (fallbackDate ? 1 : 0);
            const status = value(batch, 'status') || 'In progress';
            const color = /complete/i.test(status) ? 'success' : /progress/i.test(status) ? 'primary' : 'secondary';
            const durationHours = value(batch, 'trainingHours', 'durationHours');
            return <TableRow key={`${batch.id}-${index}`} hover>
              <TableCell sx={{ verticalAlign: 'top', whiteSpace: 'normal', overflowWrap: 'anywhere' }}><Typography variant="body2" fontWeight={750} color="primary.main" sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{phaseOf(batch, projects)}</Typography><Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{value(batch, 'trainingPlanName', 'trainingPlanCode')}</Typography></TableCell>
              <TableCell sx={{ verticalAlign: 'top', whiteSpace: 'normal', overflowWrap: 'anywhere' }}><Typography variant="body2" fontWeight={750} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{value(batch, 'batchCode') || 'Training batch'}</Typography><Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{value(batch, 'name')}{recordCount > 1 ? ' · Phase dates combined' : ''}</Typography></TableCell>
              <TableCell sx={{ verticalAlign: 'top' }}><Stack direction="row" spacing={.6} useFlexGap flexWrap="wrap">{dates.length ? dates.map((sessionDate, dayIndex) => <Chip key={sessionDate} size="small" variant="outlined" label={`Day ${dayIndex + 1} · ${dateLabel(sessionDate)}`} />) : fallbackDate ? <Chip size="small" variant="outlined" label={`Day 1 · ${dateLabel(fallbackDate)}`} /> : <Chip size="small" variant="outlined" label="Dates to be confirmed" />}</Stack></TableCell>
              <TableCell sx={{ verticalAlign: 'top', overflowWrap: 'anywhere' }}><Typography variant="body2">{trainingDays ? `${trainingDays} day${trainingDays === 1 ? '' : 's'}` : 'Pending'}</Typography><Typography variant="caption" color="text.secondary">{durationHours ? `${durationHours} hours` : batch.trainingStartTime ? `${batch.trainingStartTime}${batch.trainingEndTime ? ` – ${batch.trainingEndTime}` : ''}` : '—'}</Typography></TableCell>
              <TableCell sx={{ verticalAlign: 'top' }}><Chip size="small" color={color} label={status} /></TableCell>
            </TableRow>;
          })}</TableBody>
          </Table></TableContainer> : <Empty>No batch details are linked to your trainee account yet.</Empty>}
        </Paper>

        <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, border: '1px solid #dfe8f5', borderRadius: 2, minWidth: 0 }}>
          <PanelTitle icon={<EventAvailableOutlinedIcon fontSize="small" />}>My Schedule</PanelTitle>
          {scheduleSessions.length ? <Stack spacing={.75}>{scheduleSessions.slice(0, 5).map(({ batch, date: sessionDate }, index) => <Box key={`${batch.id}-${sessionDate}-${index}`} sx={{ display: 'grid', gridTemplateColumns: { xs: '44px minmax(0,1fr)', sm: '48px minmax(0,1fr) auto' }, alignItems: 'center', gap: 1, p: 1, border: '1px solid #e7edf5', borderRadius: 1.5, bgcolor: '#fbfdff' }}>
            <Box sx={{ textAlign: 'center', p: .5, bgcolor: '#edf5ff', borderRadius: 1, color: '#1769aa' }}><Typography variant="caption" display="block" fontWeight={800}>{new Date(`${sessionDate}T12:00:00`).getDate()}</Typography><Typography variant="caption" display="block" sx={{ fontSize: 10 }}>{new Date(`${sessionDate}T12:00:00`).toLocaleDateString(undefined, { month: 'short' })}</Typography><Typography variant="caption" display="block" sx={{ fontSize: 9 }}>{new Date(`${sessionDate}T12:00:00`).getFullYear()}</Typography></Box>
            <Box sx={{ minWidth: 0 }}><Typography variant="body2" fontWeight={750} sx={{ overflowWrap: 'anywhere' }}>{phaseOf(batch, projects)}</Typography><Typography variant="caption" display="block" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{value(batch, 'batchCode', 'name') || 'Training session'}</Typography><Stack direction="row" spacing={.8} alignItems="center" sx={{ mt: .25 }}><AccessTimeOutlinedIcon sx={{ fontSize: 13 }} /><Typography variant="caption">{value(batch, 'trainingStartTime') || 'Time pending'}{batch.trainingEndTime ? ` – ${batch.trainingEndTime}` : ''}</Typography></Stack><Stack direction="row" spacing={.8} alignItems="center"><LocationOnOutlinedIcon sx={{ fontSize: 13 }} /><Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>{value(batch, 'venue', 'schoolUdiseVenue') || (batch.meetingUrl || batch.meetingLink ? 'Online' : 'Venue pending')}</Typography></Stack></Box>
            <Chip size="small" color="info" label="Upcoming" sx={{ gridColumn: { xs: '2', sm: 'auto' }, justifySelf: 'start' }} />
          </Box>)}</Stack> : <Empty>No upcoming sessions have been scheduled for your batches.</Empty>}
        </Paper>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
        <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, border: '1px solid #dfe8f5', borderRadius: 2 }}>
          <PanelTitle icon={<FactCheckOutlinedIcon fontSize="small" />}>My Attendance</PanelTitle>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 2 }} alignItems="center" justifyContent="center" sx={{ py: 1 }}>
            <Box sx={{ width: 106, height: 106, borderRadius: '50%', background: attendanceBackground, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Box sx={{ width: 78, height: 78, borderRadius: '50%', bgcolor: '#fff', display: 'grid', placeItems: 'center' }}><Typography variant="h6" fontWeight={850}>{attendance.percentage === null ? '—' : `${Math.round(attendance.percentage)}%`}</Typography></Box></Box>
            <Stack spacing={.7} sx={{ width: '100%', minWidth: 0, flex: 1, maxWidth: 260 }}>{[["#16a34a", 'Present', attendance.present], ["#ef4444", 'Absent', attendance.absent], ["#94a3b8", 'Total Training Days', attendance.expected]].map(([color, label, count]) => <Stack key={String(label)} direction="row" justifyContent="space-between" alignItems="center" sx={{ p: .7, border: '1px solid #edf1f6', borderRadius: 1, gap: .75 }}><Stack direction="row" spacing={.7} alignItems="center" sx={{ minWidth: 0 }}><Box sx={{ width: 9, height: 9, borderRadius: .5, bgcolor: color, flexShrink: 0 }} /><Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>{label}</Typography></Stack><Typography variant="caption" fontWeight={800}>{count}</Typography></Stack>)}</Stack>
          </Stack>
        </Paper>
        <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, border: '1px solid #dfe8f5', borderRadius: 2, minHeight: 180 }}>
          <PanelTitle icon={<MenuBookOutlinedIcon fontSize="small" />}>Learning Resources</PanelTitle>
          {resources.length ? <Stack spacing={.6}>{resources.slice(0, 4).map((item, index) => <Box key={`${item.batch.id}-${item.name}-${index}`} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, py: .7, borderTop: '1px solid #edf1f6' }}><Typography variant="body2" fontWeight={650}>{item.name}</Typography><Typography variant="caption" color="text.secondary">{item.batch.batchCode || item.range}</Typography></Box>)}<Button size="small" href={`${import.meta.env.BASE_URL}content-library`} sx={{ alignSelf: 'flex-start', textTransform: 'none' }}>Open learning library</Button></Stack> : <Empty>No learning resources are available yet. Training materials appear here when assigned.</Empty>}
        </Paper>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
        <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, border: '1px solid #dfe8f5', borderRadius: 2, minHeight: 180 }}>
          <PanelTitle icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />}>Pending Tasks</PanelTitle>
          {taskCount ? <><Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mb: 1 }}><Chip size="small" color={pendingAssessments.length + assessmentResourcesPending.length ? 'warning' : 'default'} label={`${pendingAssessments.length + assessmentResourcesPending.length} assessments`} /><Chip size="small" color={pendingFeedback.length + feedbackResourcesPending.length ? 'warning' : 'default'} label={`${pendingFeedback.length + feedbackResourcesPending.length} feedback forms`} /></Stack><Stack spacing={.5}>{[...pendingAssessments.map(row => value(row, 'title', 'assessmentName') || 'Assessment'), ...assessmentResourcesPending.map(row => row.name), ...pendingFeedback.map(row => value(row, 'title', 'formName') || 'Feedback form'), ...feedbackResourcesPending.map(row => row.name)].slice(0, 4).map((task, index) => <Typography key={`${task}-${index}`} variant="body2" sx={{ borderTop: '1px solid #edf1f6', py: .5 }}>{task}</Typography>)}</Stack><Button size="small" href={`${import.meta.env.BASE_URL}assessments`} sx={{ mt: .75, textTransform: 'none' }}>Open tasks</Button></> : <DashboardEmptyState kind="tasks" title="No pending tasks." description="You are all caught up! There are no assessments or feedback forms pending." />}
        </Paper>
        <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, border: '1px solid #dfe8f5', borderRadius: 2, minHeight: 180 }}>
          <PanelTitle icon={<WorkspacePremiumOutlinedIcon fontSize="small" />}>My Certificate</PanelTitle>
          {certificates.length ? <Stack spacing={.7}>{certificates.slice(0, 3).map((certificate, index) => { const link = value(certificate, 'downloadUrl', 'certificateUrl'); return <Box key={`${value(certificate, 'id')}-${index}`} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, borderTop: '1px solid #edf1f6', py: .8 }}><Box><Typography variant="body2" fontWeight={700}>{value(certificate, 'title', 'certificateName') || 'Training certificate'}</Typography><Typography variant="caption" color="text.secondary">{value(certificate, 'certificateNumber') || 'Issued certificate'}</Typography></Box>{link ? <Button size="small" href={link} target="_blank" rel="noreferrer" sx={{ textTransform: 'none' }}>Download</Button> : <Button size="small" onClick={() => openCertificateForPrint(certificate)} sx={{ textTransform: 'none' }}>Download / Print</Button>}</Box>; })}<Button size="small" href={`${import.meta.env.BASE_URL}certificates`} sx={{ textTransform: 'none' }}>View certificates</Button></Stack> : <DashboardEmptyState kind="certificate" title="No certificate issued yet." description="Certificates will appear here once you complete the training requirements." />}
        </Paper>
      </Box>
    </Box><Footer /></main></div>;
}
