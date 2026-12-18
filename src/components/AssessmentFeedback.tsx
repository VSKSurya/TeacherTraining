import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Checkbox, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Radio, RadioGroup, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { getSession } from '../auth';
import { batchCodeForRecord, batchIdentifiers } from '../batchCodes';
import { formatDateTime } from '../dateFormat';

type Row = Record<string, unknown>;
type Question = { id: string; prompt: string; options: string[]; correctIndex?: number; points: number; required: boolean; selection?: 'multiple'; section?: boolean };
type FormRecord = { id: string; title: string; kind: 'assessment' | 'feedback'; grading: 'graded' | 'non-graded'; source: 'native' | 'document' | 'external' | 'integrated'; link?: string; planCode: string; day: number; stage: 'pre' | 'post' | 'daily' | 'feedback'; maxMarks: number; passMarks: number; attemptLimit: number; timeLimit?: number; availableFrom?: string; availableUntil?: string; allowUnanswered: boolean; mandatory: boolean; comparable: boolean; questions: Question[]; createdAt: string };
type Submission = Row & { id: string; formId: string; formTitle: string; kind: string; grading?: string; comparable?: boolean; traineeId: string; userId: string; registrationId?: string; batchId: string; batchCode: string; planCode: string; day: number; stage: string; submittedAt: string; completed: boolean; status: string; score?: number; maxMarks?: number; passed?: boolean; learningGain?: number; answers?: Record<string, string> };

const KEY = { forms: 'teacher-training-assessment-form-master', assessment: 'teacher-training-assessment-records', feedback: 'teacher-training-feedback-records', plans: 'teacher-training-plans', batches: 'teacher-training-batch-plan-uses', registrations: 'teacher-training-registrations' };
function readRows<T extends Row>(key: string): T[] { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.filter(row => row && typeof row === 'object') as T[] : []; } catch { return []; } }
function text(value: unknown) { return typeof value === 'string' ? value : ''; }
function date(value: unknown) { return text(value).slice(0, 10); }
function id() { return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
function jsonSave(key: string, rows: unknown[]) { localStorage.setItem(key, JSON.stringify(rows)); }
function normalizeStage(form: FormRecord) { return form.stage === 'feedback' ? 'feedback' : form.stage; }
function traineeIds(row: Row) { return [row.traineeId, row.participantId, row.userId, row.studentId, row.id].map(value => text(value).trim().toLowerCase()).filter(Boolean); }
function rowBatch(row: Row) { return text(row.batchId ?? row.batchCode ?? row.batchUniqueId); }
function batchRefs(batch: Row) { return batchIdentifiers(batch); }
function batchDates(batch: Row) { const stored = batch.trainingDates; if (Array.isArray(stored)) return stored.map(date).filter(Boolean); const start = date(batch.trainingStartDate); return start ? [start] : []; }
function assignedTrainer(batch: Row, userId: string) { return [batch.trainerCode, batch.trainerId, batch.trainerUserId].some(value => text(value).toLowerCase() === userId.toLowerCase()); }
function registrationApproved(row: Row) { return row.approved === true || ['approved', 'confirmed', 'enrolled'].includes(text(row.status).toLowerCase()); }
function businessToday() { const zone = import.meta.env.VITE_BUSINESS_TIME_ZONE?.trim() || 'Asia/Kolkata'; try { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const values = Object.fromEntries(parts.map(part => [part.type, part.value])); return `${values.year}-${values.month}-${values.day}`; } catch { return new Date().toISOString().slice(0, 10); } }
function parseQuestions(value: string, kind: 'assessment' | 'feedback'): Question[] {
  return value.split('\n').map(line => line.trim()).filter(Boolean).map((line, index) => {
    if (line.startsWith('## ')) return { id: `section-${Date.now()}-${index}`, prompt: line.slice(3), options: [], points: 0, required: false, section: true };
    const [prompt = '', ...optionParts] = line.split('|').map(part => part.trim());
    const required = prompt.endsWith('*');
    const cleanPrompt = required ? prompt.slice(0, -1).trim() : prompt;
    const optionText = optionParts[0] ?? '';
    const options = optionText.split(';').map(item => item.trim()).filter(Boolean);
    const multiple = optionParts.includes('@multiple');
    const correctAnswer = optionParts.find(part => part !== '@multiple') ?? '';
    return { id: id(), prompt: cleanPrompt, options, correctIndex: correctAnswer ? options.findIndex(option => option.toLowerCase() === correctAnswer.toLowerCase()) : undefined, points: 1, required, ...(multiple ? { selection: 'multiple' as const } : {}) };
  }).filter(question => question.prompt).map((question, index) => ({ ...question, id: question.section ? question.id : `q-${Date.now()}-${index}`, points: kind === 'assessment' && question.options.length >= 2 ? 1 : 0 }));
}

const teacherFeedbackTemplate = [
  '## Section A: Participant Details',
  'Teacher Name *',
  'State * | Andhra Pradesh;Arunachal Pradesh;Assam;Chhattisgarh;Gujarat;Haryana;Jharkhand;Karnataka;Manipur;Rajasthan;Sikkim;Telangana;Uttar Pradesh',
  'District *', 'KGBV School Name *', 'School ID / UDISE Code *', 'Training Batch ID (Ask your trainer)', 'Trainer Name *', 'Training Completion Date *',
  '## Section B: Training Content and Relevance',
  ...[
    'The objectives of the training were clearly explained.', 'The training content was relevant to my teaching requirements.',
    'The training content was easy to understand.', 'The examples and activities were relevant to my classroom.',
    'The training provided sufficient opportunities for hands-on practice.', 'The time allocated to the training modules was adequate.',
  ].map((q, i) => `Q${i + 1}. ${q} * | 5 - Strongly Agree;4 - Agree;3 - Neither Agree nor Disagree;2 - Disagree;1 - Strongly Disagree`),
  '## Section C: Trainer Effectiveness',
  ...[
    'The trainer demonstrated good knowledge of the topics covered.', 'The trainer explained concepts in simple and understandable language.',
    'The trainer demonstrated the use of digital tools effectively.', 'The trainer encouraged active participation during the sessions.',
    'The trainer addressed my questions and doubts satisfactorily.', 'The trainer provided adequate support during hands-on activities.',
  ].map((q, i) => `Q${i + 7}. ${q} * | 5 - Strongly Agree;4 - Agree;3 - Neither Agree nor Disagree;2 - Disagree;1 - Strongly Disagree`),
  '## Section D: Module-wise Training Effectiveness',
  ...[
    'Digital Classroom Solution and Teaching Device (K-Yan) Operations', 'Digital Pedagogy and Classroom Integration',
    'Digital Creativity and Content Creation', 'Cyber Security and Digital Citizenship', 'Artificial Intelligence Skills for Teachers',
  ].map((q, i) => `Q${i + 13}. ${q} * | 5 - Very Useful;4 - Useful;3 - Moderately Useful;2 - Slightly Useful;1 - Not Useful;Not Covered / Not Applicable`),
  '## Section E: Learning Confidence',
  ...[
    'Operating the K-Yan digital classroom device.', 'Accessing and using curriculum-aligned multimedia content.',
    'Integrating digital resources into my lesson plans.', 'Using digital tools to make classroom teaching more interactive.',
    'Creating educational posters, presentations and digital learning materials.', 'Following safe and responsible online practices.',
    'Using AI tools for lesson planning, content creation and assessment.', 'Verifying AI-generated information before using it in the classroom.',
    'Independently accessing training resources on the Training LMS.',
  ].map((q, i) => `Q${i + 18}. ${q} * | 5 - Very Confident;4 - Confident;3 - Moderately Confident;2 - Slightly Confident;1 - Not Confident`),
  '## Section F: Training LMS Experience',
  'Q27. The registration and login process on the Training LMS was easy. * | 5 - Strongly Agree;4 - Agree;3 - Neither Agree nor Disagree;2 - Disagree;1 - Strongly Disagree',
  'Q28. I would like to use the Training LMS for continued learning and refresher resources. * | 5 - Strongly Agree;4 - Agree;3 - Neither Agree nor Disagree;2 - Disagree;1 - Strongly Disagree',
  '## Section G: Readiness for Classroom Adoption',
  'Q29. How frequently do you plan to use the digital classroom for teaching? * | Daily;3-4 times a week;1-2 times a week;Occasionally;Not sure at present',
  'Q30. Which digital skills do you plan to use in your teaching? * | Curriculum-aligned multimedia content;Digital lesson planning;Digital quizzes and assessments;Digital creativity tools;AI tools for teaching;Cyber safety awareness activities;Not sure at present | @multiple',
  'Q31. What challenges do you anticipate while using digital technology in your classroom? * | Limited internet connectivity;Electricity-related challenges;Limited availability of digital devices;Limited time for lesson preparation;Lack of confidence in using digital tools;Difficulty in finding relevant digital content;Need for additional training;Technical issues;No challenges anticipated;Other: | @multiple',
  'Q32. In which areas would you require additional training or handholding support? * | Smart classroom operations;Digital literacy;Digital pedagogy;Digital creativity;Cyber security;Artificial Intelligence;Training LMS usage;No additional support required;Other: | @multiple',
  '## Section H: Overall Training Experience',
  'Q33. How satisfied are you with the overall training programme? * | 5 - Very Satisfied;4 - Satisfied;3 - Neither Satisfied nor Dissatisfied;2 - Dissatisfied;1 - Very Dissatisfied',
  'Q34. Would you recommend this training programme to other teachers? * | Yes;Maybe;No',
  'Q35. What did you find most useful in the training programme?', 'Q36. What improvements would you suggest for future training programmes?', 'Q37. Any additional comments or feedback?',
].join('\n');
export default function AssessmentFeedback() {
  const session = getSession();
  const userId = session?.userId ?? '';
  const role = session?.role ?? 'trainee';
  const canCreate = ['schoolnet-super-admin', 'schoolnet-project-admin'].includes(role);
  const isTrainee = role === 'trainee';
  const [forms, setForms] = useState<FormRecord[]>(() => readRows<FormRecord>(KEY.forms));
  const [assessments, setAssessments] = useState<Submission[]>(() => readRows<Submission>(KEY.assessment));
  const [feedbackRows, setFeedbackRows] = useState<Submission[]>(() => readRows<Submission>(KEY.feedback));
  const plans = useMemo(() => readRows<Row>(KEY.plans), []);
  const batches = useMemo(() => readRows<Row>(KEY.batches), []);
  const registrations = useMemo(() => readRows<Row>(KEY.registrations), []);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formPreviewOpen, setFormPreviewOpen] = useState(false);
  const [previewQuestions, setPreviewQuestions] = useState<Question[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [selectedFormId, setSelectedFormId] = useState('');
  const [taskStartedAt, setTaskStartedAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [formDraft, setFormDraft] = useState({ title: '', kind: 'assessment' as 'assessment' | 'feedback', grading: 'graded' as 'graded' | 'non-graded', source: 'native' as FormRecord['source'], link: '', planCode: '', day: '1', stage: 'pre' as FormRecord['stage'], maxMarks: '0', passMarks: '1', attemptLimit: '1', timeLimit: '', availableFrom: '', availableUntil: '', allowUnanswered: true, mandatory: false, comparable: true, questions: '' });

  const ownRegistrations = registrations.filter(row => traineeIds(row).includes(userId.toLowerCase()) && registrationApproved(row));
  const ownBatchRefs = new Set(ownRegistrations.map(rowBatch));
  const authorizedBatches = isTrainee
    ? batches.filter(batch => batchRefs(batch).some(ref => ownBatchRefs.has(ref)))
    : role === 'trainer' ? batches.filter(batch => assignedTrainer(batch, userId)) : batches;
  const formBatches = (form: FormRecord) => authorizedBatches.filter(batch => {
    const planCode = text(batch.trainingPlanCode ?? batch.planCode);
    const plan = plans.find(item => text(item.id) === text(batch.trainingPlanId) || text(item.code) === planCode);
    const linkedFromPlan = Array.isArray(plan?.resourceAssignments) && plan.resourceAssignments.some((assignment: Row) => text(assignment.formId) === form.id);
    return (linkedFromPlan || form.planCode === '*' || form.planCode === planCode || form.planCode === text(plan?.code)) && !['cancelled', 'archived'].includes(text(batch.status).toLowerCase());
  });
  const isOwnSubmission = (row: Submission) => !isTrainee || text(row.traineeId).toLowerCase() === userId.toLowerCase() || text(row.userId).toLowerCase() === userId.toLowerCase();
  const visibleBatchRefs = new Set(authorizedBatches.flatMap(batchRefs));
  const allSubmissions = [...assessments, ...feedbackRows].filter(row => isTrainee ? isOwnSubmission(row) : role === 'trainer' ? visibleBatchRefs.has(rowBatch(row)) : true).sort((a, b) => text(b.submittedAt).localeCompare(text(a.submittedAt)));
  const statusFor = (form: FormRecord, batch: Row) => {
    const refs = batchRefs(batch);
    const target = form.kind === 'feedback' ? feedbackRows : assessments;
    return target.find(row => row.formId === form.id && refs.includes(rowBatch(row)) && isOwnSubmission(row));
  };
  const assignedFormRows = isTrainee ? forms.flatMap(form => formBatches(form).map(batch => {
    const planCode = text(batch.trainingPlanCode ?? batch.planCode);
    const plan = plans.find(item => text(item.id) === text(batch.trainingPlanId) || text(item.code) === planCode);
    const assignment = Array.isArray(plan?.resourceAssignments) ? plan.resourceAssignments.find((item: Row) => text(item.formId) === form.id) : undefined;
    return { form: assignment ? { ...form, planCode: text(plan?.code) || planCode || form.planCode, day: Math.max(1, Number(assignment.fromDay) || form.day) } : form, batch };
  })).filter(item => {
    return !['cancelled', 'archived'].includes(text(item.batch.status).toLowerCase());
  }).map(item => {
    const schedule = batchDates(item.batch);
    const firstDate = schedule[0] ?? '';
    const dayDate = schedule[item.form.day - 1] ?? firstDate;
    const today = businessToday();
    const windowStart = item.form.availableFrom || dayDate;
    const windowEnd = item.form.availableUntil || (item.form.availableFrom ? '' : dayDate);
    if (item.form.stage === 'pre') {
      // Make pre-assessments available before training begins, through day one.
      return { ...item, available: !item.form.availableFrom && !item.form.availableUntil ? !firstDate || today <= firstDate : today >= (item.form.availableFrom || '0000-01-01') && (today <= (item.form.availableUntil || firstDate) || !firstDate) };
    }
    return { ...item, available: today >= windowStart && (today <= windowEnd || !windowEnd) };
  }).filter(item => item.form.stage === 'pre' || item.available) : [];
  const taskRows = assignedFormRows.filter(item => item.available && assessments.concat(feedbackRows).filter(row => row.formId === item.form.id && text(row.traineeId ?? row.userId).toLowerCase() === userId.toLowerCase() && batchRefs(item.batch).includes(rowBatch(row))).length < item.form.attemptLimit);

  function saveForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (!formDraft.planCode) { setError('Select the training plan this form is assigned to.'); return; }
    if (formDraft.kind === 'assessment' && formDraft.stage === 'pre' && (formDraft.source !== 'native' || formDraft.grading !== 'graded')) { setError('Pre-assessment forms must be native graded forms so the trainee receives a score.'); return; }
    if (formDraft.source !== 'native' && !formDraft.link.trim()) { setError('Provide the document URL, external form link, or integration endpoint.'); return; }
    const questions = formDraft.source === 'native' ? parseQuestions(formDraft.questions, formDraft.kind) : [];
    if (formDraft.source === 'native' && !questions.length) { setError('Add at least one question for a native form.'); return; }
    if (formDraft.source !== 'native' && formDraft.kind === 'assessment' && formDraft.grading === 'graded') { setError('External forms cannot produce a verified grade in this version. Use a non-graded assessment or create a native graded form.'); return; }
    if (formDraft.kind === 'assessment' && formDraft.grading === 'graded' && questions.some(q => q.options.length < 2 || q.correctIndex === undefined || q.correctIndex < 0)) { setError('Every graded native question needs options and a correct answer. Use Prompt | option 1;option 2 | correct answer.'); return; }
    const maxFromQuestions = questions.reduce((sum, q) => sum + q.points, 0);
    const plannedDays = Number(plans.find(plan => text(plan.code) === formDraft.planCode)?.days ?? 0);
    if (plannedDays > 0 && Number(formDraft.day) > plannedDays) { setError(`Day ${formDraft.day} is outside the selected training plan's ${plannedDays}-day duration.`); return; }
    if (formDraft.availableFrom && formDraft.availableUntil && formDraft.availableFrom > formDraft.availableUntil) { setError('The availability end date must be on or after the start date.'); return; }
    if (formDraft.kind === 'assessment' && formDraft.grading === 'graded' && Number(formDraft.passMarks) > maxFromQuestions) { setError(`Pass marks cannot exceed the calculated maximum of ${maxFromQuestions}.`); return; }
    const form: FormRecord = { id: id(), title: formDraft.title.trim(), kind: formDraft.kind, grading: formDraft.kind === 'feedback' ? 'non-graded' : formDraft.grading, source: formDraft.source, link: formDraft.link.trim() || undefined, planCode: formDraft.planCode, day: Math.max(1, Number(formDraft.day) || 1), stage: formDraft.kind === 'feedback' ? 'feedback' : formDraft.stage, maxMarks: formDraft.kind === 'assessment' && formDraft.grading === 'graded' ? (maxFromQuestions || Number(formDraft.maxMarks) || 0) : 0, passMarks: formDraft.kind === 'assessment' && formDraft.grading === 'graded' ? Math.max(0, Number(formDraft.passMarks) || 0) : 0, attemptLimit: Math.max(1, Number(formDraft.attemptLimit) || 1), timeLimit: formDraft.timeLimit ? Number(formDraft.timeLimit) : undefined, availableFrom: formDraft.availableFrom || undefined, availableUntil: formDraft.availableUntil || undefined, allowUnanswered: formDraft.allowUnanswered, mandatory: formDraft.mandatory, comparable: formDraft.comparable, questions, createdAt: new Date().toISOString() };
    const updated = [...forms, form]; setForms(updated); jsonSave(KEY.forms, updated); setDialogOpen(false); setNotice('Form saved to the master repository and linked to its plan and training day.');
    setFormDraft({ title: '', kind: 'assessment', grading: 'graded', source: 'native', link: '', planCode: '', day: '1', stage: 'pre', maxMarks: '0', passMarks: '1', attemptLimit: '1', timeLimit: '', availableFrom: '', availableUntil: '', allowUnanswered: true, mandatory: false, comparable: true, questions: '' });
  }

  function begin(form: FormRecord, batch: Row) { setAnswers({}); setTaskStartedAt(Date.now()); setSelectedFormId(`${form.id}::${text(batch.id ?? batch.batchCode)}`); setError(''); }
  const activeTask = taskRows.find(item => `${item.form.id}::${text(item.batch.id ?? item.batch.batchCode)}` === selectedFormId);
  const formSections = activeTask?.form.questions.reduce<{ title: string; questions: Question[] }[]>((sections, question) => {
    if (question.section) sections.push({ title: question.prompt, questions: [] });
    else {
      if (!sections.length) sections.push({ title: 'Form questions', questions: [] });
      sections[sections.length - 1].questions.push(question);
    }
    return sections;
  }, []) ?? [];
  useEffect(() => {
    if (!activeTask?.form.timeLimit || taskStartedAt === null) { setSecondsLeft(null); return; }
    const refresh = () => setSecondsLeft(Math.max(0, Math.ceil((taskStartedAt + activeTask.form.timeLimit! * 60_000 - Date.now()) / 1000)));
    refresh(); const timer = window.setInterval(refresh, 1000); return () => window.clearInterval(timer);
  }, [activeTask?.form.id, activeTask?.form.timeLimit, taskStartedAt]);
  function submitTask() {
    if (!activeTask) return;
    const { form, batch } = activeTask;
    if (form.timeLimit && taskStartedAt !== null && Date.now() > taskStartedAt + form.timeLimit * 60_000) { setError('The time limit has expired. This attempt was not submitted.'); return; }
    const requiredQuestions = form.questions.filter(question => question.required && !question.section);
    const missingRequired = requiredQuestions.some(question => {
      const value = (answers[question.id] ?? '').trim();
      if (!value) return true;
      if (question.selection === 'multiple') { try { return JSON.parse(value).length === 0; } catch { return true; } }
      return false;
    });
    if (!form.allowUnanswered && form.source === 'native' && missingRequired) { setError('Answer every required question before submitting.'); return; }
    const prev = form.kind === 'feedback' ? feedbackRows : assessments;
    const count = prev.filter(row => row.formId === form.id && row.traineeId.toLowerCase() === userId.toLowerCase() && batchRefs(batch).includes(rowBatch(row))).length;
    if (count >= form.attemptLimit) { setError('The attempt limit for this form has been reached.'); return; }
    if (form.source !== 'native' && form.link) { window.open(form.link, '_blank', 'noopener,noreferrer'); }
    let score: number | undefined; let passed: boolean | undefined;
    if (form.kind === 'assessment' && form.grading === 'graded' && form.source === 'native') {
      score = form.questions.reduce((sum, question) => sum + (answers[question.id] === String(question.correctIndex) ? question.points : 0), 0);
      passed = score >= form.passMarks;
    }
    let feedbackMaxMarks = 0;
    if (form.kind === 'feedback' && form.source === 'native') {
      const ratings = form.questions.flatMap(question => {
        const answer = answers[question.id];
        if (answer === undefined || question.options.length < 2) return [];
        const optionIndex = Number(answer);
        const option = question.options[optionIndex] ?? '';
        if (!Number.isInteger(optionIndex) || optionIndex < 0 || !option) return [];
        const explicitRating = option.match(/^\s*(\d+)/)?.[1];
        if (!explicitRating) return [];
        const value = Number(explicitRating);
        const maximum = Math.max(1, ...question.options.map(item => Number(item.match(/^\s*(\d+)/)?.[1] ?? 0)));
        return [{ value, maximum }];
      });
      if (ratings.length) {
        score = ratings.reduce((sum, item) => sum + item.value, 0);
        feedbackMaxMarks = ratings.reduce((sum, item) => sum + item.maximum, 0);
      }
    }
    const effectivePlanCode = text(batch.trainingPlanCode ?? batch.planCode) || form.planCode;
    const previousPre = assessments.filter(row => row.traineeId.toLowerCase() === userId.toLowerCase() && batchRefs(batch).includes(rowBatch(row)) && row.planCode === effectivePlanCode && row.stage === 'pre' && row.comparable && form.comparable && row.maxMarks === form.maxMarks && row.score !== undefined).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
    const learningGain = form.stage === 'post' && score !== undefined && previousPre?.score !== undefined ? score - previousPre.score : undefined;
    const registration = ownRegistrations.find(row => batchRefs(batch).includes(rowBatch(row)));
    const resultMaxMarks = form.kind === 'feedback' ? feedbackMaxMarks : form.maxMarks;
    const submission: Submission = { id: id(), formId: form.id, formTitle: form.title, kind: form.kind, grading: form.grading, comparable: form.comparable, traineeId: userId, userId, registrationId: text(registration?.id) || undefined, batchId: text(batch.id), batchCode: text(batch.batchCode), planCode: effectivePlanCode, day: form.day, stage: normalizeStage(form), submittedAt: new Date().toISOString(), completed: true, status: score === undefined ? 'submitted' : form.kind === 'feedback' ? 'rated' : passed ? 'passed' : 'graded', ...(score !== undefined ? { score, maxMarks: resultMaxMarks, ...(passed !== undefined ? { passed } : {}), ...(learningGain !== undefined ? { learningGain } : {}) } : {}), answers };
    const updated = [...prev, submission];
    if (form.kind === 'feedback') { setFeedbackRows(updated); jsonSave(KEY.feedback, updated); }
    else { setAssessments(updated); jsonSave(KEY.assessment, updated); }
    setSelectedFormId(''); setNotice(score === undefined ? 'Submission recorded. No score could be calculated for this form.' : form.kind === 'feedback' ? `Feedback submitted. Rating score: ${score}/${resultMaxMarks}.` : `Assessment recorded: ${score}/${form.maxMarks}${passed ? ' (Pass)' : ' (Not passed)'}.${learningGain !== undefined ? ` Learning gain: ${learningGain >= 0 ? '+' : ''}${learningGain} marks.` : ''}`);
  }

  const eligibleFormRows = isTrainee ? assignedFormRows : forms;
  const managerLabel = canCreate ? 'Form master and results' : role === 'trainer' ? 'Assigned batch forms and results' : 'Authorized assessment and feedback results';
  return <div className="app"><Sidebar activePage="Assessments & Feedback" /><main className="main"><Topbar title="Assessments & Feedback" description="Manage form links, complete assigned tasks, and review authorized results." /><Container maxWidth="xl" sx={{ py: 2.5 }}><Stack spacing={2}>
    {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}{error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
    {activeTask ? <>
        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #d8e5f0', borderRadius: 3, background: 'linear-gradient(135deg, #f7fbff 0%, #fff 55%)' }}>
          <Stack spacing={1.5}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'flex-start' }} spacing={1.5}>
              <Box>
                <Chip size="small" color="primary" label={activeTask.form.kind === 'feedback' ? 'POST-TRAINING FEEDBACK' : activeTask.form.stage.toUpperCase()} sx={{ mb: 1, fontWeight: 750 }} />
                <Typography variant="h4" fontWeight={800} sx={{ color: '#153f68', fontSize: { xs: 24, md: 30 } }}>{activeTask.form.title}</Typography>
                <Typography color="text.secondary" sx={{ mt: .75 }}>{text(activeTask.batch.batchCode ?? activeTask.batch.name) || 'Batch'} · {activeTask.form.planCode} · Day {activeTask.form.day}</Typography>
              </Box>
              <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
                {secondsLeft !== null && <Chip color={secondsLeft ? 'warning' : 'error'} label={secondsLeft ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')} left` : 'Time expired'} />}
                <Button onClick={() => { setSelectedFormId(''); setTaskStartedAt(null); }}>Close</Button>
              </Stack>
            </Stack>
            {activeTask.form.title.includes('Post-Training Feedback Form') && <Box sx={{ p: 1.75, borderRadius: 2, bgcolor: '#edf6fd', border: '1px solid #d8eafa' }}>
              <Typography fontWeight={700}>ERNET India · KGBV Digital Classroom Programme</Typography>
              <Typography variant="body2" color="text.secondary">Schoolnet India Limited · Training duration: 13 hours</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: .75 }}>Dear Teacher, thank you for participating in the training programme. Your feedback helps improve training quality and classroom support. Please answer based on your experience.</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: .5 }}>* Required question</Typography>
            </Box>}
            {activeTask.form.source !== 'native' && activeTask.form.link && <Alert severity="info"><a href={activeTask.form.link} target="_blank" rel="noreferrer">Open {activeTask.form.source} form</a>. Return here after completing it and submit to record completion.</Alert>}
          </Stack>
        </Paper>
        {formSections.map((section, sectionIndex) => <Accordion key={`${section.title}-${sectionIndex}`} defaultExpanded={sectionIndex === 0} disableGutters elevation={0} sx={{ border: '1px solid #dce6ef', borderRadius: '12px !important', overflow: 'hidden', '&:before': { display: 'none' }, mb: 1 }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: { xs: 2, md: 2.5 }, bgcolor: sectionIndex === 0 ? '#f5faff' : '#fff' }}>
            <Stack direction="row" alignItems="center" spacing={1.25}>
              <Box sx={{ width: 32, height: 32, display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: '#e5f1fb', color: '#176fba', fontWeight: 800 }}>{String.fromCharCode(65 + sectionIndex)}</Box>
              <Box><Typography fontWeight={750}>{section.title.replace(/^Section [A-Z]: /, '')}</Typography><Typography variant="caption" color="text.secondary">{section.questions.length} questions · {section.questions.filter(question => question.required).length} required</Typography></Box>
            </Stack>
          </AccordionSummary>
          <AccordionDetails sx={{ px: { xs: 1.5, md: 2.5 }, pb: 2.5 }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: sectionIndex === 0 ? 'repeat(2, minmax(0, 1fr))' : '1fr' }, gap: 1.5 }}>
              {section.questions.map(question => {
                let selected: number[] = [];
                if (question.selection === 'multiple') { try { selected = JSON.parse(answers[question.id] ?? '[]'); } catch { selected = []; } }
                const compactChoices = question.options.length <= 5;
                const isLongAnswer = /^Q(?:35|36|37)\./.test(question.prompt);
                const isCompletionDate = question.prompt.includes('Completion Date');
                return <Paper key={question.id} variant="outlined" sx={{ p: 1.75, borderColor: '#e0e8ef', borderRadius: 2, gridColumn: sectionIndex === 0 ? undefined : '1 / -1' }}>
                  <Typography fontWeight={700} sx={{ mb: 1.25, lineHeight: 1.5 }}>{question.prompt}{question.required ? ' *' : ''}</Typography>
                  {question.selection === 'multiple' ? <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: .25 }}>
                    {question.options.map((option, optionIndex) => <FormControlLabel key={optionIndex} sx={{ m: 0, px: .75, borderRadius: 1, '&:hover': { bgcolor: '#f5faff' } }} control={<Checkbox size="small" checked={selected.includes(optionIndex)} onChange={event => setAnswers(current => ({ ...current, [question.id]: JSON.stringify(event.target.checked ? [...selected, optionIndex] : selected.filter(item => item !== optionIndex)) }))} />} label={option} />)}
                  </Box> : question.options.length ? <RadioGroup value={answers[question.id] ?? ''} onChange={event => setAnswers(current => ({ ...current, [question.id]: event.target.value }))} sx={{ display: 'grid', gridTemplateColumns: compactChoices ? { xs: '1fr', sm: 'repeat(auto-fit, minmax(155px, 1fr))' } : { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: .5 }}>
                    {question.options.map((option, optionIndex) => <FormControlLabel key={optionIndex} value={String(optionIndex)} sx={{ m: 0, px: .75, border: '1px solid #e6edf3', borderRadius: 1.5, '&:hover': { borderColor: '#9bc7e9', bgcolor: '#f8fbfe' } }} control={<Radio size="small" />} label={option} />)}
                  </RadioGroup> : <TextField fullWidth type={isCompletionDate ? 'date' : 'text'} multiline={isLongAnswer} minRows={isLongAnswer ? 3 : undefined} InputLabelProps={isCompletionDate ? { shrink: true } : undefined} value={answers[question.id] ?? ''} onChange={event => setAnswers(current => ({ ...current, [question.id]: event.target.value }))} placeholder={isLongAnswer ? 'Share your response' : 'Enter your response'} />}
                </Paper>;
              })}
            </Box>
          </AccordionDetails>
        </Accordion>)}
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={1} sx={{ py: 1 }}>
          <Typography variant="body2" color="text.secondary">Your answers will be saved with this batch submission.</Typography>
          <Button variant="contained" size="large" disabled={secondsLeft === 0} onClick={submitTask} sx={{ minWidth: 180 }}>Submit {activeTask.form.kind}</Button>
        </Stack>
      </> : <>
      {isTrainee ? <>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}><Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}><Box><Typography variant="h6" fontWeight={750}>My assigned forms</Typography><Typography variant="body2" color="text.secondary">Pre-assessment forms stay listed for your assigned batches. Other forms appear during their availability window.</Typography></Box></Stack>{eligibleFormRows.length ? <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Form</TableCell><TableCell>Batch / plan</TableCell><TableCell>Stage</TableCell><TableCell>Rules</TableCell><TableCell>Availability</TableCell><TableCell /></TableRow></TableHead><TableBody>{assignedFormRows.map(({ form, batch, available }) => { const attempts = assessments.concat(feedbackRows).filter(row => row.formId === form.id && row.traineeId.toLowerCase() === userId.toLowerCase() && batchRefs(batch).includes(rowBatch(row))).length; const exhausted = attempts >= form.attemptLimit; const state = exhausted ? 'Attempt limit reached' : available ? 'Available' : 'Not available yet'; return <TableRow key={`${form.id}-${text(batch.id ?? batch.batchCode)}`}><TableCell><Typography fontWeight={700}>{form.title}</Typography><Typography variant="caption" color="text.secondary">{form.kind} · {form.grading}</Typography></TableCell><TableCell>{text(batch.batchCode) || 'Batch'}<br />{form.planCode} · Day {form.day}</TableCell><TableCell>{form.stage === 'pre' ? 'Pre-assessment' : form.stage}</TableCell><TableCell>{form.grading === 'graded' ? `${form.maxMarks} marks · pass ${form.passMarks}` : 'No pass/fail'}<br />{form.attemptLimit} attempt(s){form.mandatory ? ' · mandatory' : ''}</TableCell><TableCell><Chip size="small" color={exhausted ? 'default' : available ? 'success' : 'warning'} variant={available ? 'filled' : 'outlined'} label={state} /></TableCell><TableCell><Button variant="contained" size="small" disabled={!available || exhausted} onClick={() => begin(form, batch)}>Open form</Button></TableCell></TableRow>; })}</TableBody></Table></TableContainer> : <Alert severity="info">No assessment forms are assigned to your current batches.</Alert>}</Paper>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}><Typography variant="h6" fontWeight={750} sx={{ mb: 1 }}>My submission history</Typography><SubmissionTable rows={allSubmissions} /></Paper>
      </> : <>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}><Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}><Box><Typography variant="h6" fontWeight={750}>{managerLabel}</Typography><Typography variant="body2" color="text.secondary">{canCreate ? 'Create forms and assign them to a training plan and day.' : 'View results available to your role and assigned batches.'}</Typography></Box>{canCreate && <Stack direction="row" spacing={1}><Button variant="outlined" onClick={() => { setFormDraft(current => ({ ...current, title: 'Pre-assessment', kind: 'assessment', stage: 'pre' })); setDialogOpen(true); }}>Create pre-assessment</Button><Button variant="outlined" onClick={() => { setFormDraft(current => ({ ...current, title: 'KGBV Teacher Training - Post-Training Feedback Form', kind: 'feedback', grading: 'non-graded', source: 'native', link: '', planCode: '', day: '1', stage: 'feedback', attemptLimit: '1', timeLimit: '', allowUnanswered: false, mandatory: true, comparable: false, questions: teacherFeedbackTemplate })); setDialogOpen(true); }}>Create teacher feedback</Button><Button variant="contained" onClick={() => setDialogOpen(true)}>Create form</Button></Stack>}</Stack>{forms.length ? <TableContainer sx={{ mt: 1.5 }}><Table size="small"><TableHead><TableRow><TableCell>Form</TableCell><TableCell>Type</TableCell><TableCell>Linked plan / day</TableCell><TableCell>Stage</TableCell><TableCell>Rules</TableCell><TableCell>Source</TableCell></TableRow></TableHead><TableBody>{forms.map(form => <TableRow key={form.id}><TableCell><Typography fontWeight={700}>{form.title}</Typography><Typography variant="caption" color="text.secondary">{form.questions.filter(question => !question.section).length} native question(s)</Typography></TableCell><TableCell>{form.kind} · {form.grading}</TableCell><TableCell>{form.planCode === '*' ? 'All plans' : form.planCode}<br />Day {form.day}</TableCell><TableCell>{form.stage}</TableCell><TableCell>{form.grading === 'graded' ? `${form.maxMarks} max / ${form.passMarks} pass` : 'No pass/fail'}<br />{form.attemptLimit} attempt(s){form.mandatory ? ' · mandatory' : ''}</TableCell><TableCell>{form.source}{form.link && <> · <a href={form.link} target="_blank" rel="noreferrer">Open</a></>}</TableCell></TableRow>)}</TableBody></Table></TableContainer> : <Typography color="text.secondary" sx={{ mt: 1.5 }}>No forms have been created yet.</Typography>}</Paper>
        <Paper elevation={0} sx={{ p: 2, border: '1px solid #e3ebf3', borderRadius: 2 }}><Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}><Typography variant="h6" fontWeight={750}>Submission results</Typography><Chip size="small" label={`${allSubmissions.length} submission(s)`} /></Stack><SubmissionTable rows={allSubmissions} /></Paper>
      </>}
      </>}
  </Stack></Container><Footer /></main>
    <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="md" fullWidth><Box component="form" onSubmit={saveForm}><DialogTitle>{formDraft.kind === 'feedback' ? 'Create feedback form' : formDraft.stage === 'pre' ? 'Create pre-assessment' : 'Create assessment form'}</DialogTitle><DialogContent><Stack spacing={1.5} sx={{ pt: 1 }}>
      <TextField required label="Form title" value={formDraft.title} onChange={event => setFormDraft({ ...formDraft, title: event.target.value })} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}><TextField select label="Form type" value={formDraft.kind} onChange={event => setFormDraft({ ...formDraft, kind: event.target.value as 'assessment' | 'feedback', stage: event.target.value === 'feedback' ? 'feedback' : 'pre' })}><MenuItem value="assessment">Assessment</MenuItem><MenuItem value="feedback">Feedback</MenuItem></TextField><TextField select label="Form source" value={formDraft.source} onChange={event => setFormDraft({ ...formDraft, source: event.target.value as FormRecord['source'] })}><MenuItem value="native">Native form</MenuItem><MenuItem value="document">Uploaded document link</MenuItem><MenuItem value="external">External form link</MenuItem><MenuItem value="integrated">Integrated platform</MenuItem></TextField><TextField required select label="Training plan" value={formDraft.planCode} onChange={event => setFormDraft({ ...formDraft, planCode: event.target.value })}><MenuItem value="" disabled>Select a training plan</MenuItem>{plans.map(plan => <MenuItem key={text(plan.id)} value={text(plan.code)}>{text(plan.name)} · {text(plan.code)}</MenuItem>)}</TextField></Stack>
      {formDraft.source !== 'native' && <TextField required label={formDraft.source === 'document' ? 'Document URL' : formDraft.source === 'integrated' ? 'Integration form URL' : 'External form URL'} type="url" value={formDraft.link} onChange={event => setFormDraft({ ...formDraft, link: event.target.value })} />}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}><TextField select label="Training stage" value={formDraft.kind === 'feedback' ? 'feedback' : formDraft.stage} disabled={formDraft.kind === 'feedback'} onChange={event => setFormDraft({ ...formDraft, stage: event.target.value as FormRecord['stage'] })}><MenuItem value="pre">Pre-assessment</MenuItem><MenuItem value="post">Post-assessment</MenuItem><MenuItem value="daily">Training day</MenuItem><MenuItem value="feedback">Feedback</MenuItem></TextField><TextField type="number" label="Assigned training day" inputProps={{ min: 1 }} value={formDraft.day} onChange={event => setFormDraft({ ...formDraft, day: event.target.value })} helperText={formDraft.kind === 'feedback' ? 'Links this feedback form to the selected training plan and day.' : ''} /><TextField select label="Grading" value={formDraft.kind === 'feedback' ? 'non-graded' : formDraft.grading} disabled={formDraft.kind === 'feedback'} onChange={event => setFormDraft({ ...formDraft, grading: event.target.value as 'graded' | 'non-graded' })}><MenuItem value="graded">Graded</MenuItem><MenuItem value="non-graded">Non-graded</MenuItem></TextField></Stack>
      {formDraft.kind === 'assessment' && formDraft.grading === 'graded' && <TextField type="number" label="Pass marks" inputProps={{ min: 0 }} value={formDraft.passMarks} onChange={event => setFormDraft({ ...formDraft, passMarks: event.target.value })} />}
      {formDraft.source === 'native' && <TextField multiline minRows={5} label="Questions (one per line: Question | option A;option B | correct option)" helperText="For feedback or non-graded forms, options and correct answers are optional. Graded questions are 1 mark each." value={formDraft.questions} onChange={event => setFormDraft({ ...formDraft, questions: event.target.value })} />}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}><TextField type="date" label="Available from (optional)" InputLabelProps={{ shrink: true }} value={formDraft.availableFrom} onChange={event => setFormDraft({ ...formDraft, availableFrom: event.target.value })} /><TextField type="date" label="Available until (optional)" InputLabelProps={{ shrink: true }} value={formDraft.availableUntil} onChange={event => setFormDraft({ ...formDraft, availableUntil: event.target.value })} /><TextField type="number" label="Attempt limit" inputProps={{ min: 1 }} value={formDraft.attemptLimit} onChange={event => setFormDraft({ ...formDraft, attemptLimit: event.target.value })} /><TextField type="number" label="Time limit (minutes, optional)" inputProps={{ min: 1 }} value={formDraft.timeLimit} onChange={event => setFormDraft({ ...formDraft, timeLimit: event.target.value })} /></Stack>
      <Stack direction="row" useFlexGap flexWrap="wrap"><FormControlLabel control={<input type="checkbox" checked={!formDraft.allowUnanswered} onChange={event => setFormDraft({ ...formDraft, allowUnanswered: !event.target.checked })} />} label="Require answers" /><FormControlLabel control={<input type="checkbox" checked={formDraft.mandatory} onChange={event => setFormDraft({ ...formDraft, mandatory: event.target.checked })} />} label="Mandatory for completion" /><FormControlLabel control={<input type="checkbox" checked={formDraft.comparable} onChange={event => setFormDraft({ ...formDraft, comparable: event.target.checked })} />} label="Comparable scale for learning gain" /></Stack>
    </Stack></DialogContent><DialogActions><Button onClick={() => setDialogOpen(false)}>Cancel</Button>{formDraft.source === 'native' && <Button onClick={() => { setPreviewQuestions(parseQuestions(formDraft.questions, formDraft.kind)); setFormPreviewOpen(true); }}>Preview form</Button>}<Button type="submit" variant="contained">Save form</Button></DialogActions></Box></Dialog>
    {formPreviewOpen && <AssessmentFormPreview title={formDraft.title || 'Form preview'} planCode={formDraft.planCode} day={Number(formDraft.day) || 1} questions={previewQuestions} onClose={() => setFormPreviewOpen(false)} />}
  </div>;
}

function AssessmentFormPreview({ title, planCode, day, questions, onClose }: { title: string; planCode: string; day: number; questions: Question[]; onClose: () => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const sections = questions.reduce<{ title: string; questions: Question[] }[]>((groups, question) => {
    if (question.section) groups.push({ title: question.prompt, questions: [] });
    else {
      if (!groups.length) groups.push({ title: 'Form questions', questions: [] });
      groups[groups.length - 1].questions.push(question);
    }
    return groups;
  }, []);
  return <Dialog open onClose={onClose} maxWidth="md" fullWidth PaperProps={{ sx: { maxHeight: '84vh', borderRadius: 2.5 } }}>
    <DialogTitle sx={{ borderBottom: '1px solid #e5edf4' }}>Form preview</DialogTitle>
    <DialogContent sx={{ p: { xs: 1.5, sm: 2.5 } }}>
      <Stack spacing={1.5}>
        <Paper elevation={0} sx={{ p: { xs: 2, md: 2.5 }, border: '1px solid #d8e5f0', borderRadius: 2.5, background: 'linear-gradient(135deg, #f7fbff 0%, #fff 65%)' }}>
          <Stack spacing={1}><Stack direction="row" spacing={1} alignItems="center"><Chip size="small" color="primary" label="FORM PREVIEW" /><Chip size="small" variant="outlined" label={`${questions.filter(question => !question.section).length} questions`} /></Stack><Typography variant="h5" fontWeight={800} color="#153f68">{title}</Typography><Typography variant="body2" color="text.secondary">{planCode || 'Select a training plan'} · Day {day}</Typography></Stack>
        </Paper>
        <Alert severity="info">Preview only. Answers entered here will not be submitted.</Alert>
        {sections.map((section, sectionIndex) => <Accordion key={`${section.title}-${sectionIndex}`} defaultExpanded={sectionIndex === 0} disableGutters elevation={0} sx={{ border: '1px solid #dce6ef', borderRadius: '12px !important', overflow: 'hidden', '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 2, bgcolor: sectionIndex === 0 ? '#f5faff' : '#fff' }}><Stack direction="row" alignItems="center" spacing={1.25}><Box sx={{ width: 30, height: 30, display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: '#e5f1fb', color: '#176fba', fontWeight: 800 }}>{String.fromCharCode(65 + sectionIndex)}</Box><Box><Typography fontWeight={750}>{section.title.replace(/^Section [A-Z]: /, '')}</Typography><Typography variant="caption" color="text.secondary">{section.questions.length} questions</Typography></Box></Stack></AccordionSummary>
          <AccordionDetails sx={{ display: 'grid', gap: 1.25, p: { xs: 1.25, md: 2 } }}>
            {section.questions.map(question => {
              let selected: number[] = [];
              if (question.selection === 'multiple') { try { selected = JSON.parse(answers[question.id] ?? '[]'); } catch { selected = []; } }
              const longAnswer = /^Q(?:35|36|37)\./.test(question.prompt);
              const completionDate = question.prompt.includes('Completion Date');
              return <Paper key={question.id} variant="outlined" sx={{ p: 1.5, borderColor: '#e0e8ef', borderRadius: 2 }}>
                <Typography fontWeight={700} sx={{ mb: 1 }}>{question.prompt}{question.required ? ' *' : ''}</Typography>
                {question.selection === 'multiple' ? <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: .25 }}>{question.options.map((option, index) => <FormControlLabel key={index} sx={{ m: 0, px: .5 }} control={<Checkbox size="small" checked={selected.includes(index)} onChange={event => setAnswers(current => ({ ...current, [question.id]: JSON.stringify(event.target.checked ? [...selected, index] : selected.filter(item => item !== index)) }))} />} label={option} />)}</Box>
                  : question.options.length ? <RadioGroup value={answers[question.id] ?? ''} onChange={event => setAnswers(current => ({ ...current, [question.id]: event.target.value }))} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(170px, 1fr))' }, gap: .5 }}>{question.options.map((option, index) => <FormControlLabel key={index} value={String(index)} sx={{ m: 0, px: .5, border: '1px solid #e6edf3', borderRadius: 1.5 }} control={<Radio size="small" />} label={option} />)}</RadioGroup>
                    : <TextField fullWidth type={completionDate ? 'date' : 'text'} multiline={longAnswer} minRows={longAnswer ? 3 : undefined} InputLabelProps={completionDate ? { shrink: true } : undefined} value={answers[question.id] ?? ''} onChange={event => setAnswers(current => ({ ...current, [question.id]: event.target.value }))} placeholder={longAnswer ? 'Share your response' : 'Enter your response'} />}
              </Paper>;
            })}
          </AccordionDetails>
        </Accordion>)}
      </Stack>
    </DialogContent>
    <DialogActions><Button onClick={onClose}>Close preview</Button></DialogActions>
  </Dialog>;
}

function SubmissionTable({ rows }: { rows: Submission[] }) {
  const batchRows = readRows<Row>(KEY.batches);
  return rows.length ? <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Form</TableCell><TableCell>Trainee</TableCell><TableCell>Batch</TableCell><TableCell>Plan / day</TableCell><TableCell>Submitted</TableCell><TableCell>Result</TableCell></TableRow></TableHead><TableBody>{rows.map(row => <TableRow key={row.id}><TableCell>{row.formTitle}<br /><Typography variant="caption" color="text.secondary">{row.kind} · {row.stage}</Typography></TableCell><TableCell>{row.traineeId}</TableCell><TableCell>{batchCodeForRecord(row, batchRows)}</TableCell><TableCell>{row.planCode} · Day {row.day}</TableCell><TableCell>{formatDateTime(row.submittedAt)}</TableCell><TableCell>{row.score !== undefined ? row.kind === 'feedback' ? `${row.score}/${row.maxMarks} · Rating score` : `${row.score}/${row.maxMarks} · ${row.passed ? 'Pass' : 'Not passed'}` : <Chip size="small" variant="outlined" label={row.kind === 'feedback' ? 'Feedback submitted' : 'Submitted · non-graded'} />}</TableCell></TableRow>)}</TableBody></Table></TableContainer> : <Typography variant="body2" color="text.secondary">No submissions recorded yet.</Typography>;
}
