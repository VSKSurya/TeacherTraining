import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, IconButton, Menu, MenuItem, Paper, Popover, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { getSession } from '../auth';
import { formatDate, formatDateTime } from '../dateFormat';
import { batchMatchesRecord } from '../batchCodes';
import { readExcelFirstSheet } from '../excelUpload';
import { ReportFilterPanel, type FilterSpec, type ReportFilters } from '../reports/ReportComponents';
import { downloadExcelWorkbook } from '../reports/exportExcel';

type Row = Record<string, unknown>;
type Project = Row & { id: string; name: string; code?: string; assignedUsers?: string[] };
type Batch = Row & { id: string; uniqueId?: string; projectId?: string; batchCode?: string; name?: string; trainerCode?: string; trainingDates?: string[]; trainingStartDate?: string; trainingDuration?: number };
type Trainee = Row & { id?: string; traineeId?: string; participantId?: string; userId?: string; name?: string; traineeName?: string; participantName?: string; batchId?: string; batchCode?: string; status?: string };
type Mark = { id: string; projectId: string; batchId: string; batchCode: string; trainingDate: string; traineeId: string; traineeName: string; status: 'Present' | 'Absent'; markedBy: string; markedAt: string; updatedBy?: string; updatedAt?: string };
type Audit = { id: string; entity: 'attendance'; action: 'mark' | 'amend' | 'exclude' | 'reinstate'; projectId: string; batchId: string; trainingDate: string; traineeId: string; originalValue?: string; revisedValue?: string; previousStatus?: string; newStatus: string; reason?: string; changedBy: string; changedAt: string };
const PROJECTS_KEY = 'teacher-training-projects';
const BATCHES_KEY = 'teacher-training-batch-plan-uses';
const REGISTRATIONS_KEY = 'teacher-training-registrations';
const ATTENDANCE_KEY = 'teacher-training-attendance-records';
const EXCLUSIONS_KEY = 'teacher-training-attendance-exclusions';
const AUDIT_KEY = 'teacher-training-audit';
const BUSINESS_TIME_ZONE = import.meta.env.VITE_BUSINESS_TIME_ZONE?.trim() || 'Asia/Kolkata';
const readRows = <T extends Row,>(key: string): T[] => { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') as T[] : []; } catch { return []; } };
const text = (value: unknown) => typeof value === 'string' ? value : '';
const venueDetails = (batch: Batch) => [text(batch.schoolUdiseVenue ?? batch.venueUdise ?? batch.udise), text(batch.schoolName ?? batch.location ?? batch.name), text(batch.state), text(batch.district), text(batch.block)].filter(Boolean).join(', ') || '—';
const idFor = (row: Trainee) => text(row.traineeId || row.participantId || row.userId || row.id);
const nameFor = (row: Trainee) => text(row.traineeName || row.participantName || row.name || row.userId || row.traineeId || row.id) || 'Trainee';
const datesFor = (batch: Batch) => {
  if (Array.isArray(batch.trainingDates) && batch.trainingDates.length) return [...new Set(batch.trainingDates.map(date => text(date).slice(0, 10)).filter(Boolean))].sort();
  const start = text(batch.trainingStartDate).slice(0, 10);
  if (!start) return [];
  const dates: string[] = [];
  const cursor = new Date(`${start}T12:00:00`);
  const duration = Math.max(1, Math.min(365, Number(batch.trainingDuration) || 1));
  while (dates.length < duration) { if (cursor.getDay() !== 0 && cursor.getDay() !== 6) dates.push(cursor.toISOString().slice(0, 10)); cursor.setDate(cursor.getDate() + 1); }
  return dates;
};
const fmtDate = (value: string) => formatDate(value);
function businessDateNow() {
  const getDateInZone = (timeZone: string) => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  };
  try { return getDateInZone(BUSINESS_TIME_ZONE); } catch { return getDateInZone('Asia/Kolkata'); }
}

export default function Attendance() {
  const session = getSession();
  const projects = useMemo(() => readRows<Project>(PROJECTS_KEY), []);
  const batches = useMemo(() => readRows<Batch>(BATCHES_KEY), []);
  const registrations = useMemo(() => readRows<Trainee>(REGISTRATIONS_KEY), []);
  const [records, setRecords] = useState<Mark[]>(() => readRows<Mark>(ATTENDANCE_KEY));
  const [exclusions, setExclusions] = useState<Row[]>(() => readRows<Row>(EXCLUSIONS_KEY));
  const [audit, setAudit] = useState<Audit[]>(() => readRows<Audit>(AUDIT_KEY));
  const [selectedBatch, setSelectedBatch] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const [actionAnchor, setActionAnchor] = useState<HTMLElement | null>(null);
  const [actionBatchId, setActionBatchId] = useState('');
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [filters, setFilters] = useState<ReportFilters>({ query: '', project: '', phase: '', state: '', district: '', school: '', plan: '', trainer: '', from: '', to: '', status: '' });
  const [draft, setDraft] = useState<Record<string, 'Present' | 'Absent'>>({});
  const [reason, setReason] = useState('');
  const [excludeTrainee, setExcludeTrainee] = useState('');
  const [exclusionReason, setExclusionReason] = useState('');
  const [notice, setNotice] = useState('');
  const [businessToday, setBusinessToday] = useState(businessDateNow);
  useEffect(() => {
    const timer = window.setInterval(() => setBusinessToday(businessDateNow()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const role = session?.role ?? 'trainee';
  const schoolnetAdmin = role === 'schoolnet-super-admin' || role === 'schoolnet-project-admin';
  const canApproveExclusion = ['schoolnet-super-admin', 'schoolnet-project-admin', 'state-admin', 'school-admin'].includes(role);
  const globalAdmin = role === 'schoolnet-super-admin';
  const authorizedProjects = projects.filter(project => globalAdmin || (project.assignedUsers ?? []).includes(session?.userId ?? ''));
  const projectOptions = role === 'trainer' ? projects.filter(project => batches.some(batch => batch.projectId === project.id && text(batch.trainerCode).toLowerCase() === session?.userId.toLowerCase())) : authorizedProjects;
  const projectBatches = batches.filter(batch => projectOptions.some(project => project.id === batch.projectId) && (role !== 'trainer' || text(batch.trainerCode).toLowerCase() === session?.userId.toLowerCase()));
  const filterBatches = projectBatches.filter(batch => !filters.project || batch.projectId === filters.project);
  const batchIdOptions = filterBatches.map(batch => {
    const batchId = text(batch.batchCode || batch.name || batch.uniqueId || batch.id);
    return { label: batchId, value: batch.id };
  }).filter(option => option.value).sort((a, b) => a.label.localeCompare(b.label));
  const filterOptions = (key: string, label: (batch: Batch) => string) => [...new Set(filterBatches.map(label).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(value => ({ label: value, value: key === 'plan' ? value : value }));
  const filterFields: FilterSpec[] = [
    { key: 'project', label: 'Project', type: 'select', placeholder: 'All projects', options: projectOptions.map(item => ({ label: item.name, value: item.id })) },
    { key: 'query', label: 'Batch ID', type: 'searchable-select', placeholder: 'Search batch ID', options: batchIdOptions, disabled: !filterBatches.length },
    { key: 'phase', label: 'Phase', type: 'select', placeholder: 'All phases', options: filterOptions('phase', item => text(item.phaseName ?? item.phase) || text(item.phaseId)) },
    { key: 'state', label: 'State', type: 'select', placeholder: 'All states', options: filterOptions('state', item => text(item.state)) },
    { key: 'district', label: 'District', type: 'select', placeholder: filters.state ? 'All districts' : 'Select a state first', disabled: !filters.state, options: filterOptions('district', item => filters.state && text(item.state) === filters.state ? text(item.district) : '') },
    { key: 'school', label: 'School / UDISE', type: 'select', placeholder: filters.district ? 'All schools' : 'Select a district first', disabled: !filters.district, options: filterBatches.filter(item => text(item.state) === filters.state && text(item.district) === filters.district).map(item => { const value = text(item.schoolUdiseVenue ?? item.venueUdise ?? item.udise); return { label: `${text(item.schoolName ?? item.location ?? item.name)} · ${value}`, value }; }).filter(item => item.value) },
    { key: 'plan', label: 'Training Plan', type: 'select', placeholder: 'All training plans', options: filterOptions('plan', item => text(item.trainingPlanName ?? item.planName ?? item.trainingPlanCode)) },
    { key: 'trainer', label: 'Trainer Name', type: 'select', placeholder: 'All trainers', options: filterOptions('trainer', item => text(item.trainerName ?? item.trainerCode)) },
    { key: 'from', label: 'From Start Date', type: 'date' }, { key: 'to', label: 'To Start Date', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', placeholder: 'All statuses', options: filterOptions('status', item => text(item.status) || 'Scheduled') },
  ];
  const filteredBatches = filterBatches.filter(item => {
    const query = filters.query.trim().toLowerCase();
    const batchId = `${text(item.batchCode)} ${text(item.uniqueId)} ${text(item.name)} ${item.id}`.toLowerCase();
    const start = text(item.trainingStartDate).slice(0, 10);
    return (!query || batchId.includes(query)) && (!filters.phase || text(item.phaseName ?? item.phase ?? item.phaseId) === filters.phase) && (!filters.state || text(item.state) === filters.state) && (!filters.district || text(item.district) === filters.district) && (!filters.school || text(item.schoolUdiseVenue ?? item.venueUdise ?? item.udise) === filters.school) && (!filters.plan || text(item.trainingPlanName ?? item.planName ?? item.trainingPlanCode) === filters.plan) && (!filters.trainer || text(item.trainerName ?? item.trainerCode) === filters.trainer) && (!filters.from || start >= filters.from) && (!filters.to || start <= filters.to) && (!filters.status || (text(item.status) || 'Scheduled') === filters.status);
  });
  const changeFilter = (key: string, value: string) => {
    if (key === 'project') {
      setSelectedBatch('');
      setSelectedDate('');
      setDraft({});
    }
    setFilters(current => ({ ...current, [key]: value, ...(key === 'project' ? { query: '' } : {}), ...(key === 'state' ? { district: '', school: '' } : {}), ...(key === 'district' ? { school: '' } : {}) }));
  };
  const clearFilters = () => setFilters({ query: '', project: '', phase: '', state: '', district: '', school: '', plan: '', trainer: '', from: '', to: '', status: '' });
  const downloadBatchAttendance = async (target: Batch) => {
    const trainingDays = datesFor(target);
    const roster = registrations.filter(row => batchMatchesRecord(target, row) && (row.approved === true || ['approved', 'confirmed', 'enrolled'].includes(text(row.status ?? row.registrationStatus ?? row.approvalStatus).toLowerCase())));
    const uniqueTrainees = new Map<string, Trainee>();
    roster.forEach(row => { const id = idFor(row); if (id && !uniqueTrainees.has(id)) uniqueTrainees.set(id, row); });
    const traineeRows = [...uniqueTrainees.entries()].map(([traineeId, trainee]) => {
      const attendanceByDay = trainingDays.map(date => records.find(mark => mark.batchId === target.id && mark.trainingDate === date && mark.traineeId === traineeId)?.status ?? '');
      return [target.batchCode ?? target.name ?? target.id, text(target.trainingStartDate).slice(0, 10), traineeId, nameFor(trainee), ...attendanceByDay];
    });
    const headers = ['Batch_ID', 'Training_Start_Date', 'Trainee_ID', 'Trainee_Name', ...trainingDays.map((date, index) => `Day ${index + 1} (${date})`)];
    const safeBatchId = (target.batchCode ?? target.name ?? target.id).replace(/[^a-z0-9_-]+/gi, '-');
    await downloadExcelWorkbook(`attendance-${safeBatchId}.xlsx`, 'Attendance', headers, traineeRows);
  };
  const batch = projectBatches.find(item => item.id === selectedBatch) ?? null;
  const actionBatch = projectBatches.find(item => item.id === actionBatchId) ?? null;
  const trainingDates = batch ? datesFor(batch) : [];
  const trainees = useMemo(() => {
    if (!batch) return [];
    const rows = registrations.filter(row => batchMatchesRecord(batch, row) && (row.approved === true || ['approved', 'confirmed', 'enrolled'].includes(text(row.status ?? row.registrationStatus ?? row.approvalStatus).toLowerCase())));
    const seen = new Set<string>();
    return rows.filter(row => { const id = idFor(row); if (!id || seen.has(id)) return false; seen.add(id); return true; }).map(row => ({ id: idFor(row), name: nameFor(row) }));
  }, [batch, registrations]);
  const existingByTrainee = new Map(records.filter(row => row.batchId === batch?.id && row.trainingDate === selectedDate).map(row => [row.traineeId, row]));
  const savedForDate = records.filter(row => row.batchId === batch?.id && row.trainingDate === selectedDate);
  const exclusionsForDate = exclusions.filter(row => text(row.batchId) === batch?.id && text(row.trainingDate) === selectedDate && row.approved === true);
  const canMarkBatch = (target: Batch) => Boolean(session && (role === 'schoolnet-super-admin' || (['schoolnet-project-admin', 'state-admin', 'school-admin'].includes(role) && (projects.find(project => project.id === target.projectId)?.assignedUsers ?? []).includes(session.userId)) || (role === 'trainer' && text(target.trainerCode).toLowerCase() === session.userId.toLowerCase())));
  const canEnter = Boolean(batch && canMarkBatch(batch));
  const excludedIds = new Set(exclusionsForDate.map(row => text(row.traineeId)));
  const isAmendment = (traineeId: string) => Boolean(!excludedIds.has(traineeId) && existingByTrainee.has(traineeId) && draft[traineeId] && draft[traineeId] !== existingByTrainee.get(traineeId)?.status);
  const amendmentsPending = trainees.some(trainee => isAmendment(trainee.id));
  const completedCount = trainees.filter(trainee => existingByTrainee.has(trainee.id)).length;
  const excludedCount = trainees.filter(trainee => excludedIds.has(trainee.id)).length;
  const missingCount = Math.max(0, trainees.length - completedCount - excludedCount);
  const presentCount = savedForDate.filter(row => row.status.toLowerCase() === 'present' && !excludedIds.has(row.traineeId)).length;
  const absentCount = savedForDate.filter(row => row.status.toLowerCase() === 'absent' && !excludedIds.has(row.traineeId)).length;

  async function uploadAttendanceWorkbook(file: File, target: Batch) {
    setNotice('');
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('Choose an .xlsx attendance workbook downloaded from this batch.');
      if (!canMarkBatch(target)) throw new Error('You are not authorized to upload attendance for this batch.');
      const { headers, rows } = await readExcelFirstSheet(file);
      const column = (name: string) => headers.findIndex(header => header.trim().toLowerCase() === name.toLowerCase());
      const batchColumn = column('Batch_ID');
      const startColumn = column('Training_Start_Date');
      const traineeColumn = column('Trainee_ID');
      if (batchColumn < 0 || startColumn < 0 || traineeColumn < 0) throw new Error('Workbook columns do not match the downloaded attendance format. Download a fresh workbook and try again.');
      const expectedBatchCode = text(target.batchCode || target.name || target.id).trim();
      const expectedStartDate = text(target.trainingStartDate).slice(0, 10);
      const dates = datesFor(target);
      const dateColumns = headers.map((header, index) => {
        const match = header.match(/^Day\s+\d+\s+\((\d{4}-\d{2}-\d{2})\)$/i);
        return match ? { date: match[1], index } : null;
      }).filter((item): item is { date: string; index: number } => Boolean(item));
      if (!dates.every(date => dateColumns.some(column => column.date === date))) throw new Error('Workbook training-date columns do not match this batch. Download a fresh workbook and try again.');
      const roster = registrations.filter(row => batchMatchesRecord(target, row) && (row.approved === true || ['approved', 'confirmed', 'enrolled'].includes(text(row.status ?? row.registrationStatus ?? row.approvalStatus).toLowerCase())));
      const rosterById = new Map<string, Trainee>();
      roster.forEach(row => { const id = idFor(row); if (id && !rosterById.has(id)) rosterById.set(id, row); });
      if (!rows.length) throw new Error('The workbook has no trainee rows.');
      const importedIds = new Set<string>();
      const importedMarks: Array<{ traineeId: string; traineeName: string; date: string; status: 'Present' | 'Absent' }> = [];
      const errors: string[] = [];
      const today = businessDateNow();
      const approvedExclusions = new Set(exclusions.filter(item => text(item.batchId) === target.id && item.approved === true).map(item => `${text(item.traineeId)}|${text(item.trainingDate).slice(0, 10)}`));
      for (const row of rows) {
        const line = row.rowNumber;
        const values = row.values;
        const batchCode = text(values[batchColumn]).trim();
        const startDate = text(values[startColumn]).trim().slice(0, 10);
        const traineeId = text(values[traineeColumn]).trim();
        const trainee = rosterById.get(traineeId);
        if (batchCode.toLowerCase() !== expectedBatchCode.toLowerCase() || startDate !== expectedStartDate) errors.push(`Row ${line}: batch ID or training start date does not match this batch.`);
        if (!trainee) { errors.push(`Row ${line}: trainee ID “${traineeId || '(blank)'}” is not in this batch's active roster.`); continue; }
        if (importedIds.has(traineeId)) errors.push(`Row ${line}: trainee ID “${traineeId}” appears more than once.`);
        importedIds.add(traineeId);
        for (const date of dates) {
          const dateColumn = dateColumns.find(item => item.date === date);
          if (!dateColumn) continue;
          const raw = text(values[dateColumn.index]).trim().toUpperCase();
          if (date > today) {
            if (raw) errors.push(`Row ${line}: future training date ${date} cannot be uploaded.`);
            continue;
          }
          if (approvedExclusions.has(`${traineeId}|${date}`)) {
            if (raw) errors.push(`Row ${line}: trainee ${traineeId} is excluded on ${date}; leave that cell blank.`);
            continue;
          }
          const status = raw === 'P' || raw === 'PRESENT' ? 'Present' : raw === 'A' || raw === 'ABSENT' ? 'Absent' : null;
          if (!status) { errors.push(`Row ${line}: enter P or A for ${date}.`); continue; }
          importedMarks.push({ traineeId, traineeName: nameFor(trainee), date, status });
        }
      }
      for (const traineeId of rosterById.keys()) if (!importedIds.has(traineeId)) errors.push(`Trainee ID “${traineeId}” is missing from the workbook.`);
      if (errors.length) throw new Error(errors.slice(0, 8).join(' ') + (errors.length > 8 ? ` And ${errors.length - 8} more issue(s).` : ''));
      if (!importedMarks.length) throw new Error('No past training dates have attendance values to import.');

      const pendingAmendments = importedMarks.filter(mark => {
        const existing = records.find(record => record.batchId === target.id && record.trainingDate === mark.date && record.traineeId === mark.traineeId);
        return existing && existing.status !== mark.status;
      });
      if (pendingAmendments.length && !schoolnetAdmin) throw new Error('The workbook changes saved attendance. Only a Schoolnet Admin can amend saved marks.');
      let amendmentReason = '';
      if (pendingAmendments.length) {
        amendmentReason = window.prompt(`The workbook changes ${pendingAmendments.length} saved attendance mark(s). Enter a reason for the audit history:`)?.trim() ?? '';
        if (!amendmentReason) throw new Error('Upload cancelled. An amendment reason is required to change saved attendance.');
      }

      const now = new Date().toISOString();
      const nextRecords = [...records];
      const nextAudit = [...audit];
      let added = 0;
      let amended = 0;
      let unchanged = 0;
      for (const mark of importedMarks) {
        const index = nextRecords.findIndex(record => record.batchId === target.id && record.trainingDate === mark.date && record.traineeId === mark.traineeId);
        const previous = index >= 0 ? nextRecords[index] : undefined;
        if (previous?.status === mark.status) { unchanged++; continue; }
        if (previous) {
          nextRecords[index] = { ...previous, status: mark.status, updatedBy: session?.userId, updatedAt: now };
          amended++;
        } else {
          nextRecords.push({ id: crypto.randomUUID(), projectId: target.projectId ?? '', batchId: target.id, batchCode: expectedBatchCode, trainingDate: mark.date, traineeId: mark.traineeId, traineeName: mark.traineeName, status: mark.status, markedBy: session?.userId ?? '', markedAt: now });
          added++;
        }
        nextAudit.push({ id: crypto.randomUUID(), entity: 'attendance', action: previous ? 'amend' : 'mark', projectId: target.projectId ?? '', batchId: target.id, trainingDate: mark.date, traineeId: mark.traineeId, originalValue: previous?.status, revisedValue: mark.status, previousStatus: previous?.status, newStatus: mark.status, reason: previous ? amendmentReason : undefined, changedBy: session?.userId ?? '', changedAt: now });
      }
      localStorage.setItem(ATTENDANCE_KEY, JSON.stringify(nextRecords));
      localStorage.setItem(AUDIT_KEY, JSON.stringify(nextAudit));
      setRecords(nextRecords);
      setAudit(nextAudit);
      setNotice(`Attendance saved from upload: ${added} added, ${amended} amended, ${unchanged} unchanged.`);
    } catch (error) {
      setNotice(`Upload failed: ${error instanceof Error ? error.message : 'Unable to read this workbook.'}`);
    }
  }

  function approveExclusion() {
    if (!session || !batch || !selectedDate || !canApproveExclusion || !exclusionReason.trim()) return;
    const trainee = trainees.find(item => item.id === excludeTrainee);
    if (!trainee || exclusionsForDate.some(item => text(item.traineeId) === trainee.id)) return;
    const now = new Date().toISOString();
    const exclusion = { id: crypto.randomUUID(), projectId: batch.projectId, batchId: batch.id, batchCode: batch.batchCode, trainingDate: selectedDate, traineeId: trainee.id, traineeName: trainee.name, approved: true, excluded: true, status: 'Approved', reason: exclusionReason.trim(), approvedBy: session.userId, approvedAt: now };
    const updated = [...exclusions, exclusion]; localStorage.setItem(EXCLUSIONS_KEY, JSON.stringify(updated)); setExclusions(updated);
    const nextAudit = [...audit, { id: crypto.randomUUID(), entity: 'attendance' as const, action: 'exclude' as const, projectId: batch.projectId ?? '', batchId: batch.id, trainingDate: selectedDate, traineeId: trainee.id, newStatus: 'Approved exclusion', reason: exclusionReason.trim(), changedBy: session.userId, changedAt: now }]; localStorage.setItem(AUDIT_KEY, JSON.stringify(nextAudit)); setAudit(nextAudit);
    setExcludeTrainee(''); setExclusionReason(''); setNotice(`${trainee.name} was approved as excluded from this training-day attendance denominator.`);
  }
  function reinstateAttendance(traineeId: string) {
    if (!session || !batch || !selectedDate || !canApproveExclusion) return;
    const current = exclusionsForDate.find(item => text(item.traineeId) === traineeId);
    if (!current) return;
    const why = window.prompt(`Reason for reinstating attendance for ${text(current.traineeName) || traineeId}:`);
    if (!why?.trim()) return;
    const now = new Date().toISOString();
    const updated = exclusions.map(item => item.id === current.id ? { ...item, approved: false, revokedBy: session.userId, revokedAt: now, revocationReason: why.trim() } : item); localStorage.setItem(EXCLUSIONS_KEY, JSON.stringify(updated)); setExclusions(updated);
    const nextAudit = [...audit, { id: crypto.randomUUID(), entity: 'attendance' as const, action: 'reinstate' as const, projectId: batch.projectId ?? '', batchId: batch.id, trainingDate: selectedDate, traineeId, newStatus: 'Exclusion revoked', reason: why.trim(), changedBy: session.userId, changedAt: now }]; localStorage.setItem(AUDIT_KEY, JSON.stringify(nextAudit)); setAudit(nextAudit);
    setNotice('Approved attendance exclusion revoked. This trainee-day is expected again.');
  }

  function changeBatch(value: string) {
    setSelectedBatch(value);
    setSelectedDate('');
    setDraft({});
    setReason('');
    setNotice('');
    const selected = projectBatches.find(item => item.id === value);
    if (selected) changeFilter('query', selected.id);
  }
  function changeDate(value: string) {
    if (value > businessDateNow()) { setNotice(`Future attendance is not allowed. Today's business date is ${fmtDate(businessDateNow())} (${BUSINESS_TIME_ZONE}).`); return; }
    setSelectedDate(value); setReason(''); setNotice('');
    const current = records.filter(row => row.batchId === selectedBatch && row.trainingDate === value);
    setDraft(Object.fromEntries(current.map(row => [row.traineeId, row.status])));
  }
  function saveAttendance() {
    if (!session || !batch || !selectedDate || !canEnter) return;
    const currentBusinessDate = businessDateNow();
    if (selectedDate > currentBusinessDate) { setNotice(`Future attendance is not allowed. Today's business date is ${fmtDate(currentBusinessDate)} (${BUSINESS_TIME_ZONE}).`); return; }
    if (trainees.some(trainee => !excludedIds.has(trainee.id) && !draft[trainee.id] && !existingByTrainee.has(trainee.id))) { setNotice('Mark every expected trainee Present or Absent before saving.'); return; }
    if (amendmentsPending && (!schoolnetAdmin || !reason.trim())) { setNotice('A Schoolnet Admin must provide an amendment reason to change saved attendance.'); return; }
    const timestamp = new Date().toISOString();
    const nextRecords = [...records];
    const nextAudit = [...audit];
    for (const trainee of trainees) {
      if (excludedIds.has(trainee.id)) continue;
      const nextStatus = draft[trainee.id];
      if (!nextStatus) continue;
      const index = nextRecords.findIndex(row => row.batchId === batch.id && row.trainingDate === selectedDate && row.traineeId === trainee.id);
      const previous = index >= 0 ? nextRecords[index] : undefined;
      if (previous?.status === nextStatus) continue;
      if (previous && !schoolnetAdmin) continue;
      const mark: Mark = previous
        ? { ...previous, status: nextStatus, updatedBy: session.userId, updatedAt: timestamp }
        : { id: crypto.randomUUID(), projectId: batch.projectId ?? '', batchId: batch.id, batchCode: batch.batchCode ?? batch.name ?? batch.id, trainingDate: selectedDate, traineeId: trainee.id, traineeName: trainee.name, status: nextStatus, markedBy: session.userId, markedAt: timestamp };
      if (index >= 0) nextRecords[index] = mark; else nextRecords.push(mark);
      nextAudit.push({ id: crypto.randomUUID(), entity: 'attendance', action: previous ? 'amend' : 'mark', projectId: batch.projectId ?? '', batchId: batch.id, trainingDate: selectedDate, traineeId: trainee.id, originalValue: previous?.status, revisedValue: nextStatus, previousStatus: previous?.status, newStatus: nextStatus, reason: previous ? reason.trim() : undefined, changedBy: session.userId, changedAt: timestamp });
    }
    localStorage.setItem(ATTENDANCE_KEY, JSON.stringify(nextRecords));
    localStorage.setItem(AUDIT_KEY, JSON.stringify(nextAudit));
    setRecords(nextRecords); setAudit(nextAudit); setReason(''); setNotice('Attendance saved. All changes have been recorded in the audit history.');
  }


  return <div className="app"><Sidebar activePage="Attendance" /><main className="main"><Topbar title="Attendance" description="Record and review attendance for each trainee and training date." />
    <Box sx={{ width: '100%', maxWidth: 1440, minWidth: 0, mx: 'auto', pb: 3, boxSizing: 'border-box' }}>
      <Paper elevation={0} sx={{ p: { xs: 1.5, md: 2 }, border: '1px solid #e3ebf3', borderRadius: 2, mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1.5 }}><Box><Typography variant="h6" fontWeight={750}>Batch Register</Typography><Typography variant="body2" color="text.secondary">Select a batch to view or record its attendance.</Typography></Box><Stack direction="row" spacing={1} alignItems="center"><Chip size="small" label={`${filteredBatches.length} batch${filteredBatches.length === 1 ? '' : 'es'}`} /><button type="button" className="filter-trigger" aria-expanded={Boolean(filterAnchor)} onClick={event => setFilterAnchor(event.currentTarget)}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="8" cy="6" r="2" fill="white" stroke="currentColor" strokeWidth="1.8"/><circle cx="15" cy="12" r="2" fill="white" stroke="currentColor" strokeWidth="1.8"/></svg>Filters{Object.values(filters).filter(Boolean).length > 0 && <span className="filter-count visible">{Object.values(filters).filter(Boolean).length}</span>}</button></Stack></Box>
        <Popover disablePortal open={Boolean(filterAnchor)} anchorEl={filterAnchor} onClose={() => setFilterAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}><Box className="report-app"><Box className="dashboard-filter-popup" sx={{ width: { xs: 'calc(100vw - 24px)', sm: 980 }, maxWidth: 'calc(100vw - 24px)', p: 1 }}><ReportFilterPanel fields={filterFields} values={filters} onChange={changeFilter} onClear={clearFilters} onClose={() => setFilterAnchor(null)} dashboardStyle /></Box></Box></Popover>
        {filteredBatches.length ? <><Box sx={{ display: { xs: 'grid', md: 'none' }, gap: 1 }}>{filteredBatches.map(item => <Paper key={item.id} elevation={0} sx={{ p: 1.25, border: '1px solid #e8eef4', borderRadius: 1.5 }}><Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}><Typography variant="subtitle2" fontWeight={750} sx={{ overflowWrap: 'anywhere' }}>{item.batchCode || item.name || item.id}</Typography><Button size="small" variant={selectedBatch === item.id ? 'contained' : 'outlined'} onClick={() => changeBatch(item.id)}>{selectedBatch === item.id ? 'Selected' : 'Select'}</Button></Box><Typography variant="caption" color="text.secondary" display="block" sx={{ mt: .5, overflowWrap: 'anywhere' }}>{projects.find(project => project.id === item.projectId)?.name || '—'} · {text(item.trainingPlanName ?? item.planName ?? item.trainingPlanCode) || '—'}</Typography><Typography variant="body2" sx={{ mt: .5, overflowWrap: 'anywhere' }}>{venueDetails(item)}</Typography><Typography variant="caption" color="text.secondary" display="block" sx={{ overflowWrap: 'anywhere' }}>{datesFor(item).map(fmtDate).join(', ') || '—'}</Typography><Chip size="small" sx={{ mt: .75 }} label={text(item.status) || 'Scheduled'} /></Paper>)}</Box><TableContainer sx={{ display: { xs: 'none', md: 'block' }, width: '100%', maxWidth: '100%', overflowX: 'auto', maxHeight: 420, border: '1px solid #e8eef4', borderRadius: 1 }}><Table stickyHeader size="small" sx={{ minWidth: 950, tableLayout: 'auto', '& .MuiTableCell-root': { whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word', verticalAlign: 'top' } }}><TableHead><TableRow>{['Batch ID', 'Project', 'Training Plan', 'Venue', 'Training Dates', 'Trainer', 'Status', 'Action'].map(label => <TableCell key={label} sx={{ fontWeight: 750, bgcolor: '#f6f9fc' }}>{label}</TableCell>)}</TableRow></TableHead><TableBody>{filteredBatches.map(item => <TableRow key={item.id} hover selected={selectedBatch === item.id} onClick={() => changeBatch(item.id)} sx={{ cursor: 'pointer' }}><TableCell sx={{ fontWeight: 700 }}>{item.batchCode || item.name || item.id}</TableCell><TableCell>{projects.find(project => project.id === item.projectId)?.name || '—'}</TableCell><TableCell>{text(item.trainingPlanName ?? item.planName ?? item.trainingPlanCode) || '—'}</TableCell><TableCell sx={{ minWidth: 160 }}>{venueDetails(item)}</TableCell><TableCell>{datesFor(item).map(fmtDate).join(', ') || '—'}</TableCell><TableCell>{text(item.trainerName ?? item.trainerCode) || '—'}</TableCell><TableCell>{text(item.status) || 'Scheduled'}</TableCell><TableCell align="right"><IconButton size="small" title="Batch actions" aria-label={`Actions for ${item.batchCode || item.name || item.id}`} aria-haspopup="menu" aria-expanded={actionBatchId === item.id && Boolean(actionAnchor)} onClick={event => { event.stopPropagation(); setActionBatchId(item.id); setActionAnchor(event.currentTarget); }} sx={{ color: '#526d87', '&:hover': { bgcolor: '#edf5fc', color: '#176fba' } }}><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></IconButton></TableCell></TableRow>)}</TableBody></Table></TableContainer></> : filterBatches.length ? <Alert severity="info">No batches match the selected filters.</Alert> : <Alert severity="info">{projectOptions.length ? 'No batches are available for your projects.' : 'No project or batch is assigned to your account yet.'}</Alert>}
      </Paper>
      <input ref={uploadInputRef} hidden type="file" accept=".xlsx" aria-label="Upload attendance workbook" onChange={event => { const file = event.currentTarget.files?.[0]; const target = projectBatches.find(item => item.id === actionBatchId); if (file && target) void uploadAttendanceWorkbook(file, target); event.currentTarget.value = ''; setActionBatchId(''); }} />
      <Menu anchorEl={actionAnchor} open={Boolean(actionAnchor)} onClose={() => setActionAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <MenuItem onClick={() => { if (actionBatch) void downloadBatchAttendance(actionBatch); setActionAnchor(null); setActionBatchId(''); }}><Stack direction="row" spacing={1.25} alignItems="center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/></svg><span>Download</span></Stack></MenuItem>
        {actionBatch && canMarkBatch(actionBatch) && <MenuItem onClick={() => { setActionAnchor(null); uploadInputRef.current?.click(); }}><Stack direction="row" spacing={1.25} alignItems="center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4m0 0L8 8m4-4 4 4M5 15v4h14v-4"/></svg><span>Upload</span></Stack></MenuItem>}
      </Menu>
      {batch && <Paper elevation={0} sx={{ p: { xs: 1.5, md: 2 }, border: '1px solid #e3ebf3', borderRadius: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems="stretch">
          <Box sx={{ flex: 1, minWidth: 0 }}><Typography variant="subtitle1" fontWeight={750}>{batch.batchCode || batch.name || batch.id}</Typography><Typography variant="body2" color="text.secondary">{projects.find(project => project.id === batch.projectId)?.name || 'Project'} · {text(batch.trainingPlanName ?? batch.planName ?? batch.trainingPlanCode) || 'Training batch'}</Typography></Box>
          <TextField select label="Training date" value={selectedDate} onChange={event => changeDate(event.target.value)} sx={{ flex: 1 }} helperText={`Attendance dates through ${fmtDate(businessToday)} · ${BUSINESS_TIME_ZONE}`}><MenuItem value="">Select a training date</MenuItem>{trainingDates.map(date => <MenuItem key={date} value={date} disabled={date > businessToday}>{fmtDate(date)}{date > businessToday ? ' (Future date)' : ''}</MenuItem>)}</TextField>
        </Stack>
        {trainingDates.length === 0 && <Alert severity="warning" sx={{ mt: 2 }}>This batch has no scheduled training dates. Add training dates to the batch before recording attendance.</Alert>}
        {!canEnter && <Alert severity="error" sx={{ mt: 2 }}>You are not authorized to mark attendance for this batch. Only its assigned trainer or an authorized project user may record attendance.</Alert>}
      </Paper>}
      {batch && selectedDate && canEnter && <>
        <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1.25} sx={{ mb: 2, '& > *': { flex: { xs: '1 1 calc(50% - 10px)', sm: '1 1 140px' }, minWidth: 0 } }}>
          <Paper elevation={0} sx={{ p: 1.5, flex: 1, border: '1px solid #e3ebf3', borderRadius: 2 }}><Typography variant="caption" color="text.secondary">Expected records</Typography><Typography variant="h5" sx={{ fontWeight: 800 }}>{Math.max(0, trainees.length - excludedCount)}</Typography></Paper>
          <Paper elevation={0} sx={{ p: 1.5, flex: 1, border: '1px solid #e3ebf3', borderRadius: 2 }}><Typography variant="caption" color="text.secondary">Saved records</Typography><Typography variant="h5" sx={{ fontWeight: 800, color: '#078347' }}>{completedCount}</Typography></Paper>
          <Paper elevation={0} sx={{ p: 1.5, flex: 1, border: '1px solid #e3ebf3', borderRadius: 2 }}><Typography variant="caption" color="text.secondary">Present</Typography><Typography variant="h5" sx={{ fontWeight: 800, color: '#078347' }}>{presentCount}</Typography></Paper>
          <Paper elevation={0} sx={{ p: 1.5, flex: 1, border: '1px solid #e3ebf3', borderRadius: 2 }}><Typography variant="caption" color="text.secondary">Absent</Typography><Typography variant="h5" sx={{ fontWeight: 800, color: '#b54735' }}>{absentCount}</Typography></Paper>
          <Paper elevation={0} sx={{ p: 1.5, flex: 1, border: '1px solid #e3ebf3', borderRadius: 2 }}><Typography variant="caption" color="text.secondary">Missing attendance</Typography><Typography variant="h5" sx={{ fontWeight: 800, color: missingCount ? '#c77700' : '#078347' }}>{missingCount}</Typography></Paper>
        </Stack>
        <Paper elevation={0} sx={{ border: '1px solid #e3ebf3', borderRadius: 2, overflow: 'hidden' }}>
          <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid #e8eef4' }}><Box><Typography variant="h6" sx={{ fontWeight: 750 }}>Trainee attendance</Typography><Typography variant="body2" color="text.secondary">{batch.batchCode || batch.name || batch.id} · {fmtDate(selectedDate)}</Typography></Box><Chip size="small" label={schoolnetAdmin ? 'Schoolnet Admin' : role === 'trainer' ? 'Assigned trainer' : 'Authorized user'} color="primary" variant="outlined" /></Box>
          {trainees.length ? <><Box sx={{ display: { xs: 'grid', sm: 'none' }, gap: 1, p: 1 }}>{trainees.map(trainee => { const saved = existingByTrainee.get(trainee.id); const value = draft[trainee.id] ?? saved?.status ?? ''; const canChange = !excludedIds.has(trainee.id) && (!saved || (schoolnetAdmin && Boolean(draft[trainee.id]))); return <Paper key={trainee.id} elevation={0} sx={{ p: 1.25, border: '1px solid #e8eef4', borderRadius: 1.5 }}><Typography variant="subtitle2" fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{trainee.name}</Typography><Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{trainee.id}</Typography><Stack direction="row" spacing={1} sx={{ mt: 1 }}><Button fullWidth size="small" variant={value === 'Present' ? 'contained' : 'outlined'} color="success" disabled={!canChange} onClick={() => setDraft(current => ({ ...current, [trainee.id]: 'Present' }))}>Present</Button><Button fullWidth size="small" variant={value === 'Absent' ? 'contained' : 'outlined'} color="error" disabled={!canChange} onClick={() => setDraft(current => ({ ...current, [trainee.id]: 'Absent' }))}>Absent</Button></Stack><Box sx={{ mt: 1 }}>{excludedIds.has(trainee.id) ? <Chip size="small" color="warning" label="Excluded" /> : saved ? <Chip size="small" color={isAmendment(trainee.id) ? 'warning' : 'success'} label={isAmendment(trainee.id) ? `Amend ${saved.status} → ${draft[trainee.id]}` : `Saved ${saved.status}`} /> : <Chip size="small" variant="outlined" label="Not saved" />}</Box></Paper>; })}</Box><TableContainer sx={{ display: { xs: 'none', sm: 'block' }, width: '100%', maxWidth: '100%', overflowX: 'auto', maxHeight: 580 }}><Table stickyHeader size="small"><TableHead><TableRow><TableCell sx={{ fontWeight: 750 }}>Trainee</TableCell><TableCell sx={{ fontWeight: 750 }}>Trainee ID</TableCell><TableCell sx={{ fontWeight: 750 }}>Attendance</TableCell><TableCell sx={{ fontWeight: 750 }}>Record status</TableCell></TableRow></TableHead><TableBody>{trainees.map(trainee => {
            const saved = existingByTrainee.get(trainee.id);
            const value = draft[trainee.id] ?? saved?.status ?? '';
            const canChange = !excludedIds.has(trainee.id) && (!saved || (schoolnetAdmin && Boolean(draft[trainee.id])));
            return <TableRow key={trainee.id} hover><TableCell sx={{ fontWeight: 650 }}>{trainee.name}</TableCell><TableCell>{trainee.id}</TableCell><TableCell><Stack direction="row" spacing={.75}><Button size="small" variant={value === 'Present' ? 'contained' : 'outlined'} color="success" disabled={!canChange} onClick={() => setDraft(current => ({ ...current, [trainee.id]: 'Present' }))}>Present</Button><Button size="small" variant={value === 'Absent' ? 'contained' : 'outlined'} color="error" disabled={!canChange} onClick={() => setDraft(current => ({ ...current, [trainee.id]: 'Absent' }))}>Absent</Button></Stack></TableCell><TableCell>{saved ? <Chip size="small" color={isAmendment(trainee.id) ? 'warning' : 'success'} label={isAmendment(trainee.id) ? `Amend ${saved.status} → ${draft[trainee.id]}` : `Saved ${saved.status}`} /> : <Chip size="small" variant="outlined" label="Not saved" />}</TableCell></TableRow>;
          })}</TableBody></Table></TableContainer></> : <Alert severity="info" sx={{ m: 2 }}>No active trainee registrations were found for this batch. Add trainees to the batch before marking attendance.</Alert>}
          {amendmentsPending && schoolnetAdmin && <Box sx={{ p: 2, borderTop: '1px solid #e8eef4' }}><TextField label="Amendment reason (required)" value={reason} onChange={event => setReason(event.target.value)} fullWidth multiline minRows={2} inputProps={{ maxLength: 500 }} helperText="The previous value, new value, user, time, and reason are retained in the audit history." /></Box>}
          <Box sx={{ p: 2, borderTop: '1px solid #e8eef4', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}><Typography variant="caption" color="text.secondary">Saved records remain linked to this trainee, batch, and date.</Typography><Button variant="contained" onClick={saveAttendance} disabled={!trainees.length || trainees.some(item => !excludedIds.has(item.id) && !draft[item.id] && !existingByTrainee.has(item.id)) || (amendmentsPending && (!schoolnetAdmin || !reason.trim()))}>Save attendance</Button></Box>
        </Paper>
      </>}
      {notice && <Alert severity={notice.startsWith('Attendance saved') ? 'success' : notice.startsWith('Upload failed') ? 'error' : 'warning'} sx={{ mt: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}
      {selectedBatch && selectedDate && batch && canEnter && <Paper elevation={0} sx={{ p: 2, mt: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}><Typography variant="subtitle1" sx={{ fontWeight: 750, mb: 1 }}>Saved attendance review</Typography>{records.filter(item => item.batchId === batch.id && item.trainingDate === selectedDate).length ? <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">{records.filter(item => item.batchId === batch.id && item.trainingDate === selectedDate).map(item => <Chip key={item.id} size="small" variant="outlined" color={item.status === 'Present' ? 'success' : 'default'} label={`${item.traineeName}: ${item.status}`} />)}</Stack> : <Typography variant="body2" color="text.secondary">No saved attendance for this date yet.</Typography>}{missingCount > 0 && <Alert severity="warning" sx={{ mt: 1.5 }}>{missingCount} expected attendance record(s) are pending: {trainees.filter(item => !excludedIds.has(item.id) && !existingByTrainee.has(item.id)).map(item => item.name).join(', ')}.</Alert>}
        {audit.filter(item => item.entity === 'attendance' && item.batchId === batch.id && item.trainingDate === selectedDate).length > 0 && <Box sx={{ mt: 2 }}><Typography variant="subtitle2" sx={{ fontWeight: 750, mb: 1 }}>Attendance audit history</Typography><Stack spacing={.75}>{audit.filter(item => item.entity === 'attendance' && item.batchId === batch.id && item.trainingDate === selectedDate).slice().reverse().map(item => { const original = item.originalValue ?? item.previousStatus; const revised = item.revisedValue ?? item.newStatus; const action = item.action === 'amend' ? 'Amended' : item.action === 'exclude' ? 'Excluded' : item.action === 'reinstate' ? 'Reinstated' : 'Marked'; return <Typography key={item.id} variant="caption" color="text.secondary">{action} {trainees.find(person => person.id === item.traineeId)?.name ?? item.traineeId}: {original ? `${original} → ` : ''}{revised} by {item.changedBy} · {formatDateTime(item.changedAt)}{item.reason ? ` · Reason: ${item.reason}` : ''}</Typography>; })}</Stack></Box>}
      </Paper>}
    </Box><Footer /></main></div>;
}
