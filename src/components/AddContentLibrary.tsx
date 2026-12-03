import { useMemo, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { Footer, Sidebar, Topbar } from './DashboardParts';
import { canManageContentLibrary, getSession } from '../auth';
import { CONTENT_LIBRARY_UPLOADS_KEY, readUploadedContent, saveContentFile, type UploadedContent } from '../contentLibraryStore';

type TrainingPlan = { code: string; name: string; status?: string };
const planStorageKey = 'teacher-training-plans';
const categories = ['Presentation', 'Video', 'Documents'] as const;
const languages = ['English', 'Hindi', 'Gujarati'];
const videoTypes = ['YouTube', 'Video'] as const;

function youtubeVideoId(value: string) {
  try {
    const url = new URL(value.trim());
    const id = url.hostname.toLowerCase() === 'youtu.be'
      ? url.pathname.slice(1)
      : url.searchParams.get('v') || url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || '';
    return /^[\w-]{11}$/.test(id) ? id : '';
  } catch { return ''; }
}

function loadPlans(): TrainingPlan[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(planStorageKey) ?? '[]');
    return Array.isArray(value) ? value.filter(item => item && typeof item.code === 'string' && typeof item.name === 'string') as TrainingPlan[] : [];
  } catch { return []; }
}

function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function AddContentLibrary() {
  const session = getSession();
  const authorized = canManageContentLibrary(session?.userId);
  const plans = useMemo(loadPlans, []);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<(typeof categories)[number]>('Documents');
  const [videoType, setVideoType] = useState<(typeof videoTypes)[number]>('Video');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [language, setLanguage] = useState('English');
  const [tags, setTags] = useState('');
  const [assignToPlan, setAssignToPlan] = useState(false);
  const [planCode, setPlanCode] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!authorized || !session) { setError('Only Demo2 through Demo6 can add Content Library items.'); return; }
    const youtubeId = category === 'Video' && videoType === 'YouTube' ? youtubeVideoId(youtubeUrl) : '';
    if (category === 'Video' && videoType === 'YouTube' && !youtubeId) { setError('Enter a valid YouTube video URL.'); return; }
    if (!(category === 'Video' && videoType === 'YouTube') && !file) { setError('Choose a file to upload.'); return; }
    if (assignToPlan && !planCode) { setError('Select a Training Plan or turn off the assignment option.'); return; }
    const selectedPlan = plans.find(plan => plan.code === planCode);
    const id = crypto.randomUUID();
    const isYoutube = category === 'Video' && videoType === 'YouTube';
    const extension = isYoutube ? 'YOUTUBE' : file?.name.split('.').pop()?.toUpperCase() || 'FILE';
    const record: UploadedContent = {
      id,
      title: title.trim() || (isYoutube ? `YouTube video ${youtubeId}` : file!.name.replace(/\.[^.]+$/, '')),
      fileName: isYoutube ? 'YouTube' : file!.name,
      category,
      format: extension === 'JPEG' ? 'JPG' : extension,
      sizeBytes: file?.size ?? 0,
      ...(isYoutube ? { sourceType: 'YouTube' as const, youtubeId } : category === 'Video' ? { sourceType: 'Video' as const } : {}),
      language,
      tags: [...new Set(tags.split(',').map(tag => tag.trim()).filter(Boolean))],
      ...(assignToPlan && selectedPlan ? { trainingPlanCode: selectedPlan.code, trainingPlanName: selectedPlan.name } : {}),
      uploadedBy: session.userId,
      uploadedAt: new Date().toISOString(),
    };
    try {
      if (file && !isYoutube) await saveContentFile(id, file);
      const existing = readUploadedContent();
      localStorage.setItem(CONTENT_LIBRARY_UPLOADS_KEY, JSON.stringify([record, ...existing]));
      setNotice('Content uploaded to the library.');
      setTitle(''); setTags(''); setAssignToPlan(false); setPlanCode(''); setFile(null); setYoutubeUrl('');
      const input = document.getElementById('content-file-upload') as HTMLInputElement | null;
      if (input) input.value = '';
    } catch {
      setError('The file could not be saved. Check available browser storage and try again.');
    }
  }

  return <div className="app">
    <Sidebar activePage="Content Library" />
    <main className="main" id="main-content">
      <Topbar title="Add Content Library" description="Upload a learning resource for the Content Library." />
      <Box sx={{ maxWidth: 1120, width: '100%', mx: 'auto', pb: 3 }}>
        <Stack spacing={2}>
          <Button onClick={() => { window.location.hash = '/content-library'; }} sx={{ alignSelf: 'flex-start', textTransform: 'none' }}>Back to Content Library</Button>
          {!authorized ? <Alert severity="error">Only Demo2 through Demo6 can add Content Library items.</Alert> : <Paper component="form" onSubmit={event => void submit(event)} elevation={0} sx={{ p: { xs: 2, md: 3 }, border: '1px solid #e3ebf3', borderRadius: 3 }}>
            <Stack spacing={2.25}>
              <Typography variant="h6" fontWeight={750} color="#173553">Content details</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1.5 }}>
                <TextField fullWidth label="Content Title" value={title} onChange={event => setTitle(event.target.value)} />
                <TextField select fullWidth required label="Category" value={category} onChange={event => { const value = event.target.value as (typeof categories)[number]; setCategory(value); setFile(null); setYoutubeUrl(''); if (value === 'Video') setVideoType('Video'); }}>
                  {categories.map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}
                </TextField>
                {category === 'Video' && <TextField select fullWidth required label="Video Type" value={videoType} onChange={event => { const value = event.target.value as (typeof videoTypes)[number]; setVideoType(value); setFile(null); setYoutubeUrl(''); }}>{videoTypes.map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>}
                <TextField select fullWidth required label="Language" value={language} onChange={event => setLanguage(event.target.value)}>{languages.map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
                <TextField fullWidth label="Tags" helperText="Separate tags with commas." value={tags} onChange={event => setTags(event.target.value)} />
                {category === 'Video' && videoType === 'YouTube' ? <TextField fullWidth required label="YouTube Video URL" placeholder="https://www.youtube.com/watch?v=..." value={youtubeUrl} onChange={event => setYoutubeUrl(event.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} /> : <Button component="label" variant="outlined" sx={{ minHeight: 56, justifyContent: 'flex-start', textTransform: 'none', gridColumn: { sm: '1 / -1' } }}>
                  {file ? `${file.name} · ${formatFileSize(file.size)}` : 'Choose content file'}
                  <input id="content-file-upload" hidden type="file" accept={category === 'Video' ? '.mp4,.mov,.webm' : category === 'Presentation' ? '.ppt,.pptx,.pps,.ppsx' : '.pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.webp'} onChange={event => setFile(event.target.files?.[0] ?? null)} />
                </Button>}
              </Box>
              <Box sx={{ p: 1.5, border: '1px solid #e3ebf3', borderRadius: 2, bgcolor: '#f8fbfe' }}>
                <FormControlLabel control={<Checkbox checked={assignToPlan} onChange={event => { setAssignToPlan(event.target.checked); if (!event.target.checked) setPlanCode(''); }} />} label="Assign this content to a Training Plan" />
                {assignToPlan && <TextField select fullWidth required label="Training Plan" value={planCode} onChange={event => setPlanCode(event.target.value)} sx={{ mt: 1 }}>
                  {plans.length ? plans.map(plan => <MenuItem key={plan.code} value={plan.code}>{plan.name} · {plan.code}{plan.status ? ` · ${plan.status}` : ''}</MenuItem>) : <MenuItem disabled value="">No Training Plans available</MenuItem>}
                </TextField>}
                {assignToPlan && !plans.length && <Typography variant="caption" color="text.secondary">Create a Training Plan before assigning this content.</Typography>}
              </Box>
              {error && <Alert severity="error">{error}</Alert>}
              {notice && <Alert severity="success">{notice}</Alert>}
              <Stack direction="row" justifyContent="flex-end" spacing={1}>
                <Button variant="outlined" onClick={() => { window.location.hash = '/content-library'; }} sx={{ textTransform: 'none' }}>Cancel</Button>
                <Button type="submit" variant="contained" disabled={(!(category === 'Video' && videoType === 'YouTube') && !file) || (assignToPlan && !plans.length)} sx={{ textTransform: 'none' }}>Add Content</Button>
              </Stack>
            </Stack>
          </Paper>}
        </Stack>
      </Box>
      <Footer />
    </main>
  </div>;
}
