import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Paper, Popover, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { getSession } from '../auth';
import { businessToday, trainerProfiles } from '../trainerStore';
import { ReportFilterPanel, type FilterSpec, type ReportFilters } from '../reports/ReportComponents';
import { formatDate } from '../dateFormat';
import { phaseNames } from '../data/reportData';
import { kgbvSchools } from '../data/kgbvSchools';
import { useDispatch, useSelector } from 'react-redux';
import { setPhase, type RootState } from '../store';
import { batchIdentifiers } from '../batchCodes';
import { deleteEvidenceFiles, getEvidenceFile, saveEvidenceFile } from '../evidenceFileStore';

const EVIDENCE_KEY = 'teacher-training-trainer-evidence';
const BATCHES_KEY = 'teacher-training-batch-plan-uses';
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const EVIDENCE_TAGS = ['Teacher Testimonial Video', 'Training Picture', 'Teacher Attendance'];
type Evidence = { id: string; projectName?: string; trainer: string; trainerUserId: string; batch: string; date: string; startDate?: string; trainingPlan?: string; state?: string; district?: string; block?: string; cluster?: string; schoolUdise?: string; school?: string; phase?: string; notes: string; reviewNote?: string; submittedBy: string; submittedAt: string; status: 'Pending' | 'Approved' | 'Rejected'; reviewedBy?: string; reviewedAt?: string; files: { name: string; type: string; size: number; data: string; storageId?: string; tag?: string; uploadedAt?: string }[] };
type Batch = { id: string; batchCode?: string; name?: string; trainerName?: string; trainerCode?: string; trainingStartDate?: string; trainingPlanName?: string; trainingPlanCode?: string; state?: string; district?: string; block?: string; cluster?: string; location?: string; schoolUdiseVenue?: string; schoolName?: string; projectId?: string; phase?: string; phaseName?: string; phaseId?: string; status?: string; trainingEndAuto?: string; trainingDates?: string[]; trainingDuration?: number; trainingDurationUnit?: 'Training Days' | 'Calendar Days'; weeklyOffDays?: number[] };
type Project = { id: string; name?: string; phases?: { id: string; sequence?: number; name: string }[] };
function scheduledBatchEndDate(batch: Batch) {
  if (batch.trainingDates?.length) return [...batch.trainingDates].map(value => value.slice(0, 10)).sort().at(-1) || '';
  if (batch.trainingEndAuto) return batch.trainingEndAuto.slice(0, 10);
  if (!batch.trainingStartDate) return '';
  const date = new Date(`${batch.trainingStartDate}T12:00:00`);
  const duration = Math.max(1, Number(batch.trainingDuration) || 1);
  if (batch.trainingDurationUnit === 'Calendar Days') date.setDate(date.getDate() + duration - 1);
  else {
    const daysOff = batch.weeklyOffDays ?? [0, 6];
    let days = 0;
    while (days < duration) {
      if (!daysOff.includes(date.getDay())) days++;
      if (days < duration) date.setDate(date.getDate() + 1);
    }
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
type EvidenceApiRecord = Omit<Evidence, 'files'> & { files: Array<Evidence['files'][number] & { assetPath?: string }> };
const batchKey = (batch: Batch) => (batch.batchCode || batch.name || batch.id).trim().toLowerCase();
const evidenceCode = (value: string) => value.trim().split(/\s+/)[0].toLowerCase();
const matchesBatch = (value: string, batch: Batch) => evidenceCode(value) === batchKey(batch);
function EvidenceFolderIcon() { return <svg width="48" height="42" viewBox="0 0 48 42" fill="none" aria-hidden="true"><path d="M4 8a4 4 0 0 1 4-4h10l5 6h17a4 4 0 0 1 4 4v8H17a5 5 0 0 0-4.7 3.3L7 39a4 4 0 0 1-3-3.8V8Z" fill="#17365d"/><path d="M17 20h27l-6.2 17a4 4 0 0 1-3.8 2.7H7l5.3-16.4A5 5 0 0 1 17 20Z" fill="#17365d"/></svg>; }
function EvidenceUploadIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
function EvidenceActionIcon({ type }: { type: 'preview' | 'download' }) { return type === 'preview' ? <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" strokeWidth="1.8"/><circle cx="12" cy="12" r="2.7" stroke="currentColor" strokeWidth="1.8"/></svg> : <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function read<T>(key: string): T[] { try { const value = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
function formatSize(bytes: number) { return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`; }
function formatUploadDate(value: Date | string | number) { const date = new Date(value); if (Number.isNaN(date.getTime())) return '—'; const day = String(date.getDate()).padStart(2, '0'); const month = date.toLocaleDateString('en', { month: 'short' }); return `${day}-${month}-${date.getFullYear()}`; }
function renumberFileTags(tags: string[]) { const counts = new Map<string, number>(); return tags.map(tag => { const category = EVIDENCE_TAGS.find(option => tag === option || tag.startsWith(`${option} `)); if (!category) return tag; const next = (counts.get(category) ?? 0) + 1; counts.set(category, next); return `${category} ${next}`; }); }
function FilterBreadcrumb({ values, labels }: { values: Record<string, string>; labels: Record<string, string> }) {
  const active = Object.entries(values).filter(([, value]) => Boolean(value));
  if (!active.length) return null;
  return <div className="selected-filter-summary trainer-evidence-active-filters" aria-label="Selected filters"><strong>Selected Filters:</strong>{active.map(([key, value], index) => <span className="trainer-evidence-filter-crumb" key={key}>{index > 0 && <span className="trainer-evidence-filter-separator" aria-hidden="true">›</span>}<span className="selected-filter-chip">{labels[key] || key}: {value}</span></span>)}</div>;
}

export default function TrainerEvidence() {
  const session = getSession();
  const isTrainer = session?.role === 'trainer';
  const isTrainee = session?.role === 'trainee';
  const isReviewer = !isTrainer && !isTrainee;
  const canAddEvidence = isTrainer || ['schoolnet-super-admin', 'schoolnet-project-admin'].includes(session?.role ?? '');
  const dispatch = useDispatch();
  const { selectedPhase, audience } = useSelector((state: RootState) => state.dashboard);
  const dashboardPhaseNames = audience === 'Student' ? ['Cyber Safety and Digital Responsibility', 'Digital Creativity', 'AI Awareness'] : phaseNames;
  const phaseDropdown = <div className="selected-filter-summary trainer-evidence-filter-summary"><strong>Phase</strong><select aria-label="Dashboard phase" value={selectedPhase ?? ''} onChange={event => dispatch(setPhase(event.target.value ? Number(event.target.value) : null))}><option value="">All phases</option>{dashboardPhaseNames.map((name, index) => <option value={index + 1} key={name}>{index + 1}: {name}</option>)}</select></div>;
  const ernetLogin = session?.role === 'sponsor-admin';
  const showStandalonePhaseFilter = session?.userId.toLowerCase() === 'demo1';
  const trainers = useMemo(() => trainerProfiles(), []);
  const ownTrainer = trainers.find(item => item.userId?.toLowerCase() === session?.userId.toLowerCase());
  const batches = useMemo(() => {
    const stored = read<Batch>(BATCHES_KEY);
    const today = businessToday();
    let changed = false;
    const updated = stored.map(item => {
      const endDate = scheduledBatchEndDate(item);
      if (endDate && endDate <= today && item.status?.toLowerCase() !== 'completed') { changed = true; return { ...item, status: 'Completed' }; }
      return item;
    });
    if (changed) localStorage.setItem(BATCHES_KEY, JSON.stringify(updated));
    return updated;
  }, []);
  const traineeRegistrations = useMemo(() => read<Record<string, unknown>>('teacher-training-registrations'), []);
  const traineeBatchReferences = useMemo(() => {
    const userId = session?.userId.toLowerCase();
    const ownRegistrations = traineeRegistrations.filter(row => [row.userId, row.traineeId, row.participantId, row.studentId].some(value => String(value ?? '').toLowerCase() === userId));
    return new Set(ownRegistrations.flatMap(row => [row.batchId, row.batchCode, row.batchUniqueId].map(value => String(value ?? '').trim().toLowerCase()).filter(Boolean)));
  }, [session?.userId, traineeRegistrations]);
  const traineeBatches = batches.filter(item => batchIdentifiers(item).some(reference => traineeBatchReferences.has(reference.toLowerCase())));
  const projects = useMemo(() => read<Project>('teacher-training-projects'), []);
  const [records, setRecords] = useState<Evidence[]>(() => read<Evidence>(EVIDENCE_KEY).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
  const [apiRecords, setApiRecords] = useState<Evidence[]>([]);
  const [folderLevel, setFolderLevel] = useState<'projects' | 'batches' | 'files'>('projects');
  const [folderView, setFolderView] = useState<'grid' | 'list'>('grid');
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [folderFilters, setFolderFilters] = useState({ project: '', phase: '', state: '', district: '', block: '', school: '', batch: '', fromDate: '', toDate: '' });
  const [folderFilterAnchor, setFolderFilterAnchor] = useState<HTMLElement | null>(null);
  const [previewFile, setPreviewFile] = useState<Evidence['files'][number] | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTag, setUploadTag] = useState('');
  const [fileTags, setFileTags] = useState<string[]>([]);
  const [uploadProject, setUploadProject] = useState('');
  const [uploadState, setUploadState] = useState('');
  const [uploadPhase, setUploadPhase] = useState('');
  const [uploadFromDate, setUploadFromDate] = useState('');
  const [uploadToDate, setUploadToDate] = useState('');
  const [uploadDistrict, setUploadDistrict] = useState('');
  const [uploadBlock, setUploadBlock] = useState('');
  const [uploadCluster, setUploadCluster] = useState('');
  const [uploadSchool, setUploadSchool] = useState('');
  const [uploadUdise, setUploadUdise] = useState('');
  const [trainer, setTrainer] = useState(ownTrainer?.name ?? session?.userId ?? '');
  const [batch, setBatch] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [isFileDragging, setIsFileDragging] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filters, setFilters] = useState({ plan: '', batch: '', state: '', district: '', block: '', school: '', trainer: '', fromDate: '', toDate: '', status: '' });
  const folderFilterBreadcrumb = <FilterBreadcrumb values={folderFilters} labels={{ project: 'Project', phase: 'Phase', state: 'State', district: 'District', block: 'Block', school: 'School', batch: 'Batch', fromDate: 'From Start Date', toDate: 'To Start Date' }} />;
  const evidenceFilterBreadcrumb = <FilterBreadcrumb values={filters} labels={{ plan: 'Training Plan', batch: 'Batch', state: 'State', district: 'District', block: 'Block', school: 'School', trainer: 'Trainer', fromDate: 'From Start Date', toDate: 'To Start Date', status: 'Status' }} />;
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const [rejectingRecord, setRejectingRecord] = useState<Evidence | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  useEffect(() => { let active = true; fetch(`${import.meta.env.BASE_URL}api/trainer-evidence.json`).then(response => { if (!response.ok) throw new Error(`Training Evidence API returned ${response.status}`); return response.json() as Promise<{ items?: EvidenceApiRecord[] }>; }).then(payload => { if (active) setApiRecords((payload.items || []).map(item => ({ ...item, files: item.files.map(file => ({ ...file, data: file.data || (file.assetPath ? `${import.meta.env.BASE_URL}${file.assetPath.replace(/^\//, '')}` : '') })) }))); }).catch(error => console.error('Could not load Training Evidence API response.', error)); return () => { active = false; }; }, []);
  const allRecords = useMemo(() => [...records, ...apiRecords].filter((item, index, all) => all.findIndex(candidate => candidate.id === item.id) === index), [apiRecords, records]);
  const visibleRecords = isTrainee
    ? allRecords.filter(row => traineeBatches.some(batch => matchesBatch(row.batch, batch)))
    : isTrainer ? allRecords.filter(row => row.trainerUserId?.toLowerCase() === session?.userId.toLowerCase()) : allRecords;
  const linkedBatchForEvidence = (row: Evidence) => batches.find(item => matchesBatch(row.batch, item));
  const evidenceProjectName = (row: Evidence) => { const linked = linkedBatchForEvidence(row); return row.projectName || projects.find(project => project.id === linked?.projectId)?.name || linked?.trainingPlanName || row.trainingPlan || 'Training Project'; };
  const projectGroups = useMemo(() => {
    const grouped: Record<string, Batch[]> = {};
    const add = (name: string, item: Batch) => {
      const key = Object.keys(grouped).find(value => value.trim().toLowerCase() === name.trim().toLowerCase()) || name;
      const list = grouped[key] || (grouped[key] = []);
      if (!list.some(existing => batchKey(existing) === batchKey(item))) list.push(item);
    };
    batches.filter(item => isTrainee
      ? traineeBatches.some(registeredBatch => registeredBatch.id === item.id)
      : !isTrainer || !item.trainerCode || item.trainerCode.toLowerCase() === session?.userId.toLowerCase() || item.trainerName === ownTrainer?.name).forEach(item => {
      const name = projects.find(project => project.id === item.projectId)?.name || item.trainingPlanName || 'Training Project';
      add(name, item);
    });
    visibleRecords.forEach((row, index) => {
      const code = evidenceCode(row.batch);
      const known = batches.find(item => matchesBatch(row.batch, item));
      const name = evidenceProjectName(row);
      add(name, known || { id: `evidence-${row.id}-${index}`, batchCode: code, trainerName: row.trainer, trainingPlanName: row.trainingPlan, phase: row.phase });
    });
    return grouped;
  }, [batches, isTrainer, isTrainee, ownTrainer?.name, projects, session?.userId, traineeBatches, visibleRecords]);
  const activeBatches = projectGroups[selectedProject] || [];
  const scopedBatches = isTrainee ? traineeBatches : batches;
  const uniqueValues = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const uploadLocation = (item: Batch) => {
    const schoolRecord = kgbvSchools.find(school => school.udise === item.schoolUdiseVenue || school.school === item.schoolName || school.school === item.location);
    return { state: item.state || schoolRecord?.state || '', district: item.district || schoolRecord?.district || '', block: item.block || schoolRecord?.block || '', school: item.schoolName || schoolRecord?.school || item.location || '' };
  };
  const uploadProjectRecord = projects.find(item => item.name === uploadProject);
  const uploadProjectPhases = uploadProjectRecord?.phases ?? [];
  const uploadProjectOptions = Object.keys(projectGroups).filter(name => !folderFilters.project || name === folderFilters.project);
  const uploadDateRangeError = Boolean(uploadFromDate && uploadToDate && uploadToDate < uploadFromDate);
  const uploadPhaseMatches = (item: Batch) => { const phaseName = uploadProjectPhases.find(phase => phase.id === uploadPhase)?.name; return !uploadPhase || item.phaseId === uploadPhase || item.phaseName === phaseName || item.phase === uploadPhase || item.phase === phaseName; };
  const uploadProjectBatches = (projectGroups[uploadProject] || []).filter(item => {
    const location = uploadLocation(item);
    const phaseIndex = uploadProjectPhases.findIndex(phase => phase.id === item.phaseId);
    const phase = uploadProjectPhases[phaseIndex];
    const phaseNumber = phase ? Number(phase.sequence) || phaseIndex + 1 : Number((item.phaseName || item.phase || '').match(/\d+/)?.[0] || 0);
    const end = scheduledBatchEndDate(item);
    const completed = (item.status || '').toLowerCase() === 'completed';
    return !uploadDateRangeError && completed && Boolean(end) && uploadPhaseMatches(item) && (!uploadFromDate || end >= uploadFromDate) && (!uploadToDate || end <= uploadToDate) && (!folderFilters.project || uploadProject === folderFilters.project) && (!folderFilters.phase || phaseNumber === Number(folderFilters.phase)) && (!folderFilters.state || location.state === folderFilters.state) && (!folderFilters.district || location.district === folderFilters.district) && (!folderFilters.block || location.block === folderFilters.block) && (!folderFilters.school || location.school === folderFilters.school) && (!folderFilters.batch || (item.batchCode || item.name || item.id) === folderFilters.batch) && (!folderFilters.fromDate || end >= folderFilters.fromDate) && (!folderFilters.toDate || end <= folderFilters.toDate);
  });
  const uploadStates = uniqueValues(uploadProjectBatches.map(item => uploadLocation(item).state));
  const uploadDistricts = uniqueValues(uploadProjectBatches.filter(item => uploadLocation(item).state === uploadState).map(item => uploadLocation(item).district));
  const uploadBlocks = uniqueValues(uploadProjectBatches.filter(item => { const location = uploadLocation(item); return location.state === uploadState && location.district === uploadDistrict; }).map(item => uploadLocation(item).block));
  const uploadSchools = uniqueValues(uploadProjectBatches.filter(item => { const location = uploadLocation(item); return location.state === uploadState && location.district === uploadDistrict && location.block === uploadBlock; }).map(item => uploadLocation(item).school));
  const uploadBatches = uploadProjectBatches.filter(item => { const location = uploadLocation(item); return (!uploadState || location.state === uploadState) && (!uploadDistrict || location.district === uploadDistrict) && (!uploadBlock || location.block === uploadBlock) && (!uploadSchool || location.school === uploadSchool) && (!uploadUdise || item.schoolUdiseVenue === uploadUdise) && (!uploadPhase || item.phaseId === uploadPhase || item.phaseName === uploadProjectPhases.find(phase => phase.id === uploadPhase)?.name || item.phase === uploadPhase); });
  const openUploadPage = () => { setError(''); setSuccess(''); setFiles([]); setFileTags([]); setUploadTag(''); setBatch(''); setUploadPhase(''); setUploadFromDate(''); setUploadToDate(''); setUploadState(''); setUploadDistrict(''); setUploadBlock(''); setUploadCluster(''); setUploadSchool(''); setUploadUdise(''); setUploadProject(folderLevel === 'batches' || folderLevel === 'files' ? selectedProject : ''); setUploadOpen(true); };
  const selectedBatch = activeBatches.find(item => item.id === selectedBatchId);
  const selectedBatchCode = selectedBatch?.batchCode || selectedBatch?.name || selectedBatch?.id || '';
  const batchFiles = visibleRecords.flatMap(row => selectedBatch && matchesBatch(row.batch, selectedBatch) && evidenceProjectName(row).trim().toLowerCase() === selectedProject.trim().toLowerCase() ? row.files.map((file, index) => ({ ...file, key: `${row.id}-${index}`, uploadedAt: file.uploadedAt || row.submittedAt })) : []);
  const shownBatchFiles = batchFiles;
  const folderFilterBatchOptions = uniqueValues(scopedBatches.filter(item => (!folderFilters.fromDate || (item.trainingStartDate || '') >= folderFilters.fromDate) && (!folderFilters.toDate || (item.trainingStartDate || '') <= folderFilters.toDate)).map(item => item.batchCode || item.name || item.id));
  const folderFilterFields: FilterSpec[] = [
    { key: 'project', label: 'Project', type: 'select', placeholder: 'All Projects', options: Object.keys(projectGroups).map(value => ({ label: value, value })) },
    ...(!showStandalonePhaseFilter ? [{ key: 'phase', label: 'Phase', type: 'select' as const, placeholder: 'All Phases', options: phaseNames.map((value, index) => ({ label: `${index + 1}: ${value}`, value: String(index + 1) })) }] : []),
    { key: 'state', label: 'State', type: 'select', placeholder: 'All States', options: [...new Set(scopedBatches.map(item => item.state || '').filter(Boolean))].map(value => ({ label: value, value })) },
    { key: 'district', label: 'District', type: 'select', placeholder: folderFilters.state ? 'All Districts' : 'Select a state first', disabled: !folderFilters.state, options: [...new Set(batches.filter(item => item.state === folderFilters.state).map(item => item.district || '').filter(Boolean))].sort().map(value => ({ label: value, value })) },
    { key: 'block', label: 'Block', type: 'select', placeholder: folderFilters.district ? 'All Blocks' : 'Select a district first', disabled: !folderFilters.district, options: [...new Set(batches.filter(item => item.state === folderFilters.state && item.district === folderFilters.district).map(item => item.block || '').filter(Boolean))].sort().map(value => ({ label: value, value })) },
    { key: 'school', label: 'School', type: 'select', placeholder: folderFilters.block ? 'All Schools' : 'Select a block first', disabled: !folderFilters.block, options: [...new Set(batches.filter(item => item.state === folderFilters.state && item.district === folderFilters.district && item.block === folderFilters.block).map(item => item.schoolName || item.location || '').filter(Boolean))].sort().map(value => ({ label: value, value })) },
    { key: 'fromDate', label: 'From Start Date', type: 'date' },
    { key: 'toDate', label: 'To Start Date', type: 'date' },
    { key: 'batch', label: 'Batch', type: 'select', placeholder: 'All Batches', options: folderFilterBatchOptions.map(value => ({ label: value, value })) },
  ];
  const batchPhaseNumber = (batch: Batch | undefined, evidencePhase = '') => {
    const project = projects.find(item => item.id === batch?.projectId);
    const projectPhase = project?.phases?.find(item => item.id === batch?.phaseId);
    if (projectPhase) return Number(projectPhase.sequence) || (project?.phases?.indexOf(projectPhase) ?? -1) + 1;
    const phaseText = evidencePhase || batch?.phaseName || batch?.phase || '';
    const match = phaseText.match(/\d+/);
    const nameIndex = phaseNames.findIndex(name => name.toLowerCase() === phaseText.toLowerCase());
    return match ? Number(match[0]) : nameIndex >= 0 ? nameIndex + 1 : 0;
  };
  const options = (key: 'trainingPlan' | 'batch' | 'state' | 'district' | 'block' | 'phase' | 'trainer') => [...new Set(records.map(row => row[key]).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b));
  const schoolOptions = [...new Set(visibleRecords.map(row => { const linked = batches.find(item => row.batch.startsWith(item.batchCode || item.id)); return linked?.schoolName || linked?.location || ''; }).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const filteredRecords = visibleRecords.filter(row => {
    const linkedBatch = batches.find(item => row.batch.startsWith(item.batchCode || item.id));
    const phaseMatches = !ernetLogin || !selectedPhase || batchPhaseNumber(linkedBatch, row.phase) === selectedPhase;
    const school = linkedBatch?.schoolName || linkedBatch?.location || '';
    const matches = phaseMatches && (!filters.plan || row.trainingPlan === filters.plan) && (!filters.batch || row.batch === filters.batch) && (!filters.state || row.state === filters.state) && (!filters.district || row.district === filters.district) && (!filters.block || row.block === filters.block) && (!filters.school || school === filters.school) && (!filters.trainer || row.trainer === filters.trainer) && (!filters.status || row.status === filters.status);
    const startDate = row.startDate || row.date;
    return matches && (!filters.fromDate || startDate >= filters.fromDate) && (!filters.toDate || startDate <= filters.toDate);
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(''); setSuccess('');
    if (uploadDateRangeError) { setError('To Batch End Date must be on or after From Batch End Date.'); return; }
    if (!uploadProject || !uploadPhase || !uploadFromDate || !uploadToDate || !batch) { setError('Select a project, project phase, date range, and batch.'); return; }
    if (!uploadTag) { setError('Select a tag before adding resources.'); return; }
    if (!files.length) { setError('Choose at least one evidence file.'); return; }
    if (files.some(file => file.size > MAX_FILE_SIZE)) { setError('The file is too large.'); return; }
    const storedFileIds: string[] = [];
    try {
      const uploadedAt = new Date().toISOString();
      const attachments = await Promise.all(files.map(async (file, index) => {
        const storageId = crypto.randomUUID();
        await saveEvidenceFile(storageId, file);
        storedFileIds.push(storageId);
        return { name: file.name, type: file.type || 'application/octet-stream', size: file.size, data: '', storageId, tag: fileTags[index] || uploadTag, uploadedAt };
      }));
      const selectedBatch = batches.find(item => item.id === batch);
      const projectName = uploadProject || projects.find(project => project.id === selectedBatch?.projectId)?.name || selectedBatch?.trainingPlanName || '';
      const projectPhase = uploadProjectPhases.find(item => item.id === uploadPhase);
      const row: Evidence = { id: crypto.randomUUID(), projectName, trainer, trainerUserId: isTrainer ? session?.userId ?? '' : trainers.find(item => item.name === trainer)?.userId ?? session?.userId ?? trainer, batch: selectedBatch ? `${selectedBatch.batchCode || selectedBatch.name || selectedBatch.id} | ${selectedBatch.trainingPlanName || 'Training'}` : 'Other / not listed', date, startDate: selectedBatch?.trainingStartDate || date, trainingPlan: selectedBatch?.trainingPlanName || selectedBatch?.trainingPlanCode || '', state: uploadState, district: uploadDistrict, block: uploadBlock, cluster: uploadCluster.trim() || undefined, schoolUdise: uploadUdise, school: uploadSchool, phase: projectPhase?.name || selectedBatch?.phaseName || selectedBatch?.phase || selectedBatch?.phaseId || '', notes: notes.trim(), submittedBy: session?.userId ?? 'Trainer', submittedAt: uploadedAt, status: 'Pending', files: attachments };
      const localExisting = selectedBatch && records.find(item => matchesBatch(item.batch, selectedBatch) && evidenceProjectName(item).trim().toLowerCase() === projectName.trim().toLowerCase());
      const apiExisting = selectedBatch && !localExisting && apiRecords.find(item => matchesBatch(item.batch, selectedBatch) && evidenceProjectName(item).trim().toLowerCase() === projectName.trim().toLowerCase());
      const normalizeFile = async (file: Evidence['files'][number]) => {
        if (file.storageId || !file.data.startsWith('data:')) return file;
        const storageId = crypto.randomUUID();
        await saveEvidenceFile(storageId, await (await fetch(file.data)).blob());
        storedFileIds.push(storageId);
        return { ...file, data: '', storageId };
      };
      const normalizedRecords = await Promise.all(records.map(async record => ({ ...record, files: await Promise.all(record.files.map(normalizeFile)) })));
      const existing = localExisting ? normalizedRecords.find(item => item.id === localExisting.id) : apiExisting ? { ...apiExisting, files: await Promise.all(apiExisting.files.map(normalizeFile)) } : undefined;
      const saved = existing ? { ...existing, ...row, id: existing.id, files: [...existing.files, ...attachments], notes: [existing.notes, notes.trim()].filter(Boolean).join('\n'), status: 'Pending' as const, submittedAt: uploadedAt, reviewedBy: undefined, reviewedAt: undefined, reviewNote: undefined } : row;
      const next = existing ? [saved, ...normalizedRecords.filter(item => item.id !== existing.id)] : [row, ...normalizedRecords]; localStorage.setItem(EVIDENCE_KEY, JSON.stringify(next)); setRecords(next); setFiles([]); setFileTags([]); setNotes(''); setSuccess('Training evidence uploaded successfully.');
      storedFileIds.length = 0;
      const input = document.getElementById('trainer-evidence-files') as HTMLInputElement | null; if (input) input.value = '';
    } catch (reason) { await deleteEvidenceFiles(storedFileIds).catch(() => undefined); setError(reason instanceof Error ? reason.message : 'Could not save the evidence files.'); }
  }
  async function download(file: Evidence['files'][number]) {
    try {
      let url = file.data;
      if (file.storageId) {
        const blob = await getEvidenceFile(file.storageId);
        if (!blob) throw new Error('Stored evidence file was not found.');
        url = URL.createObjectURL(blob);
      }
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = file.name; anchor.click();
      if (file.storageId) window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch { setError(`Could not download ${file.name}.`); }
  }
  async function previewEvidenceFile(file: Evidence['files'][number]) {
    try {
      const blob = file.storageId ? await getEvidenceFile(file.storageId) : undefined;
      if (file.storageId && !blob) throw new Error(`Could not load ${file.name}.`);
      setPreviewFile({ ...file, data: blob ? URL.createObjectURL(blob) : file.data });
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not preview this resource.'); }
  }
  async function previewUpload(file: File) {
    try {
      const data = URL.createObjectURL(file);
      setPreviewFile({ name: file.name, type: file.type || 'application/octet-stream', size: file.size, data });
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not preview this resource.'); }
  }
  function closePreview() { if (previewFile?.data?.startsWith('blob:')) URL.revokeObjectURL(previewFile.data); setPreviewFile(null); }
  function review(row: Evidence, status: 'Approved' | 'Rejected') {
    const next = records.map(item => item.id === row.id ? { ...item, status, reviewedBy: session?.userId ?? 'Admin', reviewedAt: new Date().toISOString() } : item);
    localStorage.setItem(EVIDENCE_KEY, JSON.stringify(next)); setRecords(next);
  }
  function rejectEvidence() {
    if (!rejectingRecord || !rejectReason.trim()) return;
    const reason = rejectReason.trim();
    const next = records.map(item => item.id === rejectingRecord.id ? { ...item, status: 'Rejected' as const, reviewedBy: session?.userId ?? 'Admin', reviewedAt: new Date().toISOString(), reviewNote: reason, notes: [item.notes, `Rejection reason: ${reason}`].filter(Boolean).join('\n') } : item);
    localStorage.setItem(EVIDENCE_KEY, JSON.stringify(next)); setRecords(next); setRejectingRecord(null); setRejectReason('');
  }
  const filterFields: FilterSpec[] = [
    { key: 'plan', label: 'Training Plan', type: 'select', placeholder: 'All Training Plans', options: options('trainingPlan').map(value => ({ label: value, value })) },
    { key: 'batch', label: 'Batch', type: 'select', placeholder: 'All Batches', options: options('batch').map(value => ({ label: value, value })) },
    { key: 'state', label: 'State', type: 'select', placeholder: 'All States', options: options('state').map(value => ({ label: value, value })) },
    { key: 'district', label: 'District', type: 'select', placeholder: 'All Districts', options: options('district').map(value => ({ label: value, value })) },
    { key: 'block', label: 'Block', type: 'select', placeholder: 'All Blocks', options: options('block').map(value => ({ label: value, value })) },
    { key: 'school', label: 'School', type: 'select', placeholder: 'All Schools', options: schoolOptions.map(value => ({ label: value, value })) },
    { key: 'trainer', label: 'Trainer Name', type: 'select', placeholder: 'All Trainers', options: options('trainer').map(value => ({ label: value, value })) },
    { key: 'fromDate', label: 'From Start Date', type: 'date' },
    { key: 'toDate', label: 'To Start Date', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', placeholder: 'All Statuses', options: ['Pending', 'Approved', 'Rejected'].map(value => ({ label: value, value })) },
  ];
  const changeEvidenceFilter = (key: string, value: string) => setFilters(previous => ({ ...previous, [key]: value }));

  const changeFolderFilter = (key: string, value: string) => setFolderFilters(previous => ({ ...previous, [key]: value, ...(key === 'project' || key === 'fromDate' || key === 'toDate' ? { batch: '' } : {}), ...(key === 'state' ? { district: '', block: '', school: '', batch: '' } : {}), ...(key === 'district' ? { block: '', school: '', batch: '' } : {}), ...(key === 'block' ? { school: '', batch: '' } : {}) }));
  const resetFolderFilters = () => setFolderFilters({ project: '', phase: '', state: '', district: '', block: '', school: '', batch: '', fromDate: '', toDate: '' });
  const effectiveFolderPhase = folderFilters.phase || (showStandalonePhaseFilter && selectedPhase ? String(selectedPhase) : '');
  const matchesFolderPhase = (item: Batch) => !effectiveFolderPhase || batchPhaseNumber(item) === Number(effectiveFolderPhase);
  const folderProjectEntries = Object.entries(projectGroups).filter(([name, items]) => (!folderFilters.project || name === folderFilters.project) && (!effectiveFolderPhase || items.some(matchesFolderPhase)));
  const filteredActiveBatches = activeBatches.filter(item => matchesFolderPhase(item) && (!folderFilters.state || item.state === folderFilters.state) && (!folderFilters.district || item.district === folderFilters.district) && (!folderFilters.block || item.block === folderFilters.block) && (!folderFilters.school || (item.schoolName || item.location) === folderFilters.school) && (!folderFilters.batch || (item.batchCode || item.name || item.id) === folderFilters.batch) && (!folderFilters.fromDate || (item.trainingStartDate || '') >= folderFilters.fromDate) && (!folderFilters.toDate || (item.trainingStartDate || '') <= folderFilters.toDate));
  const folderGridContent = folderLevel === 'projects'
    ? <Box sx={{ p: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(6, minmax(0, 1fr))' }, gap: 1.5 }}>{folderProjectEntries.map(([name, items]) => <Button key={name} onClick={() => { setSelectedProject(name); setFolderLevel('batches'); }} sx={{ minHeight: 150, p: 2, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 1, textAlign: 'left', border: '1px solid #dce7f1', borderRadius: 2, color: '#173553', bgcolor: '#fff', textTransform: 'none' }}><EvidenceFolderIcon /><Box sx={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{name}<Typography component="span" sx={{ display: 'block', fontSize: 12, color: '#6a8097', mt: 0.35 }}>{items.length} batches</Typography></Box></Button>)}{!folderProjectEntries.length && <Typography color="text.secondary" sx={{ p: 2 }}>No projects found.</Typography>}</Box>
    : <Box sx={{ p: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(6, minmax(0, 1fr))' }, gap: 1.5 }}>{filteredActiveBatches.map(item => { const code = item.batchCode || item.name || item.id; const count = visibleRecords.filter(row => matchesBatch(row.batch, item)).reduce((sum, row) => sum + row.files.length, 0); return <Button key={item.id} onClick={() => { setSelectedBatchId(item.id); setFolderLevel('files'); }} sx={{ minHeight: 150, p: 2, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 1, textAlign: 'left', border: '1px solid #dce7f1', borderRadius: 2, color: '#173553', bgcolor: '#fff', textTransform: 'none' }}><EvidenceFolderIcon /><Box sx={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{code}<Typography component="span" sx={{ display: 'block', fontSize: 12, color: '#6a8097', mt: 0.35 }}>{count} files</Typography></Box></Button>; })}{!filteredActiveBatches.length && <Typography color="text.secondary" sx={{ p: 2 }}>No batches found.</Typography>}</Box>;
  const folderListContent = folderLevel === 'projects'
    ? <TableContainer sx={{ overflowX: 'auto' }}><Table size="small" sx={{ minWidth: 520 }}><TableHead><TableRow sx={{ bgcolor: '#f3f7fb' }}>{['Project', 'Batches'].map(label => <TableCell key={label} sx={{ fontWeight: 800 }}>{label}</TableCell>)}</TableRow></TableHead><TableBody>{folderProjectEntries.map(([name, items]) => <TableRow key={name} hover onClick={() => { setSelectedProject(name); setFolderLevel('batches'); }} sx={{ cursor: 'pointer' }}><TableCell sx={{ fontWeight: 700 }}>{name}</TableCell><TableCell>{items.length}</TableCell></TableRow>)}{!folderProjectEntries.length && <TableRow><TableCell colSpan={2} align="center" sx={{ py: 4, color: 'text.secondary' }}>No projects found.</TableCell></TableRow>}</TableBody></Table></TableContainer>
    : <TableContainer sx={{ overflowX: 'auto' }}><Table size="small" sx={{ minWidth: 850 }}><TableHead><TableRow sx={{ bgcolor: '#f3f7fb' }}>{['Batch ID', 'Training Plan', 'Venue', 'Training End Date', 'Files'].map(label => <TableCell key={label} sx={{ fontWeight: 800 }}>{label}</TableCell>)}</TableRow></TableHead><TableBody>{filteredActiveBatches.map(item => { const code = item.batchCode || item.name || item.id; const count = visibleRecords.filter(row => matchesBatch(row.batch, item)).reduce((sum, row) => sum + row.files.length, 0); return <TableRow key={item.id} hover onClick={() => { setSelectedBatchId(item.id); setFolderLevel('files'); }} sx={{ cursor: 'pointer' }}><TableCell sx={{ fontWeight: 700 }}>{code}</TableCell><TableCell>{item.trainingPlanName || item.trainingPlanCode || '-'}</TableCell><TableCell>{[item.schoolName || item.location, item.block, item.district, item.state].filter(Boolean).join(', ') || '-'}</TableCell><TableCell>{formatDate(scheduledBatchEndDate(item)) || '-'}</TableCell><TableCell>{count}</TableCell></TableRow>; })}{!filteredActiveBatches.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>No batches found.</TableCell></TableRow>}</TableBody></Table></TableContainer>;
  const fileGridContent = <Box sx={{ p: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, gap: 1.5 }}>{shownBatchFiles.map(file => <Paper key={file.key} elevation={0} sx={{ p: 1.5, border: '1px solid #dce7f1', borderRadius: 2, minWidth: 0 }}><Stack spacing={1}><Typography variant="subtitle2" fontWeight={750} sx={{ overflowWrap: 'anywhere' }}>{file.name}</Typography><Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap><Chip size="small" label={file.tag || 'Evidence'} /><Typography variant="caption" color="text.secondary">{file.name.split('.').pop()?.toUpperCase()}</Typography></Stack><Typography variant="caption" color="text.secondary">{file.uploadedAt ? new Date(file.uploadedAt).toLocaleString() : '-'}</Typography><Stack direction="row" spacing={0.5}><Button size="small" onClick={() => void previewEvidenceFile(file)} sx={{ textTransform: 'none' }}>View</Button><Button size="small" onClick={() => void download(file)} sx={{ textTransform: 'none' }}>Download</Button></Stack></Stack></Paper>)}{!shownBatchFiles.length && <Typography color="text.secondary" sx={{ p: 2 }}>No evidence files found in this batch.</Typography>}</Box>;
  const fileListContent = <TableContainer sx={{ overflowX: 'auto' }}><Table size="small" sx={{ minWidth: 760 }}><TableHead><TableRow sx={{ bgcolor: '#f3f7fb' }}>{['File Name', 'Tag', 'File Type', 'Uploaded On', 'Actions'].map(label => <TableCell key={label} sx={{ fontWeight: 800 }}>{label}</TableCell>)}</TableRow></TableHead><TableBody>{shownBatchFiles.map(file => <TableRow key={file.key} hover><TableCell sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{file.name}</TableCell><TableCell>{file.tag || '-'}</TableCell><TableCell>{file.name.split('.').pop()?.toUpperCase()}</TableCell><TableCell>{new Date(file.uploadedAt).toLocaleString()}</TableCell><TableCell><IconButton size="small" aria-label={`Preview ${file.name}`} title="Preview" onClick={() => void previewEvidenceFile(file)} sx={{ color: '#24527a', '&:hover': { bgcolor: '#edf5fc' } }}><EvidenceActionIcon type="preview" /></IconButton><IconButton size="small" aria-label={`Download ${file.name}`} title="Download" onClick={() => void download(file)} sx={{ color: '#24527a', '&:hover': { bgcolor: '#edf5fc' } }}><EvidenceActionIcon type="download" /></IconButton></TableCell></TableRow>)}{!shownBatchFiles.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>No evidence files found in this batch.</TableCell></TableRow>}</TableBody></Table></TableContainer>;
  const folderViewContent = folderLevel === 'files'
    ? folderView === 'grid' ? fileGridContent : fileListContent
    : folderView === 'grid' ? folderGridContent : folderListContent;


  if (session && uploadOpen && canAddEvidence) return <div className="app trainer-evidence-workspace"><Sidebar activePage={isTrainer ? 'Upload Documents' : 'Uploaded Documents'} /><main className="main" id="main-content"><Topbar title="Training Evidence" /><Box sx={{ p: { xs: 1, md: 2 }, mx: 'auto', width: '100%' }}><Stack spacing={2}><Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}><Button onClick={() => setUploadOpen(false)} sx={{ textTransform: 'none' }}>Back to Training Evidence</Button></Stack><Paper component="form" onSubmit={submit} elevation={0} sx={{ p: { xs: 1.5, md: 3 }, border: '1px solid #dce7f1', borderRadius: 2 }}><Typography variant="h5" fontWeight={750} sx={{ mb: 2 }}>Add Evidence</Typography><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, gap: 1.5 }}>
    <TextField select fullWidth label="Project" value={uploadProject} onChange={event => { setUploadProject(event.target.value); setUploadPhase(''); setUploadFromDate(''); setUploadToDate(''); setUploadState(''); setUploadDistrict(''); setUploadBlock(''); setUploadSchool(''); setUploadUdise(''); setBatch(''); }} required>{uploadProjectOptions.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}</TextField>
    <TextField select fullWidth label="Project Phase" value={uploadPhase} onChange={event => { setUploadPhase(event.target.value); setUploadState(''); setUploadDistrict(''); setUploadBlock(''); setUploadSchool(''); setUploadUdise(''); setBatch(''); }} required disabled={!uploadProject}>{uploadProjectPhases.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}</TextField>
    <TextField fullWidth type="date" label="From Batch End Date" value={uploadFromDate} onChange={event => { setUploadFromDate(event.target.value); setUploadState(''); setUploadDistrict(''); setUploadBlock(''); setUploadSchool(''); setUploadUdise(''); setBatch(''); }} required InputLabelProps={{ shrink: true }} disabled={!uploadPhase} inputProps={{ max: uploadToDate || undefined }} />
    <TextField fullWidth type="date" label="To Batch End Date" value={uploadToDate} onChange={event => { setUploadToDate(event.target.value); setUploadState(''); setUploadDistrict(''); setUploadBlock(''); setUploadSchool(''); setUploadUdise(''); setBatch(''); }} required error={uploadDateRangeError} helperText={uploadDateRangeError ? 'To Batch End Date must be on or after From Batch End Date.' : ''} InputLabelProps={{ shrink: true }} disabled={!uploadPhase} inputProps={{ min: uploadFromDate || undefined }} />
    <TextField select fullWidth label="State" value={uploadState} onChange={event => { setUploadState(event.target.value); setUploadDistrict(''); setUploadBlock(''); setUploadSchool(''); setUploadUdise(''); setBatch(''); }} disabled={!uploadProject || !uploadPhase || !uploadFromDate || !uploadToDate || uploadDateRangeError}>{uploadStates.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
    <TextField select fullWidth label="District" value={uploadDistrict} onChange={event => { setUploadDistrict(event.target.value); setUploadBlock(''); setUploadSchool(''); setUploadUdise(''); setBatch(''); }} disabled={!uploadState}>{uploadDistricts.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
    <TextField select fullWidth label="Block" value={uploadBlock} onChange={event => { setUploadBlock(event.target.value); setUploadSchool(''); setUploadUdise(''); setBatch(''); }} disabled={!uploadDistrict}>{uploadBlocks.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
    <TextField fullWidth label="Cluster (Optional)" value={uploadCluster} onChange={event => setUploadCluster(event.target.value)} />
    <TextField select fullWidth label="Venue/School Name" value={uploadSchool} onChange={event => { const schoolBatch = uploadProjectBatches.find(item => uploadLocation(item).school === event.target.value); const schoolRecord = kgbvSchools.find(item => item.state === uploadState && item.district === uploadDistrict && item.block === uploadBlock && item.school === event.target.value); setUploadSchool(event.target.value); setUploadUdise(schoolBatch?.schoolUdiseVenue || schoolRecord?.udise || ''); setBatch(''); }} disabled={!uploadProject || !uploadPhase || !uploadFromDate || !uploadToDate || uploadDateRangeError}>{uploadSchools.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
    <TextField fullWidth label="Venue/School UDISE Code" value={uploadUdise} InputProps={{ readOnly: true }} disabled={!uploadSchool} />
    <TextField select fullWidth label="Batch ID" value={batch} onChange={event => { setBatch(event.target.value); const selected = uploadBatches.find(item => item.id === event.target.value); if (selected?.trainingStartDate) setDate(selected.trainingStartDate); }} required disabled={!uploadProject || !uploadPhase || !uploadFromDate || !uploadToDate || uploadDateRangeError}>{uploadBatches.map(item => <MenuItem key={item.id} value={item.id}>{item.batchCode || item.name || item.id}</MenuItem>)}</TextField>
  </Box><Box sx={{ mt: 2, p: 2, border: '1px dashed #9eb6cc', borderRadius: 2, bgcolor: '#f8fbfe' }}><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'flex-start', sm: 'center' }}><TextField select required label="Tag" value={uploadTag} onChange={event => setUploadTag(event.target.value)} sx={{ minWidth: { xs: '100%', sm: 260 } }}>{EVIDENCE_TAGS.map(tag => <MenuItem key={tag} value={tag}>{tag}</MenuItem>)}</TextField><Button component="label" variant="outlined" disabled={!uploadTag} startIcon={<EvidenceUploadIcon />}>Add resource<input id="trainer-evidence-files" hidden multiple type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.webp,.mp4,.mov,.webm" onChange={event => { const addedFiles = Array.from(event.target.files ?? []); setFiles(current => [...current, ...addedFiles]); setFileTags(current => { const categoryCount = current.filter(tag => tag === uploadTag || tag.startsWith(`${uploadTag} `)).length; return [...current, ...addedFiles.map((_, index) => `${uploadTag} ${categoryCount + index + 1}`)]; }); setError(''); }} /></Button><Typography variant="caption" color="text.secondary">Documents, presentations, videos, photos, and scanned attendance sheets · </Typography></Stack>{files.length > 0 && <TableContainer sx={{ mt: 1, border: '1px solid #e3ebf3', borderRadius: 1.5, overflowX: 'auto' }}><Table size="small" sx={{ minWidth: 680 }}><TableHead><TableRow sx={{ bgcolor: '#f1f6fc' }}>{['File name', 'Tag', 'File type', 'File size', 'Uploaded on', 'Actions'].map(label => <TableCell key={label} sx={{ fontWeight: 750, whiteSpace: 'nowrap' }}>{label}</TableCell>)}</TableRow></TableHead><TableBody>{files.map((file, index) => <TableRow key={`${file.name}-${file.size}-${index}`} hover><TableCell sx={{ overflowWrap: 'anywhere' }}><Stack direction="row" alignItems="center" spacing={1}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 3h8l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.7"/><path d="M14 3v5h5M8 13h8m-8 4h6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg><span>{file.name}</span></Stack></TableCell><TableCell><Chip size="small" label={fileTags[index] || uploadTag} /></TableCell><TableCell>{file.name.split('.').pop()?.toUpperCase() || 'File'}</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{formatSize(file.size)}</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{formatUploadDate(new Date())}</TableCell><TableCell><Button size="small" onClick={() => void previewUpload(file)} startIcon={<EvidenceActionIcon type="preview" />} sx={{ textTransform: 'none' }}>View</Button><IconButton size="small" color="error" title="Remove resource" aria-label={`Remove ${file.name}`} onClick={() => { setFiles(current => current.filter((_, fileIndex) => fileIndex !== index)); setFileTags(current => renumberFileTags(current.filter((_, fileIndex) => fileIndex !== index))); }}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16m-10 4v7m4-7v7M6 7l1 14h10l1-14M9 7V4h6v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></IconButton></TableCell></TableRow>)}</TableBody></Table></TableContainer>}</Box>{error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}{success && <Alert severity="success" sx={{ mt: 2 }}>{success}</Alert>}<Stack direction="row" justifyContent="flex-end" spacing={1} sx={{ mt: 2 }}><Button variant="outlined" onClick={() => setUploadOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={!batch || !files.length}>Submit</Button></Stack></Paper></Stack></Box><Footer /></main><Dialog open={Boolean(previewFile)} onClose={closePreview} maxWidth="md" fullWidth><DialogTitle>{previewFile?.name}</DialogTitle><DialogContent>{previewFile?.type.startsWith('image/') ? <Box component="img" src={previewFile.data} alt={previewFile.name} sx={{ maxWidth: '100%', maxHeight: '70vh', display: 'block', mx: 'auto' }} /> : previewFile?.type === 'application/pdf' ? <Box component="iframe" src={previewFile.data} title={previewFile.name} sx={{ width: '100%', height: '70vh', border: 0 }} /> : previewFile?.type.startsWith('video/') ? <Box component="video" controls src={previewFile.data} sx={{ maxWidth: '100%', maxHeight: '70vh', display: 'block', mx: 'auto' }} /> : <Typography>Preview is unavailable for this file type. You can remove the file and upload another resource.</Typography>}</DialogContent><DialogActions><Button onClick={closePreview}>Close</Button></DialogActions></Dialog></div>;

  if (session) return <div className="app trainer-evidence-workspace"><Sidebar activePage={isTrainer ? 'Upload Documents' : isTrainee ? 'Training Evidence' : 'Uploaded Documents'} /><main className="main" id="main-content"><Topbar title={isTrainee ? 'My Training Evidence' : 'Training Evidence'} /><Box sx={{ p: { xs: 1, md: 2 }, maxWidth: 1500, mx: 'auto', width: '100%' }}>
    <Box sx={{ mb: 1, width: '100%', display: 'flex', justifyContent: 'flex-end' }}><Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end" sx={{ width: '100%', '& > button': { flex: { xs: 1, sm: 'initial' }, minWidth: 0, whiteSpace: 'nowrap' } }}>
      <Stack direction="row" spacing={0.25} role="group" aria-label="Evidence view" sx={{ p: 0.25, border: '1px solid #dce7f1', borderRadius: 2, bgcolor: '#f5f8fc' }}><IconButton size="small" title="Grid view" aria-label="Grid view" aria-pressed={folderView === 'grid'} onClick={() => setFolderView('grid')} sx={{ width: 36, height: 36, borderRadius: 1.5, color: folderView === 'grid' ? '#176fba' : '#627b93', bgcolor: folderView === 'grid' ? '#fff' : 'transparent', boxShadow: folderView === 'grid' ? '0 1px 4px #1735531a' : 'none', '&:hover': { bgcolor: folderView === 'grid' ? '#fff' : '#eaf1f8' } }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg></IconButton><IconButton size="small" title="List view" aria-label="List view" aria-pressed={folderView === 'list'} onClick={() => setFolderView('list')} sx={{ width: 36, height: 36, borderRadius: 1.5, color: folderView === 'list' ? '#176fba' : '#627b93', bgcolor: folderView === 'list' ? '#fff' : 'transparent', boxShadow: folderView === 'list' ? '0 1px 4px #1735531a' : 'none', '&:hover': { bgcolor: folderView === 'list' ? '#fff' : '#eaf1f8' } }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M9 5h12M9 12h12M9 19h12"/><circle cx="4" cy="5" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="19" r="1" fill="currentColor" stroke="none"/></svg></IconButton></Stack><Button className="filter-trigger" variant="outlined" aria-expanded={Boolean(folderFilterAnchor)} onClick={event => setFolderFilterAnchor(event.currentTarget)} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, minHeight: 41, px: { xs: 1, sm: 1.75 }, borderRadius: 2, textTransform: 'none', fontWeight: 700 }}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="8" cy="6" r="2" fill="white" stroke="currentColor" strokeWidth="1.8"/><circle cx="15" cy="12" r="2" fill="white" stroke="currentColor" strokeWidth="1.8"/></svg>Filters{Object.values(folderFilters).filter(Boolean).length > 0 && <span className="filter-count visible">{Object.values(folderFilters).filter(Boolean).length}</span>}</Button>
      {canAddEvidence && <Button variant="contained" onClick={openUploadPage} sx={{ minHeight: 41, px: { xs: 1, sm: 2 }, fontSize: { xs: 11, sm: 14 }, textTransform: 'none', whiteSpace: 'nowrap' }} startIcon={<EvidenceUploadIcon />}>Add Evidence</Button>}
    </Stack></Box>
    {showStandalonePhaseFilter && phaseDropdown}
    {folderFilterBreadcrumb}
    {folderLevel !== 'projects' && <Paper elevation={0} sx={{ mb: 1.5, px: 1.5, py: 0.75, border: '1px solid #dce7f1', borderRadius: 2 }}><Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <Button size="small" onClick={() => { setFolderLevel('projects'); setSelectedProject(''); setSelectedBatchId(''); }} aria-label="Projects" sx={{ minWidth: 30 }}>⌂</Button><Typography color="#9aabc0">›</Typography><Button size="small" onClick={() => { setFolderLevel('batches'); setSelectedBatchId(''); }} sx={{ textTransform: 'none', fontFamily: 'Poppins, Segoe UI, sans-serif', fontSize: 10, fontWeight: 700, color: '#173f68' }}>{selectedProject}</Button>
      {folderLevel === 'files' && <><Typography color="#9aabc0">›</Typography><Typography sx={{ fontFamily: 'Poppins, Segoe UI, sans-serif', fontSize: 10, fontWeight: 700, color: '#173f68', overflowWrap: 'anywhere' }}>{selectedBatchCode}</Typography></>}
    </Stack></Paper>}
    <Popover disablePortal open={Boolean(folderFilterAnchor)} anchorEl={folderFilterAnchor} onClose={() => setFolderFilterAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}><Box className="report-app" sx={{ p: 1 }}><Box className="dashboard-filter-popup" sx={{ width: { xs: 'calc(100vw - 24px)', sm: 900 }, maxWidth: 'calc(100vw - 24px)' }}><ReportFilterPanel fields={folderFilterFields} values={folderFilters} onChange={changeFolderFilter} onClear={resetFolderFilters} onClose={() => setFolderFilterAnchor(null)} dashboardStyle /></Box></Box></Popover>
    <Paper elevation={0} sx={{ border: '1px solid #dce7f1', borderRadius: 2, overflow: 'hidden' }}>
      {folderViewContent}
    </Paper>
    {isTrainer && <Dialog open={uploadOpen} onClose={() => setUploadOpen(false)} fullWidth maxWidth="md" sx={{ "& .MuiDialog-paper": { borderRadius: 4, border: "1px solid #e1eaf4", boxShadow: "0 24px 70px rgba(23,53,83,.22)", overflow: "hidden" }, "& .MuiBackdrop-root": { backdropFilter: "blur(4px)" } }}><Box component="form" onSubmit={submit}><DialogTitle sx={{ px: { xs: 2, sm: 3 }, py: 2.5, color: "#173553", fontWeight: 800, background: "linear-gradient(120deg, #edf6ff 0%, #ffffff 75%)", borderBottom: "1px solid #e8eef5" }}>Upload Training Evidence</DialogTitle><DialogContent sx={{ px: { xs: 2, sm: 3 }, py: 2.5, "& .MuiOutlinedInput-root": { borderRadius: 2.5, backgroundColor: "#fff", transition: "box-shadow .18s ease, border-color .18s ease" }, "& .MuiOutlinedInput-root:hover": { boxShadow: "0 3px 12px rgba(23,111,186,.08)" }, "& .MuiOutlinedInput-root.Mui-focused": { boxShadow: "0 0 0 4px rgba(23,111,186,.12)" } }}><Stack spacing={2}><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5, pt: 1.5 }}>
              <TextField select fullWidth label="Project" value={uploadProject} onChange={event => { setUploadProject(event.target.value); setUploadState(''); setUploadDistrict(''); setUploadBlock(''); setUploadSchool(''); setBatch(''); }} required>{Object.keys(projectGroups).map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}</TextField>
              <TextField select fullWidth label="State" value={uploadState} onChange={event => { setUploadState(event.target.value); setUploadDistrict(''); setUploadBlock(''); setUploadSchool(''); setBatch(''); }} required disabled={!uploadProject}>{uploadStates.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
              <TextField select fullWidth label="District" value={uploadDistrict} onChange={event => { setUploadDistrict(event.target.value); setUploadBlock(''); setUploadSchool(''); setBatch(''); }} required disabled={!uploadState}>{uploadDistricts.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
              <TextField select fullWidth label="Block" value={uploadBlock} onChange={event => { setUploadBlock(event.target.value); setUploadSchool(''); setBatch(''); }} required disabled={!uploadDistrict}>{uploadBlocks.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
              <TextField select fullWidth label="School" value={uploadSchool} onChange={event => { setUploadSchool(event.target.value); setBatch(''); }} required disabled={!uploadBlock}>{uploadSchools.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
              <TextField select fullWidth label="Batch" value={batch} onChange={event => setBatch(event.target.value)} required disabled={!uploadSchool}>{uploadBatches.map(item => <MenuItem key={item.id} value={item.id}>{item.batchCode || item.name || item.id}</MenuItem>)}</TextField>
            </Box><TextField fullWidth type="date" label="Training Date" InputLabelProps={{ shrink: true }} value={date} onChange={event => setDate(event.target.value)} required /><TextField fullWidth multiline minRows={2} label="Notes (optional)" value={notes} onChange={event => setNotes(event.target.value)} /><Box onDragOver={event => { event.preventDefault(); setIsFileDragging(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsFileDragging(false); }} onDrop={event => { event.preventDefault(); setIsFileDragging(false); setFiles(current => [...current, ...Array.from(event.dataTransfer.files)]); setError(''); }} sx={{ minHeight: 185, p: 2.5, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 0.75, border: '2px dashed #7776d3', borderRadius: 2, bgcolor: isFileDragging ? '#e7e9ff' : '#f2f2ff', textAlign: 'center', transition: 'background-color .15s ease, border-color .15s ease', borderColor: isFileDragging ? '#4e4bc0' : '#7776d3' }}>
            <svg width="54" height="48" viewBox="0 0 54 48" fill="none" aria-hidden="true"><path d="M14 39h27a9 9 0 0 0 1-18 16 16 0 0 0-30-3A10 10 0 0 0 14 39Z" stroke="#5754bf" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M27.5 37V20m-7 7 7-7 7 7" stroke="#5754bf" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
            <Typography variant="body2" sx={{ color: '#4643a7', fontWeight: 600 }}>Drag and Drop Files</Typography>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ width: 150, color: '#80809c', fontSize: 11 }}><Box sx={{ height: '1px', flex: 1, bgcolor: '#cecee5' }} />OR<Box sx={{ height: '1px', flex: 1, bgcolor: '#cecee5' }} /></Stack>
            <Button component="label" variant="contained" sx={{ borderRadius: 6, px: 3, py: 0.5, minWidth: 92, textTransform: 'none', fontSize: 12, bgcolor: '#5754bf', boxShadow: '0 3px 8px #4643a733', '&:hover': { bgcolor: '#4643a7' } }}>Browse<input hidden multiple type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.webp,.mp4,.mov,.webm" onChange={event => { setFiles(current => [...current, ...Array.from(event.target.files ?? [])]); setError(''); event.target.value = ''; }} /></Button>
          </Box>{files.map((file, index) => <Chip key={`${file.name}-${index}`} label={`${file.name} · ${formatSize(file.size)}`} onDelete={() => setFiles(current => current.filter((_, fileIndex) => fileIndex !== index))} />)}{error && <Alert severity="error">{error}</Alert>}{success && <Alert severity="success">{success}</Alert>}</Stack></DialogContent><DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2.5, gap: 1 }}><Button variant="outlined" onClick={() => setUploadOpen(false)} sx={{ minHeight: 40, borderRadius: 2, px: 2, textTransform: "none", fontWeight: 700 }}>Cancel</Button><Button type="submit" variant="contained" disabled={!batch || !files.length} sx={{ minHeight: 40, borderRadius: 2, px: 2.5, textTransform: "none", fontWeight: 700, color: "#fff", background: "linear-gradient(110deg, #176fba 0%, #2589d5 100%)", boxShadow: "0 3px 8px rgba(23,111,186,.2)", "&:hover": { background: "linear-gradient(110deg, #145f9f 0%, #1976bd 100%)", boxShadow: "0 4px 10px rgba(23,111,186,.28)" }, "&.Mui-disabled": { color: "#fff", background: "#9bbfda", boxShadow: "none" } }}>Submit</Button></DialogActions></Box></Dialog>}
    <Dialog open={Boolean(previewFile)} onClose={closePreview} maxWidth="md" fullWidth><DialogTitle>{previewFile?.name}</DialogTitle><DialogContent>{previewFile?.type.startsWith('image/') ? <Box component="img" src={previewFile.data} alt={previewFile.name} sx={{ maxWidth: '100%', maxHeight: '70vh', display: 'block', mx: 'auto' }} /> : previewFile?.type === 'application/pdf' ? <Box component="iframe" src={previewFile.data} title={previewFile.name} sx={{ width: '100%', height: '70vh', border: 0 }} /> : <Typography>Preview is unavailable for this file type. Download it to open in a compatible app.</Typography>}</DialogContent><DialogActions><Button onClick={closePreview}>Close</Button></DialogActions></Dialog>
  </Box><Footer /></main></div>;

  return <div className="app"><Sidebar activePage={isTrainer ? 'Upload Documents' : isTrainee ? 'Training Evidence' : 'Uploaded Documents'} /><main className="main" id="main-content"><Topbar title={isTrainee ? 'My Training Evidence' : 'Training Evidence'} /><Box sx={{ p: { xs: 1, md: 2 }, pt: { xs: isTrainer ? 1 : 0.5, md: isTrainer ? 2 : 0.5 }, maxWidth: 1500, mx: 'auto', width: '100%' }}>
    <Stack spacing={2}>
      {isTrainee && <Typography color="text.secondary">Evidence for your registered training batches.</Typography>}
      {isTrainer && <Paper component="form" onSubmit={submit} elevation={0} sx={{ p: { xs: 1.25, md: 1.75 }, border: '1px solid #dce7f1', borderRadius: 2, boxShadow: '0 2px 8px rgba(23,53,83,.04)' }}>
        <Stack spacing={1.25}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}>
            <TextField size="small" label="Trainer" fullWidth value={trainer} InputProps={{ readOnly: true }} />
            <TextField select size="small" label="Training batch" fullWidth value={batch} onChange={event => setBatch(event.target.value)}><MenuItem value="">Other / not listed</MenuItem>{batches.map(item => <MenuItem key={item.id} value={item.id}>{item.batchCode || item.name || item.id} · {item.trainingPlanName || 'Training'}{item.trainerName ? ` · ${item.trainerName}` : ''}</MenuItem>)}</TextField>
            <TextField size="small" type="date" label="Training date" required InputLabelProps={{ shrink: true }} value={date} onChange={event => setDate(event.target.value)} />
          </Box>
          <TextField size="small" multiline minRows={2} label="Notes (optional)" placeholder="Describe the evidence or training session" value={notes} onChange={event => setNotes(event.target.value)} />
          <Box className="trainer-evidence-dropzone" sx={{ p: 1.25, border: '1px dashed #bdcddd', borderRadius: 1.5, bgcolor: '#f8fbfe' }}><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'flex-start', sm: 'center' }}><Button size="small" component="label" variant="outlined">Choose files<input id="trainer-evidence-files" hidden multiple type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.webp,.mp4,.mov,.webm" onChange={event => { setFiles(Array.from(event.target.files ?? [])); setError(''); }} /></Button><Typography variant="caption" color="text.secondary">Documents, presentations, videos, photos, and scanned attendance sheets · </Typography></Stack>{files.length > 0 && <Stack direction="row" flexWrap="wrap" gap={.75} sx={{ mt: 1 }}>{files.map(file => <Chip size="small" key={`${file.name}-${file.size}`} label={`${file.name} · ${formatSize(file.size)}`} onDelete={() => setFiles(current => current.filter(item => item !== file))} />)}</Stack>}</Box>
          {error && <Alert severity="error">{error}</Alert>}{success && <Alert severity="success">{success}</Alert>}<Box><Button type="submit" size="small" variant="contained">Submit</Button></Box>
        </Stack>
      </Paper>}
      {isReviewer && <><Box className="report-app"><Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', px: { xs: 1, md: 2 }, mb: 1 }}><button type="button" className="filter-trigger" aria-expanded={Boolean(filterAnchor)} onClick={event => setFilterAnchor(event.currentTarget)}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="8" cy="6" r="2" fill="white" stroke="currentColor" strokeWidth="1.8"/><circle cx="15" cy="12" r="2" fill="white" stroke="currentColor" strokeWidth="1.8"/></svg>Filters{Object.values(filters).filter(Boolean).length > 0 && <span className="filter-count visible">{Object.values(filters).filter(Boolean).length}</span>}</button></Box><Popover disablePortal open={Boolean(filterAnchor)} anchorEl={filterAnchor} onClose={() => setFilterAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }} transformOrigin={{ vertical: 'top', horizontal: 'left' }}><Box className="dashboard-filter-popup" sx={{ width: { xs: 'calc(100vw - 24px)', sm: 980 }, maxWidth: 'calc(100vw - 24px)', p: 1 }}><ReportFilterPanel fields={filterFields} values={filters as ReportFilters} onChange={changeEvidenceFilter} onClear={() => setFilters({ plan: '', batch: '', state: '', district: '', block: '', school: '', trainer: '', fromDate: '', toDate: '', status: '' })} onClose={() => setFilterAnchor(null)} dashboardStyle /></Box></Popover></Box>{phaseDropdown}{evidenceFilterBreadcrumb}</>}
      <Paper elevation={0} sx={{ border: '1px solid #e3ebf3', borderRadius: 2, overflow: 'hidden' }}><Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 2 }}><Box><Typography variant="h6" fontWeight={750}>{isTrainer ? 'My submissions' : 'Submitted evidence'}</Typography>{isTrainer && <Typography variant="body2" color="text.secondary">Track review status for files you submitted.</Typography>}</Box><Chip label={`${filteredRecords.length} submission${filteredRecords.length === 1 ? '' : 's'}`} /></Stack>
        {filteredRecords.length ? <TableContainer sx={{ width: '100%', overflowX: 'auto' }}><Table size="small" sx={{ tableLayout: 'fixed', minWidth: 1250 }}><TableHead><TableRow><TableCell sx={{ width: 180, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>Trainer / batch</TableCell><TableCell sx={{ width: 115, whiteSpace: 'normal' }}>School UDISE</TableCell><TableCell sx={{ width: 180, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>School Name</TableCell><TableCell sx={{ width: 170, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>Location</TableCell><TableCell sx={{ width: 125, whiteSpace: 'normal' }}>Training date</TableCell><TableCell sx={{ width: 245, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>Evidence files</TableCell><TableCell sx={{ width: 145, whiteSpace: 'normal' }}>Submitted by</TableCell></TableRow></TableHead><TableBody>{filteredRecords.map(record => { const linkedBatch = batches.find(item => record.batch.startsWith(item.batchCode || item.id)); const school = kgbvSchools.find(item => item.udise === linkedBatch?.schoolUdiseVenue || item.school === linkedBatch?.location); const udise = linkedBatch?.schoolUdiseVenue || school?.udise || ''; const schoolName = linkedBatch?.schoolName || school?.school || linkedBatch?.location || ''; const location = [linkedBatch?.block || school?.block || record.block, linkedBatch?.district || school?.district || record.district, linkedBatch?.state || school?.state || record.state].filter(Boolean).join(', '); return <TableRow key={record.id}><TableCell sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}><Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{record.trainer}</Typography><Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{record.batch}</Typography></TableCell><TableCell sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{udise || '—'}</TableCell><TableCell sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{schoolName || '—'}</TableCell><TableCell sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{location || '—'}</TableCell><TableCell sx={{ whiteSpace: 'normal' }}>{formatDate(record.date)}</TableCell><TableCell sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}><Stack spacing={.5}>{record.files.map(file => <Button key={file.name} size="small" onClick={() => download(file)} sx={{ justifyContent: 'flex-start', textAlign: 'left', textTransform: 'none', whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.35, px: .5 }}>{file.name} · {formatSize(file.size)}</Button>)}</Stack></TableCell><TableCell sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{record.submittedBy}<Typography variant="caption" display="block" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{new Date(record.submittedAt).toLocaleString()}</Typography></TableCell></TableRow>; })}</TableBody></Table></TableContainer> : <Typography color="text.secondary" sx={{ px: 2, pb: 2 }}>No trainer evidence matches these filters.</Typography>}
      </Paper>
    </Stack>
  </Box><Footer /></main><Dialog open={Boolean(rejectingRecord)} onClose={() => setRejectingRecord(null)} maxWidth="sm" fullWidth><DialogTitle>Reason for rejection</DialogTitle><DialogContent><Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Add a note for the trainer and future reference.</Typography><TextField autoFocus required fullWidth multiline minRows={3} label="Rejection reason" value={rejectReason} onChange={event => setRejectReason(event.target.value)} /></DialogContent><DialogActions><Button onClick={() => setRejectingRecord(null)}>Cancel</Button><Button color="error" variant="contained" disabled={!rejectReason.trim()} onClick={rejectEvidence}>Reject evidence</Button></DialogActions></Dialog></div>;
}

