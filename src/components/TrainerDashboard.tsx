import { useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { getSession } from '../auth';
import { batchIdentifiers } from '../batchCodes';
import { formatDate } from '../dateFormat';

type Row = Record<string, unknown>;
type Batch = Row & { id: string; batchCode?: string; name?: string; trainerCode?: string; trainerName?: string; projectId?: string; projectName?: string; projectPlanAssociationId?: string; trainingPlanCode?: string; trainingDates?: string[]; trainingStartDate?: string; trainingEndAuto?: string; trainingDuration?: number; trainingStartTime?: string; trainingEndTime?: string; status?: string; schoolUdiseVenue?: string; state?: string; district?: string };
const KEYS = { batches: 'teacher-training-batch-plan-uses', registrations: 'teacher-training-registrations', attendance: 'teacher-training-attendance-records', assessments: 'teacher-training-assessment-records', feedback: 'teacher-training-feedback-records' };
const UNSPECIFIED_PHASE = '__unspecified__';
function readRows<T extends Row>(key: string): T[] { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.filter(row => row && typeof row === 'object') as T[] : []; } catch { return []; } }
function text(value: unknown) { return typeof value === 'string' ? value : ''; }
function date(value: unknown) { return text(value).slice(0, 10); }
function businessToday() {
  const zone = import.meta.env.VITE_BUSINESS_TIME_ZONE?.trim() || 'Asia/Kolkata';
  const asDate = (timeZone: string) => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const values = Object.fromEntries(parts.map(part => [part.type, part.value])); return `${values.year}-${values.month}-${values.day}`; };
  try { return asDate(zone); } catch { return asDate('Asia/Kolkata'); }
}
function scheduledDays(batch: Batch) {
  if (Array.isArray(batch.trainingDates) && batch.trainingDates.length) return [...new Set(batch.trainingDates.map(date).filter(Boolean))].sort();
  const start = date(batch.trainingStartDate); if (!start) return [];
  const current = new Date(`${start}T12:00:00`); const dates: string[] = []; const duration = Math.max(1, Math.min(365, Number(batch.trainingDuration) || 1));
  while (dates.length < duration) { if (current.getDay() !== 0 && current.getDay() !== 6) dates.push(`${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`); current.setDate(current.getDate() + 1); }
  return dates;
}
function batchRef(row: Row) { return text(row.batchId ?? row.batchCode ?? row.batchUniqueId); }
function personRef(row: Row) { return text(row.traineeId ?? row.participantId ?? row.userId ?? row.registrationId ?? row.id); }
function isApproved(row: Row) { return row.approved === true || ['approved', 'confirmed', 'enrolled'].includes(text(row.status).toLowerCase()); }
function isPendingApproval(row: Row) { return row.approved === false || ['pending', 'submitted', 'awaiting approval', 'requested'].includes(text(row.status).toLowerCase()); }
function isDone(row: Row) { return row.completed === true || ['completed', 'complete', 'submitted', 'graded', 'passed'].includes(text(row.status).toLowerCase()); }
function fmtDate(value: string) { return formatDate(value); }
function dayKey(dateValue: Date) { return `${dateValue.getFullYear()}-${String(dateValue.getMonth() + 1).padStart(2, '0')}-${String(dateValue.getDate()).padStart(2, '0')}`; }
function Card({ title, value, detail, color = '#153f68' }: { title: string; value: string | number; detail: string; color?: string }) { return <Paper elevation={0} sx={{ p: 1.75, border: '1px solid #e3ebf3', borderRadius: 2, minHeight: 112 }}><Typography variant="caption" sx={{ color: '#60788e', fontWeight: 700 }}>{title}</Typography><Typography variant="h4" sx={{ mt: .6, color, fontWeight: 800, fontSize: 'clamp(23px,2vw,30px)', letterSpacing: '-.6px' }}>{value}</Typography><Typography variant="caption" color="text.secondary">{detail}</Typography></Paper>; }

export default function TrainerDashboard() {
  const session = getSession();
  const batches = useMemo(() => readRows<Batch>(KEYS.batches), []);
  const registrations = useMemo(() => readRows<Row>(KEYS.registrations), []);
  const attendance = useMemo(() => readRows<Row>(KEYS.attendance), []);
  const assessments = useMemo(() => readRows<Row>(KEYS.assessments), []);
  const feedback = useMemo(() => readRows<Row>(KEYS.feedback), []);
  const userId = session?.userId ?? '';
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedPhase, setSelectedPhase] = useState('');
  const [projectPhaseView, setProjectPhaseView] = useState<'project' | 'phase'>('phase');
  const assignedBatches = batches.filter(batch => text(batch.trainerCode).toLowerCase() === userId.toLowerCase() && !['cancelled', 'archived'].includes(text(batch.status).toLowerCase()));
  const projectOptions = [...new Map(assignedBatches.map(batch => [text(batch.projectId) || text(batch.projectName), { id: text(batch.projectId) || text(batch.projectName), name: text(batch.projectName) || 'Assigned project' }] as const)).values()];
  const projectBatches = selectedProject ? assignedBatches.filter(batch => (text(batch.projectId) || text(batch.projectName)) === selectedProject) : assignedBatches;
  const phaseOptions = [...new Map(projectBatches.map(batch => { const phaseId = text(batch.phaseId) || text(batch.phaseName) || text(batch.phase); return [phaseId || UNSPECIFIED_PHASE, { id: phaseId || UNSPECIFIED_PHASE, name: text(batch.phaseName) || text(batch.phase) || (phaseId ? `Phase ${phaseId}` : 'Unspecified Phases') }] as const; })).values()];
  const myBatches = projectBatches.filter(batch => !selectedPhase || (selectedPhase === UNSPECIFIED_PHASE ? !(text(batch.phaseId) || text(batch.phaseName) || text(batch.phase)) : (text(batch.phaseId) || text(batch.phaseName) || text(batch.phase)) === selectedPhase));
  const identifiers = (batch: Batch) => new Set(batchIdentifiers(batch));
  const related = (rows: Row[], batch: Batch) => rows.filter(row => identifiers(batch).has(batchRef(row)));
  const activeBatches = myBatches.filter(batch => !['completed'].includes(text(batch.status).toLowerCase()));
  const today = businessToday();
  const calendarBase = (() => { const [year, month] = today.split('-').map(Number); return new Date(year, month - 1, 1); })();
  const [visibleMonth, setVisibleMonth] = useState(calendarBase);
  const [selectedCalendarDay, setSelectedCalendarDay] = useState(today);
  const monthKey = `${visibleMonth.getFullYear()}-${String(visibleMonth.getMonth() + 1).padStart(2, '0')}`;
  const monthOptions = [...new Set([today.slice(0, 7), ...assignedBatches.flatMap(batch => scheduledDays(batch).map(day => day.slice(0, 7))).filter(Boolean)])].sort();
  const monthLabel = (key: string) => { const [year, month] = key.split('-').map(Number); return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }); };
  const upcoming = myBatches.flatMap(batch => scheduledDays(batch).filter(day => day >= today && day.startsWith(monthKey)).map(day => ({ batch, day }))).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 10);
  const assignedDates = new Map<string, Batch[]>();
  for (const batch of activeBatches) for (const day of scheduledDays(batch)) assignedDates.set(day, [...(assignedDates.get(day) ?? []), batch]);
  const conflictCount = [...assignedDates.values()].reduce((total, dayBatches) => {
    let count = 0;
    for (let left = 0; left < dayBatches.length; left++) for (let right = left + 1; right < dayBatches.length; right++) {
      const first = dayBatches[left], second = dayBatches[right];
      const firstStart = text(first.trainingStartTime), firstEnd = text(first.trainingEndTime), secondStart = text(second.trainingStartTime), secondEnd = text(second.trainingEndTime);
      if (!firstStart || !firstEnd || !secondStart || !secondEnd || (firstStart < secondEnd && secondStart < firstEnd)) count++;
    }
    return total + count;
  }, 0);
  const pendingApprovals = myBatches.flatMap(batch => related(registrations, batch).filter(isPendingApproval).map(row => ({ batch, row })));
  const attendanceByDay = myBatches.flatMap(batch => {
    const ids = identifiers(batch); const trainees = related(registrations, batch).filter(row => !['cancelled', 'rejected', 'withdrawn'].includes(text(row.status).toLowerCase()));
    return scheduledDays(batch).filter(day => day <= today && day.startsWith(monthKey)).flatMap(day => {
      const saved = related(attendance, batch).filter(row => date(row.trainingDate ?? row.attendanceDate ?? row.date) === day);
      const presentIds = new Set(saved.map(personRef).filter(Boolean));
      const missing = trainees.filter(person => { const id = personRef(person); return !id || !presentIds.has(id); });
      return missing.length ? [{ batch, day, missing: missing.length }] : [];
    });
  }).sort((a, b) => a.day.localeCompare(b.day));
  const pendingAssessmentTasks = myBatches.flatMap(batch => {
    const trainees = related(registrations, batch).filter(row => isApproved(row) || !row.status);
    const doneRecords = related(assessments, batch).filter(isDone);
    const pending = Math.max(0, trainees.length - doneRecords.length);
    return pending ? [{ batch, pending, total: trainees.length }] : [];
  });
  const pendingFeedbackTasks = myBatches.flatMap(batch => {
    const trainees = related(registrations, batch).filter(row => isApproved(row) || !row.status);
    const responses = related(feedback, batch).length;
    const pending = Math.max(0, trainees.length - responses);
    return pending ? [{ batch, pending, total: trainees.length }] : [];
  });
  const monthYear = visibleMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const calendarCells: (Date | null)[] = [...Array(visibleMonth.getDay()).fill(null)];
  for (let day = 1; day <= new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate(); day++) calendarCells.push(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day));
  while (calendarCells.length % 7) calendarCells.push(null);
  const selectedDayBatches = assignedDates.get(selectedCalendarDay) ?? [];
  const evidenceRows = readRows<Row>('teacher-training-trainer-evidence').filter(row => text(row.trainerUserId).toLowerCase() === userId.toLowerCase() && myBatches.some(batch => text(row.batch).toLowerCase().startsWith((text(batch.batchCode) || text(batch.name) || batch.id).toLowerCase())));
  const pendingEvidence = evidenceRows.filter(row => text(row.status).toLowerCase() === 'pending').length;
  const batchCompletionLabel = (batch: Batch) => text(batch.status) || 'Scheduled';
  const assignedBatchRows = myBatches.map(batch => ({ batch, nextSession: scheduledDays(batch).find(day => day >= today && day.startsWith(monthKey)) ?? '' })).sort((a, b) => (a.nextSession || '9999-99-99').localeCompare(b.nextSession || '9999-99-99'));
  const projectPhaseRows = (() => {
    const groups = new Map<string, { projectId: string; projectName: string; phaseId: string; phaseName: string; batches: Batch[] }>();
    for (const batch of assignedBatches) {
      const projectId = text(batch.projectId) || text(batch.projectName);
      const projectName = text(batch.projectName) || 'Assigned project';
      const phaseId = text(batch.phaseId) || text(batch.phaseName) || text(batch.phase);
      const phaseName = text(batch.phaseName) || text(batch.phase) || (phaseId ? `Phase ${phaseId}` : 'Unspecified phase');
      const key = projectPhaseView === 'project' ? projectId : `${projectId}::${phaseId}`;
      const group = groups.get(key) ?? { projectId, projectName, phaseId, phaseName, batches: [] };
      group.batches.push(batch);
      groups.set(key, group);
    }
    return [...groups.values()].map(group => {
      const upcomingCount = group.batches.reduce((sum, batch) => sum + scheduledDays(batch).filter(day => day >= today && day.startsWith(monthKey)).length, 0);
      const attendanceCount = group.batches.reduce((sum, batch) => sum + scheduledDays(batch).filter(day => day <= today && day.startsWith(monthKey)).filter(day => {
        const trainees = related(registrations, batch).filter(row => !['cancelled', 'rejected', 'withdrawn'].includes(text(row.status).toLowerCase()));
        const presentIds = new Set(related(attendance, batch).filter(row => date(row.trainingDate ?? row.attendanceDate ?? row.date) === day).map(personRef).filter(Boolean));
        return trainees.some(person => { const id = personRef(person); return !id || !presentIds.has(id); });
      }).length, 0);
      return { ...group, upcomingCount, attendanceCount };
    });
  })();

  return <div className="app"><Sidebar /><main className="main"><Topbar title="Trainer Dashboard" description={`Your assigned training schedule and delivery tasks · ${userId}`} />
    <Box sx={{ maxWidth: 1480, mx: 'auto', pb: 3 }}>
      <Paper elevation={0} sx={{ p: 1.5, mb: 1.5, border: '1px solid #e3ebf3', borderRadius: 2, bgcolor: '#f5f8fe' }}><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.2fr .75fr' }, gap: 1.25, alignItems: 'center' }}><Stack direction="row" spacing={1} alignItems="center"><Chip size="medium" label={<FolderOutlinedIcon sx={{ fontSize: 24, color: '#176fba' }} />} sx={{ height: 52, width: 52, bgcolor: '#fff', border: '1px solid #e4edf8' }} /><TextField select fullWidth size="small" label="Project" value={selectedProject} onChange={event => { setSelectedProject(event.target.value); setSelectedPhase(''); }}><MenuItem value="">All Projects ({projectOptions.length})</MenuItem>{projectOptions.map(project => <MenuItem key={project.id} value={project.id}>{project.name}</MenuItem>)}</TextField></Stack><Stack direction="row" spacing={1} alignItems="center"><Chip size="medium" label={<FolderOutlinedIcon sx={{ fontSize: 24, color: '#176fba' }} />} sx={{ height: 52, width: 52, bgcolor: '#fff', border: '1px solid #e4edf8' }} /><TextField select fullWidth size="small" label="Phase" value={selectedPhase} onChange={event => setSelectedPhase(event.target.value)}><MenuItem value="">All Phases ({new Set(assignedBatches.map(batch => text(batch.phaseId) || text(batch.phaseName) || text(batch.phase)).filter(Boolean)).size})</MenuItem>{phaseOptions.map(phase => <MenuItem key={phase.id} value={phase.id}>{phase.name}</MenuItem>)}</TextField></Stack><Stack direction="row" spacing={1} alignItems="center"><Chip size="medium" label={<CalendarMonthIcon sx={{ fontSize: 24, color: '#176fba' }} />} sx={{ height: 52, width: 52, bgcolor: '#fff', border: '1px solid #e4edf8' }} /><TextField select fullWidth size="small" label="Month" value={monthKey} onChange={event => { const [year, month] = event.target.value.split('-').map(Number); setVisibleMonth(new Date(year, month - 1, 1)); setSelectedCalendarDay(event.target.value === today.slice(0, 7) ? today : `${event.target.value}-01`); }}>{monthOptions.map(month => <MenuItem key={month} value={month}>{monthLabel(month)}</MenuItem>)}</TextField></Stack></Box></Paper>
      <Paper elevation={0} sx={{ p: 2, mb: 1.5, border: '1px solid #e3ebf3', borderRadius: 2 }}><Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}><Typography variant="h6" sx={{ fontWeight: 800 }}>My Projects &amp; Phases</Typography><Stack direction="row" sx={{ border: '1px solid #b9cce0', borderRadius: 1.5, overflow: 'hidden' }}><Button size="small" onClick={() => setProjectPhaseView('project')} variant={projectPhaseView === 'project' ? 'contained' : 'text'} sx={{ borderRadius: 0, textTransform: 'none' }}>By Project</Button><Button size="small" onClick={() => setProjectPhaseView('phase')} variant={projectPhaseView === 'phase' ? 'contained' : 'text'} sx={{ borderRadius: 0, textTransform: 'none' }}>By Phase</Button></Stack></Stack><TableContainer><Table size="small"><TableHead><TableRow sx={{ bgcolor: '#f3f7fc' }}>{projectPhaseView === 'phase' && <TableCell sx={{ fontWeight: 750 }}>Phase</TableCell>}<TableCell sx={{ fontWeight: 750 }}>Project</TableCell><TableCell align="center" sx={{ fontWeight: 750 }}>My Batches</TableCell><TableCell align="center" sx={{ fontWeight: 750 }}>Upcoming Sessions</TableCell><TableCell align="center" sx={{ fontWeight: 750 }}>Attendance Pending</TableCell><TableCell /></TableRow></TableHead><TableBody>{projectPhaseRows.map((row, index) => <TableRow key={`${row.projectId}-${row.phaseId}-${index}`} hover onClick={() => { setSelectedProject(row.projectId); setSelectedPhase(projectPhaseView === 'phase' ? (row.phaseId || UNSPECIFIED_PHASE) : ''); }} sx={{ cursor: 'pointer' }}>{projectPhaseView === 'phase' && <TableCell><Stack direction="row" spacing={1} alignItems="center"><LayersOutlinedIcon sx={{ fontSize: 18, color: '#176fba' }} /><Typography variant="body2" sx={{ fontWeight: 700 }}>{row.phaseName}</Typography></Stack></TableCell>}<TableCell><Typography variant="body2" sx={{ fontWeight: 650 }}>{row.projectName}</Typography></TableCell><TableCell align="center">{row.batches.length}</TableCell><TableCell align="center" sx={{ color: row.upcomingCount ? '#176fba' : 'text.primary', fontWeight: 750 }}>{row.upcomingCount}</TableCell><TableCell align="center" sx={{ color: row.attendanceCount ? '#c45100' : '#078347', fontWeight: 750 }}>{row.attendanceCount}</TableCell><TableCell align="right" sx={{ color: '#17365d', fontSize: 20 }}>›</TableCell></TableRow>)}{!projectPhaseRows.length && <TableRow><TableCell colSpan={6}><Typography color="text.secondary">No project or phase assignments are available.</Typography></TableCell></TableRow>}</TableBody></Table></TableContainer></Paper>
      <Typography variant="h6" sx={{ mb: 1, fontWeight: 800 }}>Training Overview &amp; Daily Operations</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr))', xl: 'repeat(8,minmax(0,1fr))' }, gap: 1 }}>
        <Card title="Projects" value={new Set(myBatches.map(batch => text(batch.projectId) || text(batch.projectName)).filter(Boolean)).size} detail={`${projectOptions.length} assigned`} />
        <Card title="Phases" value={new Set(myBatches.map(batch => text(batch.phaseId) || text(batch.phaseName) || text(batch.phase)).filter(Boolean)).size} detail="In this scope" />
        <Card title="Batches" value={myBatches.length} detail={`${activeBatches.length} active`} />
        <Card title="Upcoming sessions" value={upcoming.length} detail={monthYear} />
        <Card title="Registration approvals" value={pendingApprovals.length} detail="Awaiting review" color={pendingApprovals.length ? '#b66b00' : '#078347'} />
        <Card title="Attendance pending" value={attendanceByDay.length} detail="Training days" color={attendanceByDay.length ? '#b66b00' : '#078347'} />
        <Card title="Assessments & feedback" value={pendingAssessmentTasks.reduce((sum, task) => sum + task.pending, 0) + pendingFeedbackTasks.reduce((sum, task) => sum + task.pending, 0)} detail={`${pendingAssessmentTasks.reduce((sum, task) => sum + task.pending, 0)} assessments · ${pendingFeedbackTasks.reduce((sum, task) => sum + task.pending, 0)} feedback`} color={pendingAssessmentTasks.length || pendingFeedbackTasks.length ? '#b66b00' : '#078347'} />
        <Card title="Evidence review" value={pendingEvidence} detail={`${evidenceRows.length} submitted`} color={pendingEvidence ? '#b66b00' : '#078347'} />
      </Box>
      {!myBatches.length && <Alert severity="info" sx={{ mt: 1.5 }}>No batches are assigned to {userId}. Your schedule will appear here after an administrator assigns you as trainer.</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '.85fr 1.15fr' }, gap: 1.5, mt: 1.5 }}>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}><Stack direction="row" spacing={1} alignItems="center"><CalendarMonthIcon color="primary" /><Typography variant="h6" sx={{ fontWeight: 750 }}>My Training Calendar</Typography></Stack><Stack direction="row" spacing={.5} alignItems="center"><Button size="small" aria-label="Previous month" onClick={() => { const month = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1); setVisibleMonth(month); setSelectedCalendarDay(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-01`); }}>‹</Button><Typography variant="body2" sx={{ minWidth: 135, textAlign: 'center', fontWeight: 700 }}>{monthYear}</Typography><Button size="small" aria-label="Next month" onClick={() => { const month = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1); setVisibleMonth(month); setSelectedCalendarDay(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-01`); }}>›</Button></Stack></Stack>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: .5 }}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <Typography key={day} variant="caption" align="center" sx={{ color: '#6c8297', fontWeight: 700, py: .5 }}>{day}</Typography>)}{calendarCells.map((cell, index) => { if (!cell) return <Box key={`empty-${index}`} />; const key = dayKey(cell); const scheduled = assignedDates.get(key) ?? []; const isSelected = key === selectedCalendarDay; const attendancePending = attendanceByDay.some(item => item.day === key); return <Button key={key} onClick={() => setSelectedCalendarDay(key)} aria-label={`${fmtDate(key)}${scheduled.length ? `, ${scheduled.length} assigned session(s)` : ', available'}`} sx={{ minWidth: 0, minHeight: 42, p: .5, display: 'flex', flexDirection: 'column', gap: .15, border: isSelected ? '2px solid #176fba' : '1px solid transparent', borderRadius: 2, bgcolor: isSelected ? '#176fba' : 'transparent', color: isSelected ? '#fff' : '#193b58', '&:hover': { bgcolor: isSelected ? '#176fba' : '#f2f7fd' } }}><Typography variant="body2" sx={{ fontWeight: key === today ? 800 : 600 }}>{cell.getDate()}</Typography>{scheduled.length > 0 && <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: attendancePending ? '#f97316' : '#16a34a' }} />}</Button>; })}</Box>
          <Stack direction="row" spacing={2} sx={{ mt: 1.5 }}><Stack direction="row" spacing={.7} alignItems="center"><Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#16a34a' }} /><Typography variant="caption">Training session</Typography></Stack><Stack direction="row" spacing={.7} alignItems="center"><Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#f97316' }} /><Typography variant="caption">Attendance pending</Typography></Stack></Stack>
        </Paper>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}><Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}><Stack direction="row" spacing={1} alignItems="center"><CalendarMonthIcon color="primary" /><Typography variant="h6" sx={{ fontWeight: 750 }}>{selectedCalendarDay === today ? "Today's Sessions" : 'Sessions'} — {fmtDate(selectedCalendarDay)}</Typography></Stack><Button size="small" href={`${import.meta.env.BASE_URL}batches`} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>View Full Schedule&nbsp; →</Button></Stack>{selectedDayBatches.length ? <Stack spacing={.8}>{selectedDayBatches.map(batch => <Paper key={batch.id} variant="outlined" sx={{ p: 1.1, borderColor: '#e3ebf3', borderRadius: 2 }}><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} alignItems={{ sm: 'center' }}><Chip size="small" label={`${batch.trainingStartTime || 'Time not set'}${batch.trainingEndTime ? ` – ${batch.trainingEndTime}` : ''}`} sx={{ bgcolor: '#eaf2ff', color: '#174a78', fontWeight: 700 }} /><Box sx={{ flex: 1, minWidth: 0 }}><Typography variant="body2" sx={{ fontWeight: 750 }}>{batch.batchCode || batch.name || 'Training session'}{batch.schoolName ? ` · ${text(batch.schoolName)}` : ''}</Typography><Typography variant="caption" color="text.secondary">{text(batch.projectName) || 'Assigned project'}{text(batch.phaseName ?? batch.phase) ? `  |  ${text(batch.phaseName ?? batch.phase)}` : ''}</Typography></Box><Chip size="small" color="success" label={text(batch.status) || 'Scheduled'} /></Stack></Paper>)}</Stack> : <Box sx={{ py: 5, textAlign: 'center' }}><Typography variant="body1" sx={{ fontWeight: 700 }}>No sessions scheduled</Typography><Typography variant="body2" color="text.secondary">No assigned training sessions on {fmtDate(selectedCalendarDay)}.</Typography></Box>}</Paper>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.45fr 1fr' }, gap: 1.5, mt: 1.5 }}>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}><Stack direction="row" spacing={1} alignItems="center"><CalendarMonthIcon color="primary" /><Typography variant="h6" sx={{ fontWeight: 750 }}>My Assigned Batches ({myBatches.length})</Typography></Stack><Button size="small" href={`${import.meta.env.BASE_URL}batches`} sx={{ textTransform: 'none' }}>View All&nbsp; →</Button></Stack>
          <TableContainer><Table size="small"><TableHead><TableRow sx={{ bgcolor: '#f3f7fc' }}><TableCell sx={{ fontWeight: 750 }}>Batch ID</TableCell><TableCell sx={{ fontWeight: 750 }}>Project / Phase</TableCell><TableCell sx={{ fontWeight: 750 }}>Next Session</TableCell><TableCell sx={{ fontWeight: 750 }}>Status</TableCell></TableRow></TableHead><TableBody>{assignedBatchRows.slice(0, 4).map(({ batch, nextSession }) => <TableRow key={batch.id}><TableCell><Chip size="small" label={batch.batchCode || batch.id} sx={{ bgcolor: '#eaf2ff', color: '#174a78', fontWeight: 700 }} /></TableCell><TableCell><Typography variant="body2" sx={{ fontWeight: 650 }}>{text(batch.projectName) || 'Assigned project'}</Typography><Typography variant="caption" color="text.secondary">{text(batch.phaseName ?? batch.phase) || (text(batch.phaseId) ? `Phase ${text(batch.phaseId)}` : 'Unspecified phase')}</Typography></TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{nextSession ? fmtDate(nextSession) : '—'}</TableCell><TableCell><Chip size="small" color={text(batch.status).toLowerCase() === 'completed' ? 'success' : 'primary'} label={text(batch.status) || 'Scheduled'} /></TableCell></TableRow>)}{!assignedBatchRows.length && <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">No batches match this project and phase selection.</Typography></TableCell></TableRow>}</TableBody></Table></TableContainer>
        </Paper>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 750, mb: 1 }}>Pending Actions</Typography>
          <Stack divider={<Box sx={{ borderBottom: '1px solid #edf1f5' }} />}>
            {[
              { label: 'Attendance to be marked', count: attendanceByDay.reduce((sum, item) => sum + item.missing, 0), href: `${import.meta.env.BASE_URL}attendance`, Icon: EventAvailableOutlinedIcon, color: '#536b86', tint: '#f1f5fa' },
              { label: 'Registration approvals', count: pendingApprovals.length, href: `${import.meta.env.BASE_URL}registration-requests`, Icon: HowToRegOutlinedIcon, color: '#536b86', tint: '#f1f5fa' },
              { label: 'Trainer allocation conflicts', count: conflictCount, href: `${import.meta.env.BASE_URL}batches`, Icon: WarningAmberOutlinedIcon, color: '#f97316', tint: '#fff6e8' },
              { label: 'Assessment / Feedback pending', count: pendingAssessmentTasks.reduce((sum, task) => sum + task.pending, 0) + pendingFeedbackTasks.reduce((sum, task) => sum + task.pending, 0), href: `${import.meta.env.BASE_URL}assessments`, Icon: AssignmentOutlinedIcon, color: '#e64b4b', tint: '#fff0f0' },
            ].map(({ label, count, href, Icon, color, tint }) => <Box component="a" href={href} key={label} sx={{ minHeight: 48, display: 'flex', alignItems: 'center', gap: 1.25, px: .5, color: 'inherit', textDecoration: 'none', '&:hover': { bgcolor: '#f8fafd' } }}><Box sx={{ width: 32, height: 32, borderRadius: 1.5, bgcolor: tint, display: 'grid', placeItems: 'center', color, flexShrink: 0 }}><Icon fontSize="small" /></Box><Typography variant="body2" sx={{ flex: 1, fontWeight: 650 }}>{label}</Typography><Chip size="small" label={count} sx={{ minWidth: 32, bgcolor: count ? '#ffeded' : '#e7f7ee', color: count ? '#e64b4b' : '#13834b', fontWeight: 750 }} /><Typography aria-hidden="true" sx={{ color: '#27415f', fontSize: 22, lineHeight: 1 }}>›</Typography></Box>)}
          </Stack>
        </Paper>
      </Box>
    </Box><Footer /></main></div>;
}
