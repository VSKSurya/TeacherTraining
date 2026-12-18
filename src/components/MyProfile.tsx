import { useMemo, useState, type FormEvent } from 'react';
import { Alert, Autocomplete, Box, Button, Checkbox, Container, FormControl, FormControlLabel, InputLabel, ListItemText, MenuItem, Paper, Select, Stack, TextField, Typography } from '@mui/material';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { getSession, getUsers, ROLE_LABELS, saveUsers } from '../auth';
import { locations } from '../data/locations';
import { kgbvSchools, type KgbvSchool } from '../data/kgbvSchools';

type Row = Record<string, unknown>;
type ProfileDraft = { state: string; district: string; block: string; schoolName: string; schoolUdise: string; teacherName: string; mobile: string; email: string; gender: string; designation: string; classesTaught: string[]; subjectsTaught: string[]; teachingExperience: string };
const CLASSES = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];
const SUBJECTS = ['Languages', 'Mathematics', 'Science', 'Social Science', 'Computer-ICT', 'Vocational', 'Other'];
const EXPERIENCE = ['Less than 1 year', '1–5 years', '6–10 years', '11–15 years', 'More than 15 years'];
const EMPTY: ProfileDraft = { state: '', district: '', block: '', schoolName: '', schoolUdise: '', teacherName: '', mobile: '', email: '', gender: '', designation: '', classesTaught: [], subjectsTaught: [], teachingExperience: '' };
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : value == null ? '' : String(value);
function rows(key: string): Row[] { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.filter((row): row is Row => Boolean(row && typeof row === 'object')) : []; } catch { return []; } }
function profileFor(userId: string): Row {
  const matches = (row: Row) => [row.userId, row.traineeId, row.participantId, row.studentId, row.id].some(value => clean(value).toLowerCase() === userId.trim().toLowerCase());
  const person = rows('teacher-training-trainees').find(matches) ?? rows('teacher-training-registrations').filter(matches).sort((a, b) => clean(b.submittedAt).localeCompare(clean(a.submittedAt)))[0] ?? {};
  let saved: Row = {};
  try { const profiles: unknown = JSON.parse(localStorage.getItem('teacher-training-profile-details') ?? '{}'); if (profiles && typeof profiles === 'object') saved = (profiles as Record<string, Row>)[userId] ?? {}; } catch { /* Use registered profile data */ }
  const account = getUsers().find(item => item.userId.toLowerCase() === userId.toLowerCase());
  return { ...person, ...saved, account };
}
function toDraft(profile: Row): ProfileDraft {
  const account = profile.account as { email?: string } | undefined;
  const listValue = (value: unknown) => Array.isArray(value) ? value.map(String) : typeof value === 'string' ? value.split(',').map(item => item.trim()).filter(Boolean) : [];
  return {
    state: clean(profile.state), district: clean(profile.district), block: clean(profile.block), schoolName: clean(profile.schoolName ?? profile.school ?? profile.nameOfSchool), schoolUdise: clean(profile.schoolUdise ?? profile.udise ?? profile.schoolCode),
    teacherName: clean(profile.teacherName ?? profile.name ?? profile.traineeName ?? profile.fullName), mobile: clean(profile.mobile ?? profile.phone ?? profile.mobileNumber), email: clean(profile.email) || account?.email || '',
    gender: clean(profile.gender), designation: clean(profile.designation ?? profile.roleTitle), classesTaught: listValue(profile.classesTaught ?? profile.classes), subjectsTaught: listValue(profile.subjectsTaught ?? profile.subjects), teachingExperience: clean(profile.teachingExperience ?? profile.experience),
  };
}
function value(profile: Row, ...keys: string[]) { for (const key of keys) { const item = profile[key]; if (typeof item === 'string' && item.trim()) return item.trim(); if (typeof item === 'number') return String(item); } return 'Not provided'; }
function ViewField({ label, children }: { label: string; children: string }) { return <Box sx={{ minWidth: 0, py: .75 }}><Typography variant="body2" color="text.secondary" sx={{ mb: .8 }}>{label}</Typography><Typography fontWeight={650} color="#183b5d" sx={{ overflowWrap: 'anywhere' }}>{children || 'Not provided'}</Typography></Box>; }
function multiValue(eventValue: string | string[]) { return typeof eventValue === 'string' ? eventValue.split(',').filter(Boolean) : eventValue; }

export default function MyProfile() {
  const session = getSession();
  const userId = session?.userId ?? '';
  const profile = profileFor(userId);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>(() => toDraft(profile));
  const [manualUdise, setManualUdise] = useState(() => !kgbvSchools.some(school => school.udise === clean(profile.schoolUdise ?? profile.udise ?? profile.schoolCode)));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const districtOptions = useMemo(() => locations.find(item => item.name === draft.state)?.districts ?? [], [draft.state]);
  const schoolOptions = useMemo(() => kgbvSchools.filter(item => item.state === draft.state && item.district === draft.district && (!draft.block || item.block === draft.block)), [draft.state, draft.district, draft.block]);
  const blockOptions = useMemo(() => [...new Set(schoolOptions.map(item => item.block))].sort(), [schoolOptions]);
  if (!session) return null;
  const school = schoolOptions.find(item => item.udise === draft.schoolUdise) ?? null;
  const update = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => setDraft(current => ({ ...current, [key]: value }));
  const beginEdit = () => { setDraft(toDraft(profile)); setManualUdise(!kgbvSchools.some(item => item.udise === clean(profile.schoolUdise ?? profile.udise ?? profile.schoolCode))); setError(''); setNotice(''); setEditing(true); };
  const cancelEdit = () => { setDraft(toDraft(profile)); setEditing(false); setError(''); };

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    if (!draft.state || !draft.district || !draft.block || !draft.schoolName || !draft.schoolUdise || !draft.teacherName || !draft.gender || !draft.designation || !draft.classesTaught.length || !draft.subjectsTaught.length || !draft.teachingExperience) { setError('Complete all required profile fields before saving.'); return; }
    if (!/^\d{10}$/.test(draft.mobile)) { setError('Enter a valid 10-digit mobile number.'); return; }
    const updatedProfile: ProfileDraft & Row = { ...draft, name: draft.teacherName, traineeName: draft.teacherName, phone: draft.mobile, updatedAt: new Date().toISOString() };
    let profileDetails: Record<string, Row> = {};
    try { profileDetails = JSON.parse(localStorage.getItem('teacher-training-profile-details') ?? '{}') as Record<string, Row>; } catch { profileDetails = {}; }
    localStorage.setItem('teacher-training-profile-details', JSON.stringify({ ...profileDetails, [userId]: updatedProfile }));
    const ids = new Set([userId.toLowerCase(), clean(profile.id).toLowerCase(), clean(profile.traineeId).toLowerCase()].filter(Boolean));
    const matches = (row: Row) => [row.userId, row.traineeId, row.participantId, row.studentId, row.id].some(item => ids.has(clean(item).toLowerCase()));
    const updateRoster = (key: string) => { const current = rows(key); if (current.some(matches)) localStorage.setItem(key, JSON.stringify(current.map(row => matches(row) ? { ...row, ...updatedProfile, email: draft.email.trim() } : row))); };
    updateRoster('teacher-training-trainees');
    updateRoster('teacher-training-registrations');
    saveUsers(getUsers().map(user => user.userId.toLowerCase() === userId.toLowerCase() ? { ...user, email: draft.email.trim() } : user));
    setEditing(false); setNotice('Profile updated successfully.');
  }

  const roles = ROLE_LABELS[session.role];
  const selectSx = { '& .MuiOutlinedInput-root': { bgcolor: '#fff' } };
  return <Box className="app"><Sidebar activePage="My Profile" /><main className="main" id="main-content"><Topbar title="My Profile" description="View and update your school and teaching profile." /><Container maxWidth="xl" sx={{ py: { xs: 2, md: 3 } }}>
    <Stack spacing={2}>
      {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}{error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #e1e8ef', borderRadius: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={1.5}>
          <Box><Typography variant="h5" fontWeight={800} color="#173553">Profile information</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{session.userId} · {roles}</Typography></Box>
          {!editing ? <Button variant="contained" onClick={beginEdit}>Edit Profile</Button> : <Stack direction="row" justifyContent="flex-end" spacing={1}><Button onClick={cancelEdit}>Cancel</Button><Button variant="contained" type="submit" form="profile-edit-form">Save Profile</Button></Stack>}
        </Stack>
      </Paper>
      {!editing ? <Stack spacing={2}>
        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #e1e8ef', borderRadius: 2 }}>
          <Typography variant="h6" fontWeight={750} sx={{ mb: 2 }}>A. School & Teacher Details</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 1, md: 2 } }}>
            <ViewField label="State">{value(profile, 'state')}</ViewField><ViewField label="District">{value(profile, 'district')}</ViewField><ViewField label="Block">{value(profile, 'block')}</ViewField><ViewField label="KGBV / School Name">{value(profile, 'schoolName', 'school', 'nameOfSchool')}</ViewField><ViewField label="UDISE+ Code">{value(profile, 'schoolUdise', 'udise', 'schoolCode')}</ViewField><ViewField label="Teacher Name">{value(profile, 'teacherName', 'name', 'traineeName', 'fullName')}</ViewField><ViewField label="Mobile Number">{value(profile, 'mobile', 'phone', 'mobileNumber')}</ViewField><ViewField label="Email ID">{value(profile, 'email') !== 'Not provided' ? value(profile, 'email') : clean((profile.account as { email?: string } | undefined)?.email) || 'Not provided'}</ViewField><ViewField label="Gender">{value(profile, 'gender')}</ViewField><ViewField label="Designation / Role">{value(profile, 'designation', 'roleTitle')}</ViewField>
          </Box>
        </Paper>
        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #e1e8ef', borderRadius: 2 }}>
          <Typography variant="h6" fontWeight={750} sx={{ mb: 2 }}>Teaching Profile</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 1, md: 2 } }}>
            <ViewField label="Classes Taught">{Array.isArray(profile.classesTaught) ? profile.classesTaught.join(', ') : clean(profile.classesTaught) || clean(profile.classes) || 'Not provided'}</ViewField><ViewField label="Subject(s) Taught">{Array.isArray(profile.subjectsTaught) ? profile.subjectsTaught.join(', ') : clean(profile.subjectsTaught) || clean(profile.subjects) || 'Not provided'}</ViewField><ViewField label="Total Teaching Experience">{value(profile, 'teachingExperience', 'experience')}</ViewField>
          </Box>
        </Paper>
      </Stack> : <Box component="form" id="profile-edit-form" onSubmit={saveProfile}>
        <Stack spacing={2}>
          <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #e1e8ef', borderRadius: 2 }}>
            <Typography variant="h6" fontWeight={750} sx={{ mb: 2 }}>A. School & Teacher Details</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
              <TextField select required label="State" value={draft.state} onChange={event => { update('state', event.target.value); update('district', ''); update('block', ''); update('schoolName', ''); update('schoolUdise', ''); setManualUdise(false); }} sx={selectSx}><MenuItem value="">Select state</MenuItem>{locations.map(item => <MenuItem key={item.name} value={item.name}>{item.name}</MenuItem>)}</TextField>
              <TextField select required label="District" value={draft.district} disabled={!draft.state} onChange={event => { update('district', event.target.value); update('block', ''); update('schoolName', ''); update('schoolUdise', ''); setManualUdise(false); }} sx={selectSx}><MenuItem value="">Select district</MenuItem>{districtOptions.map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
              <TextField select required label="Block" value={draft.block} disabled={!draft.district} onChange={event => { update('block', event.target.value); update('schoolName', ''); update('schoolUdise', ''); setManualUdise(false); }} sx={selectSx}><MenuItem value="">Select block</MenuItem>{blockOptions.map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
              <Autocomplete options={schoolOptions} value={school} disabled={!draft.block} getOptionLabel={(item: KgbvSchool) => item.school} isOptionEqualToValue={(a, b) => a.udise === b.udise} onChange={(_event, item) => { update('schoolName', item?.school ?? ''); update('schoolUdise', item?.udise ?? ''); setManualUdise(false); }} renderInput={params => <TextField {...params} required label="KGBV / School Name" placeholder="Search school" />} />
              <Stack spacing={.5}>
                {manualUdise ? <TextField required label="UDISE+ Code" value={draft.schoolUdise} onChange={event => update('schoolUdise', event.target.value.replace(/\D/g, ''))} inputProps={{ inputMode: 'numeric' }} helperText="Enter the school code manually." /> : <TextField required label="UDISE+ Code" value={draft.schoolUdise} InputProps={{ readOnly: true }} helperText="Auto-populated from selected school." />}
                <FormControlLabel control={<Checkbox size="small" checked={manualUdise} onChange={event => { setManualUdise(event.target.checked); if (!event.target.checked && school) update('schoolUdise', school.udise); }} />} label="Enter UDISE+ manually if required" />
              </Stack>
              <TextField required label="Teacher Name" value={draft.teacherName} onChange={event => update('teacherName', event.target.value)} />
              <TextField required label="Mobile Number" type="tel" value={draft.mobile} onChange={event => update('mobile', event.target.value.replace(/\D/g, '').slice(0, 10))} inputProps={{ inputMode: 'numeric', maxLength: 10, pattern: '[0-9]{10}' }} helperText="Enter 10 digits. This is the primary teacher identifier." />
              <TextField label="Email ID" type="email" value={draft.email} onChange={event => update('email', event.target.value)} />
              <TextField select required label="Gender" value={draft.gender} onChange={event => update('gender', event.target.value)} sx={selectSx}><MenuItem value="">Select gender</MenuItem>{['Female', 'Male', 'Other', 'Prefer not to say'].map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
              <TextField select required label="Designation / Role" value={draft.designation} onChange={event => update('designation', event.target.value)} sx={selectSx}><MenuItem value="">Select designation</MenuItem>{['Teacher', 'Head Teacher', 'Warden', 'Other'].map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
            </Box>
          </Paper>
          <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #e1e8ef', borderRadius: 2 }}>
            <Typography variant="h6" fontWeight={750} sx={{ mb: 2 }}>Teaching Profile</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
              <FormControl required><InputLabel id="profile-classes-label">Classes Taught</InputLabel><Select labelId="profile-classes-label" multiple value={draft.classesTaught} onChange={event => update('classesTaught', multiValue(event.target.value))} inputProps={{ 'aria-label': 'Classes Taught' }} renderValue={selected => selected.join(', ')} label="Classes Taught">{CLASSES.map(item => <MenuItem key={item} value={item}><Checkbox checked={draft.classesTaught.includes(item)} /><ListItemText primary={item} /></MenuItem>)}</Select></FormControl>
              <FormControl required><InputLabel id="profile-subjects-label">Subject(s) Taught</InputLabel><Select labelId="profile-subjects-label" multiple value={draft.subjectsTaught} onChange={event => update('subjectsTaught', multiValue(event.target.value))} inputProps={{ 'aria-label': 'Subject(s) Taught' }} renderValue={selected => selected.join(', ')} label="Subject(s) Taught">{SUBJECTS.map(item => <MenuItem key={item} value={item}><Checkbox checked={draft.subjectsTaught.includes(item)} /><ListItemText primary={item} /></MenuItem>)}</Select></FormControl>
              <TextField select required label="Total Teaching Experience" value={draft.teachingExperience} onChange={event => update('teachingExperience', event.target.value)} sx={selectSx}><MenuItem value="">Select experience</MenuItem>{EXPERIENCE.map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
            </Box>
          </Paper>
        </Stack>
      </Box>}
    </Stack>
  </Container><Footer /></main></Box>;
}
