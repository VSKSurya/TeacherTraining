import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Box, Button, Checkbox, Container, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Link, Paper, Stack, Typography } from '@mui/material';
import { getSession, signOut } from '../auth';
import TraineeDashboard from './TraineeDashboard';
import { acceptConsent, CONSENT_DECLARATION, CONSENT_LOCAL_ONLY, CONSENT_VERSION, fetchConsentStatus, type ConsentRecord } from '../consent';

const base = import.meta.env.BASE_URL;
const TRAINEES_KEY = 'teacher-training-trainees';
const REGISTRATIONS_KEY = 'teacher-training-registrations';
type Row = Record<string, any>;
function readRows(key: string): Row[] { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
const identity = (row: Row) => String(row.userId ?? row.traineeId ?? row.participantId ?? row.id ?? '').trim().toLowerCase();

export function ConsentAcceptance({ checked, onChange }: { checked: boolean; onChange: (accepted: boolean) => void }) {
  return <Stack spacing={.5}>
    <Typography variant="body2" color="text.secondary">{CONSENT_DECLARATION}</Typography>
    <FormControlLabel control={<Checkbox checked={checked} onChange={event => onChange(event.target.checked)} />} label="I have read and agree to the Consent Form." />
  </Stack>;
}

function saveAcceptanceLocally(userId: string, record: ConsentRecord) {
  const trainees = readRows(TRAINEES_KEY).map(row => identity(row) === userId.toLowerCase() || String(row.userId ?? row.traineeId ?? row.id ?? '').toLowerCase() === userId.toLowerCase() || String(row.email ?? '').toLowerCase() === userId.toLowerCase()
    ? { ...row, consentStatus: 'Accepted', consentProvided: true, consentVersion: record.version, consentAcceptedAt: record.acceptedAt }
    : row);
  localStorage.setItem(TRAINEES_KEY, JSON.stringify(trainees));
  const registrations = readRows(REGISTRATIONS_KEY).map(row => String(row.traineeId ?? row.userId ?? '').toLowerCase() === userId.toLowerCase() || String(row.email ?? '').toLowerCase() === userId.toLowerCase()
    ? { ...row, consentStatus: 'Accepted', consentProvided: true, consentVersion: record.version, consentAcceptedAt: record.acceptedAt }
    : row);
  localStorage.setItem(REGISTRATIONS_KEY, JSON.stringify(registrations));
}

export function TraineeConsentGate({ children }: { children?: ReactNode }) {
  const session = getSession();
  const userId = session?.userId ?? '';
  const requiresConsent = session?.role === 'trainee';
  const [pending, setPending] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(requiresConsent);
  const [error, setError] = useState('');

  async function checkStatus() {
    if (!requiresConsent || !userId) { setLoading(false); setPending(false); return; }
    setLoading(true); setError('');
    try {
      const record = await fetchConsentStatus(userId);
      const valid = record?.status === 'Accepted' && record.version === CONSENT_VERSION && Boolean(record.acceptedAt);
      if (valid && record) { saveAcceptanceLocally(userId, record); setPending(false); }
      else setPending(true);
    } catch (reason) {
      setPending(true);
      setError(reason instanceof Error ? reason.message : 'Could not check your consent status.');
    } finally { setLoading(false); }
  }

  useEffect(() => { void checkStatus(); }, [userId, requiresConsent]);

  async function accept() {
    if (!checked || !userId) return;
    setBusy(true); setError('');
    try {
      const record = await acceptConsent(userId);
      saveAcceptanceLocally(userId, record);
      setPending(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your consent could not be saved. Please try again.'); }
    finally { setBusy(false); }
  }

  function decline() {
    signOut();
    window.location.assign(`${base}#/login`);
  }

  if (!requiresConsent || (!pending && !loading)) return <>{children ?? <TraineeDashboard />}</>;
  return <>
    <Dialog open disableEscapeKeyDown onClose={() => undefined} fullWidth maxWidth="sm" aria-labelledby="trainee-consent-title">
      <DialogTitle id="trainee-consent-title">Consent Form</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography>{CONSENT_DECLARATION}</Typography>
          {CONSENT_LOCAL_ONLY && <Alert severity="info">This published demo has no consent server configured. Your choice will be saved in this browser only.</Alert>}
          {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void checkStatus()} disabled={loading}>Retry</Button>}>{error}</Alert>}
          {loading && <Typography role="status" color="text.secondary">Checking your consent status…</Typography>}
          <FormControlLabel control={<Checkbox checked={checked} onChange={event => setChecked(event.target.checked)} disabled={loading} />} label="I have read and agree to the Consent Form and Privacy Policy." />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2, justifyContent: 'space-between' }}><Button color="inherit" onClick={decline} disabled={busy}>I do not agree · Sign out</Button><Button variant="contained" onClick={() => void accept()} disabled={!checked || busy || loading}>{busy ? 'Saving…' : 'Accept & Continue'}</Button></DialogActions>
    </Dialog>
  </>;
}

export function ConsentDocument({ privacy = false, embedded = false, onBack }: { privacy?: boolean; embedded?: boolean; onBack?: () => void }) {
  const title = privacy ? 'Terms of Use and Privacy Notice' : 'Consent Form';
  const section = (heading: string, children: ReactNode) => <><Typography variant="h6" fontWeight={750} color="#173553" sx={{ mt: 1 }}>{heading}</Typography>{children}</>;
  const list = (items: ReactNode[]) => <Box component="ul" sx={{ mt: 0, pl: 3, '& li': { mb: 1 } }}>{items.map((item, index) => <Typography component="li" key={index}>{item}</Typography>)}</Box>;
  return <Box sx={{ minHeight: embedded ? 0 : '100vh', bgcolor: embedded ? 'transparent' : '#f4f7fb', display: 'flex', flexDirection: 'column' }}><Box sx={{ flex: 1, py: embedded ? 0 : { xs: 3, md: 6 } }}><Container maxWidth="md" disableGutters={embedded}><Paper elevation={0} sx={{ p: embedded ? 0 : { xs: 2.5, md: 4 }, border: embedded ? 0 : '1px solid #e2eaf2', borderRadius: embedded ? 0 : 3, bgcolor: 'transparent' }}><Typography variant="h4" fontWeight={800} color="#173553">{title}</Typography>{privacy ? <Stack spacing={1.2} sx={{ mt: 2 }}>
    <Typography>Welcome to the Teacher Training Learning Management System (LMS). This LMS is made available to teachers under <strong>Advanced Integrated Digital Infrastructure for KGBV schools</strong>, implemented by Schoolnet India Limited. Please read these Terms of Use and Privacy Notice before registering or using the LMS.</Typography>
    {section('1. Purpose of the LMS', <Typography>The LMS facilitates teacher training and professional development through online courses, training modules, learning resources, assessments, and other programme-related activities. By registering on and using the LMS, you agree to comply with these terms and conditions.</Typography>)}
    {section('2. Terms of Use', list(['Provide true, accurate, complete, and updated information when registering.', 'Use the LMS only to participate in the teacher training programme and access its learning resources and services.', 'Keep your login credentials confidential. Do not share your username, password, or account access.', 'Do not misuse the LMS, attempt unauthorised access, interfere with its functioning, upload unlawful or inappropriate material, or compromise its security or integrity.', 'Do not copy, reproduce, distribute, publish, or commercially exploit LMS training materials without prior written authorisation from the rights holder.', 'Your participation, course progress, attendance, assessments, and completion status may be recorded for programme administration, evaluation, and reporting.', 'Access may be suspended or restricted for misuse, breach of these terms, security concerns, or discontinuation of the programme.', 'Schoolnet India Limited may update or modify the LMS, its features, and these terms from time to time, subject to applicable law.']))}
    {section('3. Privacy Notice: Personal Data Collected', <><Typography>To create and administer your LMS account and facilitate the teacher training programme, these categories of personal data may be collected and processed, as applicable:</Typography>{list([<><strong>Personal and contact information:</strong> name, mobile number, email address, and other identification details.</>, <><strong>Professional information:</strong> designation, subject taught, school or institution, district, and state.</>, <><strong>LMS account information:</strong> username, account details, login records, and access history.</>, <><strong>Training information:</strong> course enrolment, attendance, participation, learning progress, assessment responses, scores, and completion records.</>, <><strong>Technical information:</strong> access date and time, activity logs, IP address, browser or device information, and other technical information generated through the LMS.</>, <><strong>Feedback and communications:</strong> feedback, survey responses, queries, and support requests submitted through the LMS.</>])}</>)}
    {section('4. Purpose of Processing', <Typography>Your personal data may be processed to create, verify, and manage your account; provide training courses and resources; record attendance, participation, engagement, and progress; conduct assessments and maintain completion records and certificates; prepare programme dashboards, reports, and analytics for authorised stakeholders; provide technical support and maintain LMS security and operation; and meet programme recordkeeping, legal, regulatory, audit, and contractual requirements.</Typography>)}
    {section('5. Sharing of Personal Data', <Typography>Relevant personal data may be shared on a need-to-know basis with the project authority, government departments, sponsors or funders, participating schools or institutions, trainers, assessment or certification agencies, and authorised technology, hosting, and LMS service providers where necessary to implement or administer the programme, or as required by applicable law.</Typography>)}
    {section('6. Data Retention and Security', <Typography>Your personal data will be retained for the duration of the programme and thereafter for the period reasonably necessary for administration, reporting, verification, audit, contractual obligations, and applicable legal compliance. It will be erased or anonymised after the applicable retention period unless retention is required by law. Reasonable technical and organisational measures will protect it against unauthorised access, disclosure, alteration, loss, or misuse.</Typography>)}
    {section('7. Your Privacy Rights', <><Typography>You may exercise rights available under applicable law, including requesting access to information about processing, correction or updating of inaccurate or incomplete information, erasure, withdrawal of consent, and grievance redressal. Contact the designated privacy or grievance contact below, or use the mechanism available on the LMS.</Typography><Typography>Where processing is based on consent, you may withdraw consent at any time through a mechanism as accessible as the one used to provide it. Withdrawal does not affect processing carried out lawfully before withdrawal. It may affect your ability to continue using the LMS or participate where processing is necessary to provide training services.</Typography></>)}
    {section('8. Privacy and Grievance Contact', <Typography>For questions, requests, or grievances about personal data or its processing, contact Schoolnet India Limited at D-114, Okhla Industrial Area, Phase-I, New Delhi – 110020, or use the privacy or grievance mechanism provided through the LMS. The source notice does not specify an email address. Privacy requests and grievances will be addressed in accordance with applicable data protection laws.</Typography>)}
    {section('9. Declaration and Consent', <><Typography>By selecting the consent checkbox and proceeding, you confirm that you have read and understood these Terms of Use and Privacy Notice; agree to follow the LMS terms; have been informed about the personal data collected, its processing purposes, and categories of recipients; voluntarily consent to processing for the purposes described here; understand that you may withdraw consent where applicable through the stated mechanism; and confirm that your registration information is true and accurate to the best of your knowledge.</Typography><Typography fontWeight={650}>I have read, understood, and agree to the Terms of Use and Privacy Notice and consent to the processing of my personal data as described above.</Typography></>)}
  </Stack> : <Stack spacing={2} sx={{ mt: 2 }}><Typography variant="subtitle1" fontWeight={700}>Consent declaration, Version {CONSENT_VERSION}</Typography><Typography>{CONSENT_DECLARATION}</Typography><Typography>Acceptance is recorded with your account, the consent version, and time of acceptance. Review the <Link href={`${base}#/privacy-policy`}>Terms of Use and Privacy Notice</Link> at any time.</Typography></Stack>}{embedded ? <Button onClick={onBack} sx={{ mt: 3 }}>Back to Sign in</Button> : <Button href={`${base}#/login`} sx={{ mt: 3 }}>Back to Login</Button>}</Paper></Container></Box></Box>;
}