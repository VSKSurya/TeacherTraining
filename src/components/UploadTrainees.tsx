import { useMemo, useState, type ChangeEvent } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem, Paper, Popover, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { getSession } from '../auth';
import { formatDate } from '../dateFormat';
import { batchMatchesRecord } from '../batchCodes';
import { kgbvSchools } from '../data/kgbvSchools';
import { locations } from '../data/locations';
import { CONSENT_VERSION, saveLocalConsent } from '../consent';
import { readExcelFirstSheet } from '../excelUpload';
import { downloadExcelWorkbook } from '../reports/exportExcel';
import { ReportFilterPanel, type FilterSpec } from '../reports/ReportComponents';

type Row = Record<string, any>;
type PreviewRow = { rowNumber: number; values: Record<string, string>; errors: string[] };
const BATCHES = 'teacher-training-batch-plan-uses';
const PROJECTS = 'teacher-training-projects';
const PLANS = 'teacher-training-plans';
const REGISTRATIONS = 'teacher-training-registrations';
const TRAINEES = 'teacher-training-trainees';
const HEADERS = ['Batch_ID', 'Teacher_Name', 'Mobile_Number', 'Email', 'State', 'District', 'Block', 'School_Name', 'UDISE_Code', 'Gender', 'Designation_Role', 'Classes_Taught', 'Subjects_Taught', 'Teaching_Experience', 'Details_Confirmed', 'Consent_Accepted'];
const CLASSES = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];
const SUBJECTS = ['Languages', 'English', 'Science', 'Mathematics', 'Social Studies', 'Computer-CT', 'Vocational', 'Other'];
const GENDERS = ['Female', 'Male', 'Prefer not to say', 'Other'];
const DESIGNATIONS = ['Teacher', 'Head Teacher', 'Other', 'Warden'];
const EXPERIENCES = ['Less Than 1 Year', '1-5 Years', '6-10 Years', '11-15 Years', 'More than 15 Years'];
const clean = (value: unknown) => String(value ?? '').trim();
const read = <T,>(key: string): T[] => { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value as T[] : []; } catch { return []; } };
const normalizedPhone = (value: unknown) => clean(value).replace(/\D/g, '');
const normalizeHeader = (value: string) => value.trim().toLowerCase().replace(/[\s-]+/g, '_');
const splitMulti = (value: string) => value.split(/[;,]/).map(item => item.trim()).filter(Boolean);
const activeRegistration = (row: Row) => !['rejected', 'cancelled', 'withdrawn'].includes(clean(row.status ?? row.registrationStatus).toLowerCase());

export default function UploadTrainees() {
  const session = getSession();
  const [version, setVersion] = useState(0);
  const [selectedBatch, setSelectedBatch] = useState<Row | null>(null);
  const [viewTraineesBatch, setViewTraineesBatch] = useState<Row | null>(null);
  const [batchActionMenu, setBatchActionMenu] = useState<{ anchorEl: HTMLElement; batch: Row } | null>(null);
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const [filter, setFilter] = useState({ project: '', query: '', phase: '', state: '', district: '', school: '', plan: '', trainer: '', from: '', to: '', status: '' });
  const batches = useMemo(() => {
    const projects = read<Row>(PROJECTS);
    const allowedProjects = projects.filter(project => session?.role === 'schoolnet-super-admin' || session?.role === 'sponsor-admin' || session?.role === 'trainer' || (project.assignedUsers ?? []).some((user: string) => user.toLowerCase() === session?.userId.toLowerCase()));
    return read<Row>(BATCHES).filter(batch => allowedProjects.some(project => project.id === batch.projectId) && (session?.role !== 'trainer' || clean(batch.trainerCode).toLowerCase() === session.userId.toLowerCase()));
  // Refresh after an import so counts update; the other batch data is browser-local.
  }, [session?.role, session?.userId, version]);
  const registrations = useMemo(() => read<Row>(REGISTRATIONS), [version]);
  const traineeRecords = useMemo(() => read<Row>(TRAINEES), [version]);
  const sortedBatches = [...batches].filter(batch => (batch.status ?? 'Scheduled') === 'Scheduled').sort((a, b) => clean(b.trainingStartDate).localeCompare(clean(a.trainingStartDate)));
  const projects = read<Row>(PROJECTS);
  const projectOptions: { label: string; value: string }[] = projects.filter(project => batches.some(batch => batch.projectId === project.id)).map(project => ({ label: clean(project.name), value: clean(project.id) }));
  const selectedProject = projects.find(project => clean(project.id) === filter.project);
  const phaseOptions: { label: string; value: string }[] = (selectedProject?.phases ?? []).map((phase: Row) => ({ label: clean(phase.name) || clean(phase.id), value: clean(phase.id) }));
  const stateOptions = locations.map(item => ({ label: item.name, value: item.name }));
  const districtOptions = filter.state ? locations.find(item => item.name === filter.state)?.districts.map(value => ({ label: value, value })) ?? [] : [];
  const schoolOptions = filter.state && filter.district ? kgbvSchools.filter(item => item.state === filter.state && item.district === filter.district).map(item => ({ label: `${item.school} · ${item.udise}`, value: item.udise })) : [];
  const plans = read<Row>(PLANS);
  const planOptions = [...new Map(batches.map(batch => [clean(batch.trainingPlanCode), { label: clean(batch.planName ?? batch.trainingPlanName ?? batch.trainingPlanCode), value: clean(batch.trainingPlanCode) }] as const).filter(([value]) => value)).values()];
  plans.forEach(plan => { if (plan.code && !planOptions.some(item => item.value === plan.code)) planOptions.push({ label: clean(plan.name) || clean(plan.code), value: clean(plan.code) }); });
  const batchOptions = sortedBatches.map(batch => ({ label: `${clean(batch.batchCode ?? batch.id)}${batch.name ? ` · ${clean(batch.name)}` : ''}`, value: clean(batch.batchCode ?? batch.id) }));
  const trainerOptions = [...new Map(batches.map(batch => [clean(batch.trainerCode), { label: clean(batch.trainerName) || clean(batch.trainerCode), value: clean(batch.trainerCode) }] as const).filter(([value]) => value)).values()];
  const filterFields: FilterSpec[] = [
    { key: 'query', label: 'Batch ID', type: 'searchable-select', placeholder: 'Search batch ID', options: batchOptions },
    { key: 'state', label: 'State', type: 'select', placeholder: 'All states', options: stateOptions },
    { key: 'district', label: 'District', type: 'select', placeholder: filter.state ? 'All districts' : 'Select a state first', disabled: !filter.state, options: districtOptions },
    { key: 'school', label: 'School / UDISE', type: 'select', placeholder: filter.district ? 'All schools' : 'Select a district first', disabled: !filter.district, options: schoolOptions },
    { key: 'plan', label: 'Training Plan', type: 'select', placeholder: 'All training plans', options: planOptions },
    { key: 'trainer', label: 'Trainer Name', type: 'select', placeholder: 'All trainers', options: trainerOptions },
    { key: 'from', label: 'From Start Date', type: 'date' }, { key: 'to', label: 'To Start Date', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', placeholder: 'All statuses', options: [{ label: 'Scheduled', value: 'Scheduled' }] },
  ];
  const filteredBatches = sortedBatches.filter(batch => (!filter.query || [batch.batchCode, batch.id, batch.uniqueId, ...(batch.legacyBatchCodes ?? [])].some(value => clean(value) === filter.query)) && (!filter.project || batch.projectId === filter.project) && (!filter.phase || batch.phaseId === filter.phase) && (!filter.state || batch.state === filter.state) && (!filter.district || batch.district === filter.district) && (!filter.school || batch.schoolUdiseVenue === filter.school) && (!filter.plan || batch.trainingPlanCode === filter.plan) && (!filter.trainer || batch.trainerCode === filter.trainer) && (!filter.from || clean(batch.trainingStartDate) >= filter.from) && (!filter.to || clean(batch.trainingStartDate) <= filter.to) && (!filter.status || (batch.status ?? 'Scheduled') === filter.status));
  const summaryBatches = batches.filter(batch => (!filter.project || batch.projectId === filter.project) && (!filter.phase || batch.phaseId === filter.phase) && !['Cancelled', 'Archived'].includes(clean(batch.status)));
  const phaseTrainingPlans = [...new Set(summaryBatches.map(batch => clean(batch.planName ?? batch.trainingPlanName ?? batch.trainingPlanCode)).filter(Boolean))];
  const assignedTraineeIds = new Set(registrations.filter(row => activeRegistration(row) && summaryBatches.some(batch => batchMatchesRecord(batch, row))).map(row => clean(row.traineeId ?? row.userId ?? row.id)).filter(Boolean));
  const assignedTraineeCount = assignedTraineeIds.size;
  const pendingAssignmentCount = filter.project ? traineeRecords.filter(row => clean(row.projectId) === filter.project && !assignedTraineeIds.has(clean(row.traineeId ?? row.userId ?? row.id))).length : 0;
  const activeFilterCount = Object.values(filter).filter(Boolean).length;
  const updateFilter = (key: string, value: string) => setFilter(current => ({ ...current, [key]: value, ...(key === 'project' ? { phase: '', query: '' } : {}), ...(key === 'state' ? { district: '', school: '' } : {}), ...(key === 'district' ? { school: '' } : {}) }));
  const clearFilters = () => setFilter({ project: '', query: '', phase: '', state: '', district: '', school: '', plan: '', trainer: '', from: '', to: '', status: '' });

  async function downloadTemplate() {
    await downloadExcelWorkbook('trainee-upload-template.xlsx', 'Trainees', HEADERS, [HEADERS.map(() => '')]);
  }

  function errorsFor(values: Record<string, string>, batch: Row) {
    const errors: string[] = [];
    const name = clean(values.Teacher_Name); const phone = normalizedPhone(values.Mobile_Number); const email = clean(values.Email).toLowerCase();
    if (!name) errors.push('Teacher name is required');
    if (phone.length < 10 || phone.length > 15) errors.push('Enter a valid mobile number');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Enter a valid email');
    const gender = clean(values.Gender); if (!GENDERS.includes(gender)) errors.push('Gender must match the template options');
    const designation = clean(values.Designation_Role); if (!DESIGNATIONS.includes(designation)) errors.push('Designation_Role must match the template options');
    const experience = clean(values.Teaching_Experience); if (!EXPERIENCES.includes(experience)) errors.push('Teaching_Experience must match the template options');
    const classes = splitMulti(clean(values.Classes_Taught)); const subjects = splitMulti(clean(values.Subjects_Taught));
    if (!classes.length || classes.some(item => !CLASSES.includes(item))) errors.push('Classes_Taught needs one or more valid classes separated by semicolons');
    if (!subjects.length || subjects.some(item => !SUBJECTS.includes(item))) errors.push('Subjects_Taught needs one or more valid subjects separated by semicolons');
    if (!['yes', 'true'].includes(clean(values.Details_Confirmed).toLowerCase())) errors.push('Details_Confirmed must be Yes');
    if (!['yes', 'true'].includes(clean(values.Consent_Accepted).toLowerCase())) errors.push('Consent_Accepted must be Yes');
    const school = kgbvSchools.find(item => item.udise === clean(values.UDISE_Code));
    if (!school) errors.push('UDISE_Code does not match an Open Registration school');
    else {
      if (clean(values.School_Name).toLowerCase() !== school.school.toLowerCase()) errors.push('School_Name does not match this UDISE_Code');
      if (clean(values.State) !== school.state || clean(values.District) !== school.district || clean(values.Block) !== school.block) errors.push('State, District, and Block must match the school UDISE_Code');
    }
    if (clean(values.Batch_ID) && clean(values.Batch_ID) !== clean(batch.batchCode) && clean(values.Batch_ID) !== clean(batch.id)) errors.push('Batch_ID does not match the selected batch');
    if (registrations.some(row => batchMatchesRecord(batch, row) && activeRegistration(row) && ((email && clean(row.email).toLowerCase() === email) || normalizedPhone(row.phone) === phone))) errors.push('This email or mobile is already registered in this batch');
    return errors;
  }

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file || !selectedBatch) return;
    setFileName(file.name); setError(''); setMessage('');
    try {
      const sheet = await readExcelFirstSheet(file);
      const headerMap = new Map(sheet.headers.map((header, index) => [normalizeHeader(header), index]));
      const missing = HEADERS.filter(header => !headerMap.has(normalizeHeader(header)));
      if (missing.length) { setPreview([]); setError(`This file is missing template columns: ${missing.join(', ')}. Download the template for this batch and try again.`); return; }
      const rows = sheet.rows.map(row => {
        const values = Object.fromEntries(HEADERS.map(header => [header, clean(row.values[headerMap.get(normalizeHeader(header)) ?? -1])])) as Record<string, string>;
        return { rowNumber: row.rowNumber, values, errors: errorsFor(values, selectedBatch) };
      });
      const seenPhones = new Set<string>(); const seenEmails = new Set<string>();
      rows.forEach(row => {
        const phone = normalizedPhone(row.values.Mobile_Number); const email = clean(row.values.Email).toLowerCase();
        if (phone && seenPhones.has(phone)) row.errors.push('Mobile number appears more than once in this file');
        if (email && seenEmails.has(email)) row.errors.push('Email appears more than once in this file');
        if (phone) seenPhones.add(phone); if (email) seenEmails.add(email);
      });
      const cap = Number(selectedBatch.registrationCapacity ?? selectedBatch.participantCapacity ?? selectedBatch.capacity ?? selectedBatch.batchCapacity);
      const occupied = registrations.filter(row => batchMatchesRecord(selectedBatch, row) && activeRegistration(row)).length;
      let seats = Number.isFinite(cap) && cap > 0 ? Math.max(0, cap - occupied) : Infinity;
      rows.forEach(row => { if (!row.errors.length && seats <= 0) row.errors.push('Batch capacity has been reached'); if (!row.errors.length && seats !== Infinity) seats -= 1; });
      setPreview(rows);
    } catch (cause) { setPreview([]); setError(cause instanceof Error ? cause.message : 'Could not read this workbook. Download the template and try again.'); }
    event.target.value = '';
  }

  function importRows() {
    if (!selectedBatch) return;
    const validRows = preview.filter(row => row.errors.length === 0);
    if (!validRows.length) return;
    const people = read<Row>(TRAINEES); const currentRegistrations = read<Row>(REGISTRATIONS); const now = new Date().toISOString();
    validRows.forEach(({ values }) => {
      const email = clean(values.Email).toLowerCase(); const phone = clean(values.Mobile_Number);
      const school = kgbvSchools.find(item => item.udise === clean(values.UDISE_Code))!;
      const existing = people.find(person => (email && clean(person.email).toLowerCase() === email) || normalizedPhone(person.phone) === normalizedPhone(phone));
      const traineeId = clean(existing?.traineeId ?? existing?.id) || `TR-${crypto.randomUUID()}`;
      const profile = { gender: values.Gender, designation: values.Designation_Role, classesTaught: splitMulti(values.Classes_Taught), subjectsTaught: splitMulti(values.Subjects_Taught), teachingExperience: values.Teaching_Experience, state: school.state, district: school.district, block: school.block, schoolName: school.school, schoolUdise: school.udise };
      const consent = { userId: traineeId, status: 'Accepted' as const, version: CONSENT_VERSION, acceptedAt: now, source: 'Bulk registration upload' };
      const person = { ...(existing ?? {}), id: traineeId, traineeId, userId: clean(existing?.userId) || traineeId, name: clean(values.Teacher_Name), email, phone, category: 'Teacher', ...profile, status: 'Pending', projectId: selectedBatch.projectId, consentProvided: true, consentStatus: 'Accepted', consentVersion: CONSENT_VERSION, consentAcceptedAt: now, createdAt: existing?.createdAt ?? now, updatedAt: now };
      const existingIndex = people.findIndex(item => clean(item.traineeId ?? item.id) === traineeId);
      if (existingIndex >= 0) people[existingIndex] = person; else people.push(person);
      currentRegistrations.push({ id: `REG-${crypto.randomUUID()}`, batchId: selectedBatch.id, batchCode: selectedBatch.batchCode, traineeId, traineeName: person.name, name: person.name, email, phone, category: 'Teacher', ...profile, consentProvided: true, consentStatus: 'Accepted', consentVersion: CONSENT_VERSION, consentAcceptedAt: now, status: 'Pending', registrationStatus: 'Pending', submittedAt: now, submittedBy: `Bulk upload by ${session?.userId ?? 'administrator'}` });
      saveLocalConsent(consent);
    });
    localStorage.setItem(TRAINEES, JSON.stringify(people)); localStorage.setItem(REGISTRATIONS, JSON.stringify(currentRegistrations));
    setMessage(`${validRows.length} trainee${validRows.length === 1 ? '' : 's'} added as pending registration${validRows.length === 1 ? '' : 's'}.`); setVersion(value => value + 1); setPreview([]); setFileName(''); setSelectedBatch(null);
  }

  return <Box className="app"><Sidebar activePage="Assign Trainees"/><main className="main" id="main-content"><Topbar title="Assign Trainees" description="Manage trainee allocation to training batches"/><Box sx={{ p: { xs: 2, md: 3 } }}><Stack spacing={2}><Typography variant="body2" color="text.secondary">Manage trainee allocation to training batches.</Typography>{!filter.project && <Paper elevation={0} sx={{ p: 2.5, border: '1px solid #e1e7ed', borderRadius: 2 }}><Stack direction="row" justifyContent="space-between" sx={{ mb: 2 }}><Typography variant="h6" fontWeight={750}>Select Project</Typography><Typography variant="body2" color="text.secondary">{projectOptions.length} Projects</Typography></Stack><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))', lg: 'repeat(3,minmax(0,1fr))' }, gap: 1.5 }}>{projectOptions.map(option => { const project = projects.find(item => clean(item.id) === option.value); const phaseCount = project?.phases?.length ?? 0; return <Paper key={option.value} elevation={0} sx={{ display: 'flex', flexDirection: 'column', p: 1.75, border: '1px solid #dce7f2', borderRadius: 2.5, background: 'linear-gradient(145deg,#fff 0%,#f5faff 100%)', boxShadow: '0 3px 12px rgba(30,73,112,.06)', '&:hover': { borderColor: '#b9d5ec', boxShadow: '0 10px 22px rgba(30,73,112,.11)', transform: 'translateY(-2px)' }, transition: 'all .18s ease' }}><Stack direction="row" alignItems="center" spacing={1.25} sx={{ minHeight: 54 }}><Box sx={{ width: 44, height: 44, flex: '0 0 auto', display: 'grid', placeItems: 'center', borderRadius: 1.5, bgcolor: '#eaf4fc', color: '#1675c7', fontSize: 19 }}>▣</Box><Box sx={{ flex: 1, minWidth: 0 }}><Typography fontWeight={750} sx={{ overflowWrap: 'anywhere', color: '#173653' }}>{option.label}</Typography><Typography variant="caption" color="text.secondary">Project Code: {clean(project?.code) || '—'}</Typography></Box><Chip size="small" label={phaseCount + ' phases'} sx={{ bgcolor: '#edf6fd', color: '#1769ad', fontWeight: 700 }}/></Stack><Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, mt: 1.5, py: 1.25, borderTop: '1px solid #e7edf2', borderBottom: '1px solid #e7edf2' }}><Box><Typography variant="caption" color="text.secondary">Project Start Date</Typography><Typography variant="body2" fontWeight={650}>{formatDate(project?.startDate) || 'Not set'}</Typography></Box><Box><Typography variant="caption" color="text.secondary">Project End Date</Typography><Typography variant="body2" fontWeight={650}>{formatDate(project?.endDate) || 'Not set'}</Typography></Box></Box><Button fullWidth variant="outlined" onClick={() => updateFilter('project', option.value)} sx={{ mt: 'auto', pt: 1.25, borderRadius: 1.75, textTransform: 'none', color: '#244763', borderColor: '#d5e2ee', fontWeight: 700 }}>View Phases →</Button></Paper>; })}</Box></Paper>}
{filter.project && !filter.phase && <Paper elevation={0} sx={{ p: 2.5, border: '1px solid #e1e7ed', borderRadius: 2 }}><Button size="small" onClick={() => updateFilter('project', '')} sx={{ px: 0, mb: 1, textTransform: 'none' }}>← All Projects</Button><Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}><Box><Typography variant="h6" fontWeight={750}>{selectedProject?.name} · Select Phase</Typography><Typography variant="body2" color="text.secondary">Choose a phase to manage its batches.</Typography></Box><Typography variant="body2" color="text.secondary">{phaseOptions.length} Phases</Typography></Stack><Stack spacing={1}>{phaseOptions.map((phase, index) => { const count = batches.filter(batch => batch.projectId === filter.project && batch.phaseId === phase.value).length; return <Paper key={phase.value} elevation={0} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, p: 1.5, border: '1px solid #dce7f2', borderRadius: 2, background: 'linear-gradient(110deg,#fff,#f7fbff)', boxShadow: '0 2px 8px rgba(30,73,112,.05)', '&:hover': { borderColor: '#b9d5ec', boxShadow: '0 7px 18px rgba(30,73,112,.1)' } }}><Stack direction="row" alignItems="center" spacing={1.5}><Box sx={{ width: 38, height: 38, display: 'grid', placeItems: 'center', borderRadius: 1.5, bgcolor: '#eaf4fc', color: '#1976c2', fontWeight: 800 }}>{index + 1}</Box><Box><Typography fontWeight={750}>{phase.label}</Typography><Typography variant="body2" color="text.secondary">{count} {count === 1 ? 'batch' : 'batches'}</Typography></Box></Stack><Button variant="outlined" onClick={() => updateFilter('phase', phase.value)} sx={{ flex: '0 0 auto', borderRadius: 1.75, textTransform: 'none', color: '#244763', borderColor: '#d5e2ee', fontWeight: 700 }}>Manage Batches →</Button></Paper>; })}</Stack>{!phaseOptions.length && <Alert severity="info">No phases have been configured for this project.</Alert>}</Paper>}
{filter.project && filter.phase && <Paper elevation={0} sx={{ p: 2, border: '1px solid #e1e7ed', borderRadius: 2 }}><Button size="small" onClick={() => updateFilter('phase', '')} sx={{ px: 0, mb: 1, textTransform: 'none' }}>← Back to phases</Button><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))', lg: 'repeat(3,minmax(0,1fr))' }, gap: 2 }}><Box><Typography variant="body2" color="text.secondary">Selected Project</Typography><Typography variant="subtitle1" fontWeight={700}>{selectedProject?.name ?? '—'}</Typography></Box><Box><Typography variant="body2" color="text.secondary">Selected Phase</Typography><Typography variant="subtitle1" fontWeight={700}>{selectedProject?.phases?.find((phase: Row) => clean(phase.id) === filter.phase)?.name ?? '—'}</Typography></Box><Box><Typography variant="body2" color="text.secondary">Training Plan</Typography><Typography variant="subtitle1" fontWeight={700}>{phaseTrainingPlans.join(', ') || 'No training plan assigned'}</Typography></Box></Box></Paper>}{filter.project && filter.phase && <><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3,minmax(0,1fr))' }, gap: 1.5 }}>{[{ label: 'Total Batches', count: summaryBatches.length }, { label: 'Assigned Trainees', count: assignedTraineeCount }, { label: 'Pending Assignment', count: pendingAssignmentCount }].map(item => <Paper key={item.label} elevation={0} sx={{ p: 2, border: '1px solid #e1e7ed', borderRadius: 2 }}><Typography color="text.secondary">{item.label}</Typography><Typography variant="h5" sx={{ mt: .5, fontWeight: 750, color: '#1976d2' }}>{item.count.toLocaleString()}</Typography></Paper>)}</Box><Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="flex-end" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={1.5}><Stack direction="row" spacing={1} alignItems="center"><button type="button" className="filter-trigger" aria-label="Filters" aria-expanded={Boolean(filterAnchor)} onClick={event => setFilterAnchor(event.currentTarget)}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="8" cy="6" r="2" fill="white" stroke="currentColor" strokeWidth="1.8"/><circle cx="15" cy="12" r="2" fill="white" stroke="currentColor" strokeWidth="1.8"/></svg>Filters{activeFilterCount > 0 && <span className="filter-count visible">{activeFilterCount}</span>}</button><Tooltip title="Download Trainee Template"><Button variant="outlined" color="primary" onClick={() => void downloadTemplate()} startIcon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>Download Template</Button></Tooltip></Stack></Stack><Popover open={Boolean(filterAnchor)} anchorEl={filterAnchor} onClose={() => setFilterAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}><Box className="report-app"><Box className="dashboard-filter-popup batch-register-filter-popup" sx={{ width: { xs: 'calc(100vw - 24px)', sm: 980 }, maxWidth: 'calc(100vw - 24px)', p: 1 }}><ReportFilterPanel fields={filterFields} values={filter} onChange={updateFilter} onClear={clearFilters} onClose={() => setFilterAnchor(null)} dashboardStyle /></Box></Box></Popover>{message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}{error && !selectedBatch && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}<Paper elevation={0} sx={{ border: '1px solid #e1e9f1', borderRadius: 2, overflow: 'hidden' }}><TableContainer><Table size="small" sx={{ minWidth: 760 }}><TableHead><TableRow sx={{ bgcolor: '#f3f7fb' }}>{['Batch ID / Name', 'Venue', 'Schedule', 'Trainer', 'Trainees', 'Status', 'Actions'].map(item => <TableCell key={item} sx={{ fontWeight: 750, color: '#385875', whiteSpace: 'nowrap' }}>{item}</TableCell>)}</TableRow></TableHead><TableBody>{filteredBatches.length ? filteredBatches.map(batch => { const count = registrations.filter(row => batchMatchesRecord(batch, row) && activeRegistration(row)).length; const cap = batch.registrationCapacity ?? batch.participantCapacity ?? batch.capacity ?? batch.batchCapacity; return <TableRow hover key={batch.id}><TableCell><Typography fontWeight={750}>{batch.batchCode ?? batch.id}</Typography><Typography variant="caption" color="text.secondary">{batch.name ?? ''}</Typography></TableCell><TableCell>{batch.location ?? batch.name ?? '—'}<Typography display="block" variant="caption" color="text.secondary">{[batch.block, batch.district, batch.state].filter(Boolean).join(', ')}</Typography></TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(batch.trainingStartDate) || '—'}<Typography display="block" variant="caption" color="text.secondary">to {formatDate(batch.trainingEndAuto) || '—'}</Typography></TableCell><TableCell>{batch.trainerName ?? batch.trainerCode ?? '—'}</TableCell><TableCell>{count}{cap ? ` / ${cap}` : ''}</TableCell><TableCell><Chip size="small" label={batch.status ?? 'Scheduled'} color={batch.status === 'Completed' ? 'success' : batch.status === 'Cancelled' || batch.status === 'Archived' ? 'default' : 'info'}/></TableCell><TableCell align="center"><IconButton size="small" aria-label={`Actions for ${batch.batchCode ?? batch.id}`} aria-haspopup="menu" onClick={event => setBatchActionMenu({ anchorEl: event.currentTarget, batch })}><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/></svg></IconButton></TableCell></TableRow>; }) : <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5 }}>{sortedBatches.length ? 'No batches match the selected filters.' : 'No batch register entries are available for your account.'}</TableCell></TableRow>}</TableBody></Table></TableContainer></Paper></>}</Stack></Box><Footer/></main><Menu anchorEl={batchActionMenu?.anchorEl} open={Boolean(batchActionMenu)} onClose={() => setBatchActionMenu(null)}><MenuItem onClick={() => { if (batchActionMenu) { setSelectedBatch(batchActionMenu.batch); setPreview([]); setError(''); setFileName(''); } setBatchActionMenu(null); }}><Stack direction="row" spacing={1.25} alignItems="center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.4-3.5 2.2-5.3 5.5-5.3 1.6 0 2.9.5 3.9 1.4M18 8v8m-3-3 3 3 3-3"/></svg><span>Assign Trainee</span></Stack></MenuItem><MenuItem onClick={() => { if (batchActionMenu) setViewTraineesBatch(batchActionMenu.batch); setBatchActionMenu(null); }}><Stack direction="row" spacing={1.25} alignItems="center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg><span>View Trainees</span></Stack></MenuItem></Menu><Dialog open={Boolean(viewTraineesBatch)} onClose={() => setViewTraineesBatch(null)} maxWidth="md" fullWidth><DialogTitle>Trainees · {viewTraineesBatch?.batchCode ?? viewTraineesBatch?.name}</DialogTitle><DialogContent><TableContainer sx={{ mt: 1, maxHeight: 500, border: '1px solid #e3ebf3', borderRadius: 1 }}><Table size="small" stickyHeader><TableHead><TableRow><TableCell>Trainee</TableCell><TableCell>Trainee ID</TableCell><TableCell>Email / Mobile</TableCell><TableCell>School</TableCell><TableCell>Registration Status</TableCell></TableRow></TableHead><TableBody>{registrations.filter(row => viewTraineesBatch && batchMatchesRecord(viewTraineesBatch, row) && activeRegistration(row)).map((row, index) => <TableRow key={clean(row.id) || index}><TableCell>{clean(row.traineeName ?? row.name) || 'Trainee'}</TableCell><TableCell>{clean(row.traineeId ?? row.userId) || '—'}</TableCell><TableCell>{clean(row.email) || '—'}<Typography variant="caption" display="block" color="text.secondary">{clean(row.phone) || '—'}</Typography></TableCell><TableCell>{clean(row.schoolName) || '—'}</TableCell><TableCell><Chip size="small" label={clean(row.status ?? row.registrationStatus) || 'Registered'} color={['approved', 'confirmed'].includes(clean(row.status ?? row.registrationStatus).toLowerCase()) ? 'success' : 'default'}/></TableCell></TableRow>)}</TableBody></Table>{!registrations.some(row => viewTraineesBatch && batchMatchesRecord(viewTraineesBatch, row) && activeRegistration(row)) && <Typography color="text.secondary" align="center" sx={{ py: 4 }}>No trainees are assigned to this batch yet.</Typography>}</TableContainer></DialogContent><DialogActions><Button onClick={() => setViewTraineesBatch(null)}>Close</Button></DialogActions></Dialog><Dialog open={Boolean(selectedBatch)} onClose={() => { setSelectedBatch(null); setPreview([]); setError(''); }} maxWidth="md" fullWidth><DialogTitle>Upload trainees · {selectedBatch?.batchCode ?? selectedBatch?.name}</DialogTitle><DialogContent><Stack spacing={1.5} sx={{ pt: 1 }}><Typography variant="body2" color="text.secondary">{selectedBatch?.projectName ?? 'Project'} · {selectedBatch?.planName ?? selectedBatch?.trainingPlanCode ?? 'Training plan'} · {formatDate(selectedBatch?.trainingStartDate)}</Typography><Button variant="contained" component="label" sx={{ alignSelf: 'flex-start', textTransform: 'none' }}>Choose completed Excel file<input hidden type="file" accept=".xlsx,.xlsm" onChange={event => void selectFile(event)}/></Button>{fileName && <Typography variant="body2">Selected: {fileName}</Typography>}{error && <Alert severity="error">{error}</Alert>}{preview.length > 0 && <><Alert severity="info">{preview.filter(row => !row.errors.length).length} ready · {preview.filter(row => row.errors.length).length} with issues. Only ready rows will be imported.</Alert><TableContainer sx={{ maxHeight: 350, border: '1px solid #e3ebf3', borderRadius: 1 }}><Table size="small" stickyHeader><TableHead><TableRow><TableCell>Excel row</TableCell><TableCell>Trainee</TableCell><TableCell>Mobile</TableCell><TableCell>School</TableCell><TableCell>Status</TableCell><TableCell>Issue</TableCell></TableRow></TableHead><TableBody>{preview.map(row => <TableRow key={row.rowNumber}><TableCell>{row.rowNumber}</TableCell><TableCell>{row.values.Teacher_Name || '—'}</TableCell><TableCell>{row.values.Mobile_Number || '—'}</TableCell><TableCell>{row.values.School_Name || '—'}</TableCell><TableCell><Chip size="small" label={row.errors.length ? 'Needs correction' : 'Ready'} color={row.errors.length ? 'error' : 'success'}/></TableCell><TableCell>{row.errors.join('; ') || '—'}</TableCell></TableRow>)}</TableBody></Table></TableContainer></>}</Stack></DialogContent><DialogActions><Button onClick={() => setSelectedBatch(null)}>Close</Button><Button variant="contained" disabled={!preview.some(row => !row.errors.length)} onClick={importRows}>Import ready trainees</Button></DialogActions></Dialog></Box>;
}
