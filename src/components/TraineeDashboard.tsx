import { useMemo } from 'react';
import { Box, Button, Chip, LinearProgress, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { getSession } from '../auth';
import { formatDate } from '../dateFormat';
import { evaluateTrainingCompletion, type CompletionStatus } from '../completion';
import { trainingSessionDates } from '../attendanceMetrics';
import { registrationWindowError } from '../registrationRules';
import { batchCodeForRecord, batchIdentifiers } from '../batchCodes';
import TraineeDashboardOverview from './TraineeDashboardOverview';
import { readUploadedContent } from '../contentLibraryStore';
import { openCertificateForPrint } from '../certificateRendering';

type Row = Record<string, unknown>;
type Batch = Row & { id: string; batchCode?: string; name?: string; projectId?: string; projectName?: string; phaseId?: string; phaseName?: string; phase?: string; trainingPlanCode?: string; trainingDuration?: number; trainingDurationUnit?: string; trainingDates?: string[]; trainingStartDate?: string; trainingEndAuto?: string; trainingStartTime?: string; trainingEndTime?: string; status?: string; venue?: string; schoolUdiseVenue?: string; meetingUrl?: string; meetingLink?: string; meetingDetails?: string; trainingPlanName?: string; resources?: string[]; assignedResources?: unknown[] };
type Plan = Row & { id: string; code?: string; name?: string; resources?: string[]; learningResourceIds?: string[]; completionCriteria?: { minimumAttendancePercent?: number; mandatoryTrainingDays?: number[]; requireAssessments?: boolean; minimumAssessmentMarks?: number | null; requireFeedback?: boolean; requireExternalCourse?: boolean }; resourceAssignments?: { id?: string; resource: string; formId?: string; fromDay?: number; toDay?: number; throughProjectEnd?: boolean }[] };
const KEYS = { registrations: 'teacher-training-registrations', batches: 'teacher-training-batch-plan-uses', attendance: 'teacher-training-attendance-records', exclusions: 'teacher-training-attendance-exclusions', assessments: 'teacher-training-assessment-records', feedback: 'teacher-training-feedback-records', external: 'teacher-training-external-course-records', certificates: 'teacher-training-certificates', plans: 'teacher-training-plans', associations: 'teacher-training-project-plan-associations', forms: 'teacher-training-assessment-form-master', contentAccess: 'teacher-training-content-library-access' };
function readRows<T extends Row>(key: string): T[] { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.filter(row => row && typeof row === 'object') as T[] : []; } catch { return []; } }
function text(value: unknown) { return typeof value === 'string' ? value : ''; }
function date(value: unknown) { return text(value).slice(0, 10); }
function todayInBusinessZone() {
  const zone = import.meta.env.VITE_BUSINESS_TIME_ZONE?.trim() || 'Asia/Kolkata';
  const dateAt = (timeZone: string) => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const values = Object.fromEntries(parts.map(part => [part.type, part.value])); return `${values.year}-${values.month}-${values.day}`; };
  try { return dateAt(zone); } catch { return dateAt('Asia/Kolkata'); }
}
function rowBatch(row: Row) { return text(row.batchId ?? row.batchCode ?? row.batchUniqueId); }
function rowIds(row: Row) { return [row.userId, row.traineeId, row.participantId, row.studentId, row.beneficiaryId, row.candidateId].map(value => text(value).toLowerCase()).filter(Boolean); }
function approved(row: Row) { return row.approved === true || ['approved', 'confirmed', 'enrolled'].includes(text(row.status).toLowerCase()); }
function completed(row: Row) { return row.completed === true || ['completed', 'complete', 'submitted', 'graded', 'passed'].includes(text(row.status).toLowerCase()); }
function present(row: Row) { return row.present === true || row.attended === true || ['present', 'attended'].includes(text(row.status).toLowerCase()); }
function fmtDate(value: string) { return value ? formatDate(value) : 'Date pending'; }
function batchIds(batch: Batch) { return new Set(batchIdentifiers(batch)); }
function Metric({ label, value, detail, color = '#153f68' }: { label: string; value: string | number; detail: string; color?: string }) { return <Paper elevation={0} sx={{ p: 1.75, border: '1px solid #e3ebf3', borderRadius: 2, minHeight: 108 }}><Typography variant="caption" sx={{ fontWeight: 700, color: '#60788e' }}>{label}</Typography><Typography variant="h4" sx={{ mt: .5, fontWeight: 800, color, fontSize: 'clamp(22px,2vw,29px)' }}>{value}</Typography><Typography variant="caption" color="text.secondary">{detail}</Typography></Paper>; }

export default function TraineeDashboard({ certificatesOnly = false }: { certificatesOnly?: boolean } = {}) {
  const session = getSession();
  const traineeId = session?.userId ?? '';
  const registrations = useMemo(() => readRows<Row>(KEYS.registrations), []);
  const projects = useMemo(() => readRows<Row>('teacher-training-projects'), []);
  const batches = useMemo(() => readRows<Batch>(KEYS.batches), []);
  const attendance = useMemo(() => readRows<Row>(KEYS.attendance), []);
  const attendanceExclusions = useMemo(() => readRows<Row>(KEYS.exclusions), []);
  const assessments = useMemo(() => readRows<Row>(KEYS.assessments), []);
  const feedback = useMemo(() => readRows<Row>(KEYS.feedback), []);
  const externalCourses = useMemo(() => readRows<Row>(KEYS.external), []);
  const certificates = useMemo(() => readRows<Row>(KEYS.certificates), []);
  const plans = useMemo(() => readRows<Plan>(KEYS.plans), []);
  const uploadedContent = useMemo(() => readUploadedContent(), []);
  const assessmentForms = useMemo(() => readRows<Row>(KEYS.forms), []);
  const associations = useMemo(() => readRows<Row>(KEYS.associations), []);
  const ownRegistrations = registrations.filter(row => rowIds(row).includes(traineeId.toLowerCase()) || text(row.id).toLowerCase() === traineeId.toLowerCase());
  const activeRegistrationForBatch = (batch: Batch) => ownRegistrations.some(row => batchIds(batch).has(rowBatch(row)));
  const availableBatches = batches.filter(batch => {
    if (!batch.openRegistration || activeRegistrationForBatch(batch) || ['cancelled', 'archived', 'completed'].includes(text(batch.status).toLowerCase())) return false;
    if (registrationWindowError(batch)) return false;
    const capacity = Number(batch.registrationCapacity ?? batch.participantCapacity ?? batch.capacity);
    if (Number.isFinite(capacity) && capacity > 0) {
      const refs = batchIds(batch);
      const occupied = registrations.filter(row => refs.has(rowBatch(row)) && !['rejected', 'cancelled', 'withdrawn'].includes(text(row.status ?? row.registrationStatus).toLowerCase())).length;
      if (occupied >= capacity) return false;
    }
    return true;
  });
  const registrationIds = new Set(ownRegistrations.flatMap(row => [text(row.id), text(row.registrationId)]).filter(Boolean));
  const ownBatchRefs = new Set(ownRegistrations.map(rowBatch).filter(Boolean));
  const ownBatches = batches.filter(batch => [...batchIds(batch)].some(id => ownBatchRefs.has(id)));
  const ownProjects = [...new Map(ownBatches.map(batch => {
    const projectId = text(batch.projectId);
    const project = projects.find(row => text(row.id) === projectId) ?? { id: projectId, name: text(batch.projectName) || 'Assigned Project' };
    return [projectId || text(project.name), project] as const;
  })).values()];
  const batchById = new Map(ownBatches.flatMap(batch => [...batchIds(batch)].map(id => [id, batch] as const)));
  const isOwnRecord = (row: Row) => rowIds(row).includes(traineeId.toLowerCase()) || (text(row.registrationId) !== '' && registrationIds.has(text(row.registrationId)));
  const ownRelatedRecords = (rows: Row[]) => rows.filter(row => isOwnRecord(row) && (!rowBatch(row) || batchById.has(rowBatch(row))));
  const ownAttendance = ownRelatedRecords(attendance).sort((a, b) => date(b.trainingDate ?? b.attendanceDate ?? b.date).localeCompare(date(a.trainingDate ?? a.attendanceDate ?? a.date)));
  const ownAssessments = ownRelatedRecords(assessments);
  const ownFeedback = ownRelatedRecords(feedback);
  const ownCertificates = ownRelatedRecords(certificates).filter(row => row.issued === true || ['issued', 'generated', 'available', 'delivered'].includes(text(row.status).toLowerCase()) || Boolean(row.downloadUrl ?? row.certificateUrl));
  const ownContentAccesses = readRows<Row>(KEYS.contentAccess).filter(row => text(row.userId).toLowerCase() === traineeId.toLowerCase());
  const approvedRegistrations = ownRegistrations.filter(approved);
  const today = todayInBusinessZone();
  const approvedBatchRefs = new Set(approvedRegistrations.map(rowBatch).filter(Boolean));
  const actionableFormTasks = assessmentForms.flatMap(form => {
    const formId = text(form.id);
    if (!formId) return [];
    const kind = text(form.kind) === 'feedback' ? 'feedback' : 'assessment';
    const targetRows = kind === 'feedback' ? ownFeedback : ownAssessments;
    return ownBatches.filter(batch => [...batchIds(batch)].some(ref => approvedBatchRefs.has(ref)) && !['cancelled', 'archived'].includes(text(batch.status).toLowerCase())).flatMap(batch => {
      const planCode = text(batch.trainingPlanCode ?? batch.planCode);
      const association = associations.find(item => text(item.id) === text(batch.projectPlanAssociationId));
      const plan = plans.find(item => item.id === text(association?.trainingPlanId) || item.code === planCode);
      const linkedFromPlan = Array.isArray(plan?.resourceAssignments) && plan.resourceAssignments.some(item => text(item.formId) === formId);
      if (!(linkedFromPlan || text(form.planCode) === '*' || text(form.planCode) === planCode || text(form.planCode) === text(plan?.code))) return [];
      const formRef = text(form.planCode) === '*' ? planCode || text(plan?.code) : text(form.planCode);
      const attemptLimit = Math.max(1, Number(form.attemptLimit) || 1);
      const refs = batchIds(batch);
      const attempts = ownAssessments.concat(ownFeedback).filter(row => text(row.formId) === formId && refs.has(rowBatch(row))).length;
      if (attempts >= attemptLimit) return [];
      const schedule = trainingSessionDates(batch);
      const firstDate = schedule[0] ?? '';
      const day = Math.max(1, Number(form.day) || 1);
      const dayDate = schedule[day - 1] ?? firstDate;
      const from = text(form.availableFrom) || dayDate;
      const until = text(form.availableUntil) || (text(form.availableFrom) ? '' : dayDate);
      const stage = text(form.stage);
      const available = stage === 'pre'
        ? (!text(form.availableFrom) && !text(form.availableUntil) ? !firstDate || today <= firstDate : today >= (text(form.availableFrom) || '0000-01-01') && (today <= (text(form.availableUntil) || firstDate) || !firstDate))
        : today >= from && (today <= until || !until);
      return available ? [{ id: `${formId}-${batch.id}`, title: text(form.title) || 'Assessment task', kind, formRef, batch }] : [];
    });
  });
  const openAssessmentTasks = actionableFormTasks.filter(task => task.kind === 'assessment').map(task => ({ id: task.id, title: task.title, formId: task.formRef, batchId: task.batch.id }));
  const openFeedbackTasks = actionableFormTasks.filter(task => task.kind === 'feedback').map(task => ({ id: task.id, title: task.title, formId: task.formRef, batchId: task.batch.id }));
  const nextWeekDate = new Date(`${today}T12:00:00`);
  nextWeekDate.setDate(nextWeekDate.getDate() + 7);
  const nextWeek = `${nextWeekDate.getFullYear()}-${String(nextWeekDate.getMonth() + 1).padStart(2, '0')}-${String(nextWeekDate.getDate()).padStart(2, '0')}`;
  const upcomingSessions = ownBatches.flatMap(batch => {
    const sessionDates = trainingSessionDates(batch).map(date);
    return sessionDates.filter(sessionDate => sessionDate >= today && sessionDate <= nextWeek && (!date(batch.trainingEndAuto) || sessionDate <= date(batch.trainingEndAuto))).map(sessionDate => ({ batch, date: sessionDate }));
  }).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);
  const resourceList = ownBatches.flatMap(batch => {
    const association = associations.find(row => text(row.id) === text(batch.projectPlanAssociationId));
    const plan = plans.find(item => item.id === text(association?.trainingPlanId) || item.code === batch.trainingPlanCode);
    const assignmentRows = (plan?.resourceAssignments ?? []).map(item => ({ name: item.resource, range: item.throughProjectEnd ? `Day ${item.fromDay ?? 1}+` : item.fromDay === item.toDay ? `Day ${item.fromDay ?? 1}` : `Days ${item.fromDay ?? 1}–${item.toDay ?? ''}` }));
    const names = [...new Set([...(plan?.resources ?? []), ...(Array.isArray(batch.resources) ? batch.resources.map(String) : [])])];
    return [...assignmentRows, ...names.filter(name => !assignmentRows.some(item => item.name === name)).map(name => ({ name, range: 'Assigned to batch' }))].map(item => ({ ...item, batch }));
  });
  const learningResourceTitles: Record<string, string> = { video: 'Digital classroom training', manual: 'Teacher training manual', presentation: 'Teacher training presentation', guide: 'Teacher training guide', workflow: 'Educator onboarding workflow' };
  const learningBatchGroups = new Map<string, Batch[]>();
  for (const batch of ownBatches) {
    const groupKey = text(batch.projectId) && text(batch.phaseId) ? `${text(batch.projectId)}|${text(batch.phaseId)}` : `batch|${batch.id}`;
    learningBatchGroups.set(groupKey, [...(learningBatchGroups.get(groupKey) ?? []), batch]);
  }
  const learningResourceList = [...learningBatchGroups.values()].flatMap(group => {
    const batch = group.find(item => !/complete|cancel|archive/i.test(text(item.status))) ?? group[0];
    const names = group.flatMap(resourceBatch => {
      const association = associations.find(row => text(row.id) === text(resourceBatch.projectPlanAssociationId));
      const plan = plans.find(item => item.id === text(association?.trainingPlanId) || item.code === resourceBatch.trainingPlanCode);
      const selectedIds = (plan?.learningResourceIds ?? []).map(id => {
        const uploaded = uploadedContent.find(item => item.id === id);
        return uploaded?.title ?? learningResourceTitles[id] ?? id;
      });
      const planUploads = uploadedContent.filter(item => item.trainingPlanCode && item.trainingPlanCode === (plan?.code ?? resourceBatch.trainingPlanCode)).map(item => item.title);
      return [...(plan?.resources ?? []), ...(Array.isArray(resourceBatch.resources) ? resourceBatch.resources.map(String) : []), ...selectedIds, ...planUploads];
    });
    return [...new Set(names.filter(Boolean))].map(name => ({ name, range: 'Assigned to training plan', batch }));
  });
  const pendingAssessments = ownAssessments.filter(row => !completed(row));
  const pendingFeedback = ownFeedback.filter(row => !row.submitted && !row.completed && !['submitted', 'completed', 'complete', 'received'].includes(text(row.status).toLowerCase()));
  const expectedResources = resourceList.filter(item => /assessment/i.test(item.name));
  const feedbackResources = resourceList.filter(item => /feedback|survey/i.test(item.name));
  const assessmentResourcesPending = expectedResources.filter(item => !ownAssessments.some(row => batchIds(item.batch).has(rowBatch(row))));
  const feedbackResourcesPending = feedbackResources.filter(item => !ownFeedback.some(row => batchIds(item.batch).has(rowBatch(row)) && (row.submitted === true || row.completed === true || ['submitted', 'completed', 'complete', 'received'].includes(text(row.status).toLowerCase()))));
  const assessmentTaskCount = pendingAssessments.length + assessmentResourcesPending.length;
  const feedbackTaskCount = pendingFeedback.length + feedbackResourcesPending.length;
  const registrationCompletionStatus = (row: Row): CompletionStatus => {
    const batch = batchById.get(rowBatch(row));
    const association = associations.find(item => text(item.id) === text(batch?.projectPlanAssociationId));
    const plan = plans.find(item => item.id === text(association?.trainingPlanId) || item.code === batch?.trainingPlanCode);
    return evaluateTrainingCompletion({ registration: row, batch, criteria: plan?.completionCriteria, userIds: [...rowIds(row), traineeId], registrationIds: [text(row.id), text(row.registrationId)], attendance, assessments, feedback, externalCourses, assessmentForms, exclusions: attendanceExclusions, asOf: today });
  };
  const completionStatuses = approvedRegistrations.map(registrationCompletionStatus);
  const trainingDone = completionStatuses.filter(status => status === 'Completed').length;
  const eligibleCompletionCount = completionStatuses.filter(status => !['In progress', 'Not configured'].includes(status)).length;
  const completionPending = completionStatuses.filter(status => status === 'Pending').length;
  const trainingNotCompleted = completionStatuses.filter(status => status === 'Not completed').length;
  const trainingInProgress = completionStatuses.filter(status => status === 'In progress').length;
  const completionRate = eligibleCompletionCount ? Math.round(trainingDone / eligibleCompletionCount * 100) : 0;
  const ownName = text(ownRegistrations[0]?.traineeName ?? ownRegistrations[0]?.participantName ?? ownRegistrations[0]?.name) || traineeId;

  if (certificatesOnly) return <div className="app"><Sidebar activePage="Certificates" /><main className="main"><Topbar title="My Certificates" description={`Certificates issued to ${ownName}.`} /><Box sx={{ maxWidth: 1440, m: 0, pb: 3 }}><Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}><Typography variant="h6" sx={{ fontWeight: 750, mb: 1 }}>Available certificates</Typography>{ownCertificates.length ? <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">{ownCertificates.map((row, index) => { const batch = batchById.get(rowBatch(row)); const link = text(row.downloadUrl ?? row.certificateUrl); const certificate = { ...row, templateMode: text(row.templateMode) || text(batch?.deliveryMode) || 'Offline' }; return <Paper key={`${text(row.id) || index}`} variant="outlined" sx={{ p: 1.25, minWidth: 220, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}><Box><Typography variant="body2" sx={{ fontWeight: 700 }}>{text(row.title ?? row.certificateName) || 'Training certificate'}</Typography><Typography variant="caption" color="text.secondary">{batch?.batchCode || batchCodeForRecord(row, batches) || 'Completed batch'}{text(row.certificateNumber) ? ` · ${text(row.certificateNumber)}` : ''}</Typography></Box>{link ? <Button size="small" href={link} target="_blank" rel="noreferrer" sx={{ textTransform: 'none' }}>Download</Button> : <Button size="small" onClick={() => openCertificateForPrint(certificate)} sx={{ textTransform: 'none' }}>Download / Print</Button>}</Paper>; })}</Stack> : <Typography variant="body2" color="text.secondary">No certificates have been issued to your trainee account.</Typography>}</Paper></Box></main></div>;

  const recentActivities = [
    ...ownAttendance.map(row => ({ type: 'Attendance', title: present(row) ? 'Training session attended' : 'Attendance recorded', date: date(row.trainingDate ?? row.attendanceDate ?? row.date), detail: text(row.sessionName ?? row.batchCode) || 'Training session' })),
    ...ownAssessments.filter(completed).map(row => ({ type: 'Assessment', title: text(row.title ?? row.assessmentName) || 'Assessment completed', date: date(row.completedAt ?? row.submittedAt ?? row.updatedAt ?? row.date), detail: text(row.batchCode) || 'Assessment' })),
    ...ownFeedback.filter(completed).map(row => ({ type: 'Feedback', title: 'Feedback submitted', date: date(row.submittedAt ?? row.updatedAt ?? row.date), detail: text(row.title ?? row.formName) || 'Training feedback' })),
    ...ownCertificates.map(row => ({ type: 'Certificate', title: 'Certificate issued', date: date(row.issuedAt ?? row.createdAt ?? row.date), detail: text(row.title ?? row.certificateName) || 'Training certificate' })),
    ...ownContentAccesses.map(row => ({ type: 'Content Library', title: `${text(row.action) === 'Downloaded' ? 'Downloaded' : 'Viewed'} learning resource`, date: date(row.accessedAt ?? row.date), detail: `${text(row.resourceTitle) || 'Learning resource'}${text(row.category) ? ` · ${text(row.category)}` : ''}` })),
    ...externalCourses.filter(completed).map(row => ({ type: 'Learning', title: text(row.courseName ?? row.title) || 'External course completed', date: date(row.completedAt ?? row.updatedAt ?? row.date), detail: 'Additional learning' })),
  ].filter(item => item.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  return <TraineeDashboardOverview name={ownName} projects={ownProjects} batches={ownBatches} sessions={upcomingSessions} attendanceRecords={ownAttendance} today={today} resources={learningResourceList} pendingAssessments={openAssessmentTasks} pendingFeedback={openFeedbackTasks} assessmentResourcesPending={[]} feedbackResourcesPending={[]} certificates={ownCertificates} recentActivities={recentActivities} />;
}
