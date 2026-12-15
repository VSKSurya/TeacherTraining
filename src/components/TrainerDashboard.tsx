import { useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { getSession } from '../auth';
import { batchIdentifiers } from '../batchCodes';
import { formatDate } from '../dateFormat';

type Row = Record<string, unknown>;
type Batch = Row & { id: string; batchCode?: string; name?: string; trainerCode?: string; trainerName?: string; projectId?: string; projectName?: string; projectPlanAssociationId?: string; trainingPlanCode?: string; trainingDates?: string[]; trainingStartDate?: string; trainingEndAuto?: string; trainingDuration?: number; trainingStartTime?: string; trainingEndTime?: string; status?: string; schoolUdiseVenue?: string; state?: string; district?: string };
const KEYS = { batches: 'teacher-training-batch-plan-uses', registrations: 'teacher-training-registrations', attendance: 'teacher-training-attendance-records', assessments: 'teacher-training-assessment-records', feedback: 'teacher-training-feedback-records' };
const DEFAULT_HOLIDAYS: Row[] = [
  { id: 'h1', name: 'Republic Day', date: '2027-01-26', scope: 'National', active: true },
  { id: 'h2', name: 'Independence Day', date: '2027-08-15', scope: 'National', active: true },
  { id: 'h3', name: 'Maharashtra Day', date: '2027-05-01', scope: 'State', state: 'Maharashtra', active: true },
  { id: 'h4', name: 'Karnataka Rajyotsava', date: '2027-11-01', scope: 'State', state: 'Karnataka', active: true },
];
function readRows<T extends Row>(key: string, fallback: T[] = []): T[] { try { const raw = localStorage.getItem(key); if (raw === null) return fallback; const value: unknown = JSON.parse(raw); return Array.isArray(value) ? value.filter(row => row && typeof row === 'object') as T[] : fallback; } catch { return fallback; } }
function text(value: unknown) { return typeof value === 'string' ? value : ''; }
function date(value: unknown) { return text(value).slice(0, 10); }
function sessionTimesOverlap(a: Batch, b: Batch) {
  const startA = text(a.trainingStartTime) || '00:00'; const endA = text(a.trainingEndTime) || '24:00';
  const startB = text(b.trainingStartTime) || '00:00'; const endB = text(b.trainingEndTime) || '24:00';
  return startA < endB && startB < endA;
}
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
function Card({ title, value, detail, color = '#153f68' }: { title: string; value: string | number; detail: string; color?: string }) { return <Paper elevation={0} sx={{ p: { xs: 1.25, sm: 1.75 }, border: '1px solid #e3ebf3', borderRadius: 2, minHeight: { xs: 96, sm: 112 }, minWidth: 0, overflowWrap: 'anywhere' }}><Typography variant="caption" sx={{ color: '#60788e', fontWeight: 700, lineHeight: 1.25 }}>{title}</Typography><Typography variant="h4" sx={{ mt: .6, color, fontWeight: 800, fontSize: 'clamp(22px,2vw,30px)', letterSpacing: '-.6px' }}>{value}</Typography><Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.25, display: 'block' }}>{detail}</Typography></Paper>; }

export default function TrainerDashboard() {
  const session = getSession();
  const batches = useMemo(() => readRows<Batch>(KEYS.batches), []);
  const registrations = useMemo(() => readRows<Row>(KEYS.registrations), []);
  const attendance = useMemo(() => readRows<Row>(KEYS.attendance), []);
  const assessments = useMemo(() => readRows<Row>(KEYS.assessments), []);
  const feedback = useMemo(() => readRows<Row>(KEYS.feedback), []);
  const holidays = useMemo(() => readRows<Row>('teacher-training-holidays', DEFAULT_HOLIDAYS), []);
  const userId = session?.userId ?? '';
  const assignedBatches = batches.filter(batch => text(batch.trainerCode).toLowerCase() === userId.toLowerCase());
  const myBatches = assignedBatches;
  const holidayByDate = new Map<string, { name: string; scope: 'National' | 'State'; state: string }[]>();
  for (const holiday of holidays) {
    const holidayDate = date(holiday.date);
    const holidayScope = text(holiday.scope);
    if (!holidayDate || holiday.active === false || !['National', 'State'].includes(holidayScope)) continue;
    holidayByDate.set(holidayDate, [...(holidayByDate.get(holidayDate) ?? []), { name: text(holiday.name) || 'Holiday', scope: holidayScope as 'National' | 'State', state: text(holiday.state) }]);
  }
  const assignedProjectCount = new Set(myBatches.map(batch => text(batch.projectId) || text(batch.projectName)).filter(Boolean)).size;
  const operationalBatches = myBatches.filter(batch => !['cancelled', 'archived'].includes(text(batch.status).toLowerCase()));
  const completedBatchCount = myBatches.filter(batch => text(batch.status).toLowerCase() === 'completed').length;
  const identifiers = (batch: Batch) => new Set(batchIdentifiers(batch));
  const related = (rows: Row[], batch: Batch) => rows.filter(row => identifiers(batch).has(batchRef(row)));
  const activeBatches = operationalBatches.filter(batch => !['completed'].includes(text(batch.status).toLowerCase()));
  const conflictingBatches = (batch: Batch) => {
    const dates = new Set(scheduledDays(batch));
    return activeBatches.filter(other => other.id !== batch.id && sessionTimesOverlap(batch, other) && scheduledDays(other).some(day => dates.has(day)));
  };
  const today = businessToday();
  const calendarBase = (() => { const [year, month] = today.split('-').map(Number); return new Date(year, month - 1, 1); })();
  const [visibleMonth, setVisibleMonth] = useState(calendarBase);
  const [selectedCalendarDay, setSelectedCalendarDay] = useState(today);
  const monthKey = `${visibleMonth.getFullYear()}-${String(visibleMonth.getMonth() + 1).padStart(2, '0')}`;
  const upcoming = operationalBatches.flatMap(batch => scheduledDays(batch).filter(day => day >= today && day.startsWith(monthKey)).map(day => ({ batch, day }))).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 10);
  const assignedDates = new Map<string, Batch[]>();
  for (const batch of activeBatches) for (const day of scheduledDays(batch)) assignedDates.set(day, [...(assignedDates.get(day) ?? []), batch]);
  const pendingApprovals = operationalBatches.flatMap(batch => related(registrations, batch).filter(isPendingApproval).map(row => ({ batch, row })));
  const attendanceByDay = operationalBatches.flatMap(batch => {
    const ids = identifiers(batch); const trainees = related(registrations, batch).filter(row => !['cancelled', 'rejected', 'withdrawn'].includes(text(row.status).toLowerCase()));
    return scheduledDays(batch).filter(day => day <= today && day.startsWith(monthKey)).flatMap(day => {
      const saved = related(attendance, batch).filter(row => date(row.trainingDate ?? row.attendanceDate ?? row.date) === day);
      const presentIds = new Set(saved.map(personRef).filter(Boolean));
      const missing = trainees.filter(person => { const id = personRef(person); return !id || !presentIds.has(id); });
      return missing.length ? [{ batch, day, missing: missing.length }] : [];
    });
  }).sort((a, b) => a.day.localeCompare(b.day));
  const pendingAssessmentTasks = operationalBatches.flatMap(batch => {
    const trainees = related(registrations, batch).filter(row => isApproved(row) || !row.status);
    const doneRecords = related(assessments, batch).filter(isDone);
    const pending = Math.max(0, trainees.length - doneRecords.length);
    return pending ? [{ batch, pending, total: trainees.length }] : [];
  });
  const pendingFeedbackTasks = operationalBatches.flatMap(batch => {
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
  const selectedDayConflicts = selectedDayBatches.filter(batch => selectedDayBatches.some(other => other.id !== batch.id && sessionTimesOverlap(batch, other)));
  const selectedDayHolidays = holidayByDate.get(selectedCalendarDay) ?? [];
  const batchCompletionLabel = (batch: Batch) => text(batch.status) || 'Scheduled';
  const assignedBatchRows = myBatches.map(batch => ({ batch, nextSession: scheduledDays(batch).find(day => day >= today && day.startsWith(monthKey)) ?? '', conflicts: conflictingBatches(batch) })).sort((a, b) => (a.nextSession || '9999-99-99').localeCompare(b.nextSession || '9999-99-99'));
  return <div className="app"><Sidebar /><main className="main"><Topbar title="Trainer Dashboard" description={`Your assigned training schedule and delivery tasks · ${userId}`} />
    <Box sx={{ width: '100%', maxWidth: 1480, mx: 'auto', pb: 3, minWidth: 0 }}>
      <Typography variant="h6" sx={{ mb: 1, fontWeight: 800 }}>Training Overview &amp; Daily Operations</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr))' }, gap: 1 }}>
        <Card title="Projects" value={assignedProjectCount} detail="With trainer-assigned batches" />
        <Card title="Batches" value={myBatches.length} detail={`${activeBatches.length} active`} />
        <Card title="Upcoming sessions" value={upcoming.length} detail={monthYear} />
        <Card title="Completed Batches" value={completedBatchCount} detail="Of your assigned batches" />
      </Box>
      {!myBatches.length && <Alert severity="info" sx={{ mt: 1.5 }}>No batches are assigned to {userId}. Your schedule will appear here after an administrator assigns you as trainer.</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '.85fr 1.15fr' }, gap: 1.5, mt: 1.5 }}>
        <Paper elevation={0} sx={{ p: { xs: 1.25, sm: 2 }, minWidth: 0, border: '1px solid #e3ebf3', borderRadius: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={.75} sx={{ mb: 1.25 }}><Stack direction="row" spacing={1} alignItems="center"><CalendarMonthIcon color="primary" /><Typography variant="h6" sx={{ fontWeight: 750, fontSize: { xs: 16, sm: 20 } }}>My Training Calendar</Typography></Stack><Stack direction="row" spacing={.5} alignItems="center" justifyContent={{ xs: 'center', sm: 'flex-end' }}><Button size="small" aria-label="Previous month" onClick={() => { const month = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1); setVisibleMonth(month); setSelectedCalendarDay(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-01`); }}>‹</Button><Typography variant="body2" sx={{ minWidth: 135, textAlign: 'center', fontWeight: 700 }}>{monthYear}</Typography><Button size="small" aria-label="Next month" onClick={() => { const month = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1); setVisibleMonth(month); setSelectedCalendarDay(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-01`); }}>›</Button></Stack></Stack>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: .5 }}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <Typography key={day} variant="caption" align="center" sx={{ color: '#6c8297', fontWeight: 700, py: .5 }}>{day}</Typography>)}{calendarCells.map((cell, index) => { if (!cell) return <Box key={`empty-${index}`} />; const key = dayKey(cell); const scheduled = assignedDates.get(key) ?? []; const dayHolidays = holidayByDate.get(key) ?? []; const isSelected = key === selectedCalendarDay; const attendancePending = attendanceByDay.some(item => item.day === key); const holidayLabel = dayHolidays.map(item => `Holiday: ${item.name}`).join(', '); const dayLabel = `${fmtDate(key)}${scheduled.length ? `, ${scheduled.length} assigned session(s)` : ', available'}${holidayLabel ? `, ${holidayLabel}` : ''}`; return <Button key={key} onClick={() => setSelectedCalendarDay(key)} aria-label={dayLabel} title={holidayLabel || undefined} sx={{ minWidth: 0, minHeight: 42, p: .5, display: 'flex', flexDirection: 'column', gap: .15, border: isSelected ? '2px solid #176fba' : '1px solid transparent', borderRadius: 2, bgcolor: isSelected ? '#176fba' : dayHolidays.length ? '#f3e8ff' : 'transparent', color: isSelected ? '#fff' : '#193b58', '&:hover': { bgcolor: isSelected ? '#176fba' : dayHolidays.length ? '#ead7ff' : '#f2f7fd' } }}><Typography variant="body2" sx={{ fontWeight: key === today ? 800 : 600 }}>{cell.getDate()}</Typography><Box sx={{ display: 'flex', gap: .3, alignItems: 'center' }}>{scheduled.length > 0 && <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: attendancePending ? '#f97316' : '#16a34a' }} />}{dayHolidays.map((item, holidayIndex) => <Box key={`${item.scope}-${holidayIndex}`} sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#8b5cf6' }} />)}</Box></Button>; })}</Box>
          <Stack direction="row" spacing={{ xs: 1.25, sm: 2 }} useFlexGap flexWrap="wrap" sx={{ mt: 1.5 }}><Stack direction="row" spacing={.7} alignItems="center"><Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#16a34a' }} /><Typography variant="caption">Training session</Typography></Stack><Stack direction="row" spacing={.7} alignItems="center"><Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#f97316' }} /><Typography variant="caption">Attendance pending</Typography></Stack><Stack direction="row" spacing={.7} alignItems="center"><Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#8b5cf6' }} /><Typography variant="caption">Holiday</Typography></Stack></Stack>
        </Paper>
        <Paper elevation={0} sx={{ p: { xs: 1.25, sm: 2 }, minWidth: 0, border: '1px solid #e3ebf3', borderRadius: 2 }}><Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={.75} sx={{ mb: 1.25 }}><Stack direction="row" spacing={1} alignItems="center"><CalendarMonthIcon color="primary" /><Typography variant="h6" sx={{ fontWeight: 750, fontSize: { xs: 16, sm: 20 } }}>{selectedCalendarDay === today ? "Today's Sessions" : 'Sessions'} — {fmtDate(selectedCalendarDay)}</Typography></Stack></Stack>{selectedDayHolidays.length > 0 && <Alert severity="info" sx={{ mb: 1 }}>Holiday: {selectedDayHolidays.map(item => `${item.name}`).join(', ')}</Alert>}{selectedDayConflicts.length > 0 && <Alert severity="error" sx={{ mb: 1 }}>Schedule conflict: this trainer has overlapping batch times on this date ({selectedDayConflicts.map(batch => batch.batchCode || batch.id).join(', ')}).</Alert>}{selectedDayBatches.length ? <Stack spacing={.8}>{selectedDayBatches.map(batch => { const hasScheduleConflict = selectedDayConflicts.some(item => item.id === batch.id); return <Paper key={batch.id} variant="outlined" sx={{ p: 1.1, minWidth: 0, borderColor: hasScheduleConflict ? '#d32f2f' : '#e3ebf3', borderRadius: 2 }}><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} alignItems={{ xs: 'flex-start', sm: 'center' }}><Chip size="small" label={`${batch.trainingStartTime || 'Time not set'}${batch.trainingEndTime ? ` – ${batch.trainingEndTime}` : ''}`} sx={{ maxWidth: '100%', bgcolor: '#eaf2ff', color: '#174a78', fontWeight: 700 }} /><Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}><Typography variant="body2" sx={{ fontWeight: 750 }}>{batch.batchCode || batch.name || 'Training session'}{batch.schoolName ? ` · ${text(batch.schoolName)}` : ''}</Typography><Typography variant="caption" color="text.secondary">{text(batch.projectName) || 'Assigned project'}{text(batch.phaseName ?? batch.phase) ? `  |  ${text(batch.phaseName ?? batch.phase)}` : ''}</Typography></Box>{hasScheduleConflict ? <Chip size="small" color="error" label="Schedule conflict" /> : <Chip size="small" color="success" label={text(batch.status) || 'Scheduled'} />}</Stack></Paper>; })}</Stack> : <Box sx={{ py: 5, textAlign: 'center' }}><Typography variant="body1" sx={{ fontWeight: 700 }}>No sessions scheduled</Typography><Typography variant="body2" color="text.secondary">No assigned training sessions on {fmtDate(selectedCalendarDay)}.</Typography></Box>}</Paper>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.45fr 1fr' }, gap: 1.5, mt: 1.5 }}>
        <Paper elevation={0} sx={{ p: { xs: 1.25, sm: 2 }, minWidth: 0, border: '1px solid #e3ebf3', borderRadius: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={.75} sx={{ mb: 1 }}><Stack direction="row" spacing={1} alignItems="center"><CalendarMonthIcon color="primary" /><Typography variant="h6" sx={{ fontWeight: 750, fontSize: { xs: 16, sm: 20 } }}>My Assigned Batches ({myBatches.length})</Typography></Stack><Button size="small" href={`${import.meta.env.BASE_URL}batches`} sx={{ textTransform: 'none', alignSelf: { xs: 'flex-start', sm: 'auto' } }}>View All&nbsp; →</Button></Stack>
          <TableContainer sx={{ display: { xs: 'none', sm: 'block' }, overflowX: 'auto' }}><Table size="small" sx={{ minWidth: 560 }}><TableHead><TableRow sx={{ bgcolor: '#f3f7fc' }}><TableCell sx={{ fontWeight: 750 }}>Batch ID</TableCell><TableCell sx={{ fontWeight: 750 }}>Project / Phase</TableCell><TableCell sx={{ fontWeight: 750 }}>Next Session</TableCell><TableCell sx={{ fontWeight: 750 }}>Status</TableCell></TableRow></TableHead><TableBody>{assignedBatchRows.slice(0, 4).map(({ batch, nextSession }) => <TableRow key={batch.id}><TableCell><Chip size="small" label={batch.batchCode || batch.id} sx={{ bgcolor: '#eaf2ff', color: '#174a78', fontWeight: 700 }} /></TableCell><TableCell><Typography variant="body2" sx={{ fontWeight: 650 }}>{text(batch.projectName) || 'Assigned project'}</Typography><Typography variant="caption" color="text.secondary">{text(batch.phaseName ?? batch.phase) || (text(batch.phaseId) ? `Phase ${text(batch.phaseId)}` : 'Unspecified phase')}</Typography></TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{nextSession ? fmtDate(nextSession) : '—'}</TableCell><TableCell><Chip size="small" color={text(batch.status).toLowerCase() === 'completed' ? 'success' : 'primary'} label={text(batch.status) || 'Scheduled'} /></TableCell></TableRow>)}{!assignedBatchRows.length && <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">No batches are assigned to you.</Typography></TableCell></TableRow>}</TableBody></Table></TableContainer>
          <Stack spacing={.75} sx={{ display: { xs: 'flex', sm: 'none' } }}>{assignedBatchRows.slice(0, 4).map(({ batch, nextSession }) => <Paper key={batch.id} variant="outlined" sx={{ p: 1, minWidth: 0, borderColor: '#e3ebf3', borderRadius: 1.5 }}><Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={.75}><Box sx={{ minWidth: 0, flex: 1 }}><Chip size="small" label={batch.batchCode || batch.id} sx={{ mb: .5, maxWidth: '100%', bgcolor: '#eaf2ff', color: '#174a78', fontWeight: 700 }} /><Typography variant="body2" sx={{ fontWeight: 650, overflowWrap: 'anywhere' }}>{text(batch.projectName) || 'Assigned project'}</Typography><Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{text(batch.phaseName ?? batch.phase) || (text(batch.phaseId) ? `Phase ${text(batch.phaseId)}` : 'Unspecified phase')} · {nextSession ? fmtDate(nextSession) : 'No upcoming session'}</Typography></Box><Chip size="small" color={text(batch.status).toLowerCase() === 'completed' ? 'success' : 'primary'} label={text(batch.status) || 'Scheduled'} sx={{ flexShrink: 0, maxWidth: 110 }} /></Stack></Paper>)}{!assignedBatchRows.length && <Typography variant="body2" color="text.secondary">No batches are assigned to you.</Typography>}</Stack>
        </Paper>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 750, mb: 1 }}>Pending Actions</Typography>
          <Stack divider={<Box sx={{ borderBottom: '1px solid #edf1f5' }} />}>
            {[
              { label: 'Attendance to be marked', count: attendanceByDay.reduce((sum, item) => sum + item.missing, 0), href: `${import.meta.env.BASE_URL}attendance`, Icon: EventAvailableOutlinedIcon, color: '#536b86', tint: '#f1f5fa' },
              { label: 'Registration approvals', count: pendingApprovals.length, href: `${import.meta.env.BASE_URL}registration-requests`, Icon: HowToRegOutlinedIcon, color: '#536b86', tint: '#f1f5fa' },
              { label: 'Assessment / Feedback pending', count: pendingAssessmentTasks.reduce((sum, task) => sum + task.pending, 0) + pendingFeedbackTasks.reduce((sum, task) => sum + task.pending, 0), href: `${import.meta.env.BASE_URL}assessments`, Icon: AssignmentOutlinedIcon, color: '#e64b4b', tint: '#fff0f0' },
            ].map(({ label, count, href, Icon, color, tint }) => <Box component="a" href={href} key={label} sx={{ minHeight: 48, minWidth: 0, display: 'flex', alignItems: 'center', gap: { xs: .75, sm: 1.25 }, px: .5, color: 'inherit', textDecoration: 'none', '&:hover': { bgcolor: '#f8fafd' } }}><Box sx={{ width: 32, height: 32, borderRadius: 1.5, bgcolor: tint, display: 'grid', placeItems: 'center', color, flexShrink: 0 }}><Icon fontSize="small" /></Box><Typography variant="body2" sx={{ flex: 1, minWidth: 0, fontWeight: 650, overflowWrap: 'anywhere' }}>{label}</Typography><Chip size="small" label={count} sx={{ minWidth: 32, bgcolor: count ? '#ffeded' : '#e7f7ee', color: count ? '#e64b4b' : '#13834b', fontWeight: 750 }} /><Typography aria-hidden="true" sx={{ color: '#27415f', fontSize: 22, lineHeight: 1 }}>›</Typography></Box>)}
          </Stack>
        </Paper>
      </Box>
    </Box><Footer /></main></div>;
}
