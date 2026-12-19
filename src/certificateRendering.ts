import { printTeacherCertificate } from './teacherCertificate';

type Sponsor = 'ERNET' | 'Adding Dimensions' | 'Schoolnet India' | 'Custom';
type Template = { design?: 'standard' | 'teacher-sample'; title: string; sponsorName: string; sponsor: Sponsor; logoData?: string; primary: string; accent: string; wording: string; signatory: string; requiredDetails?: string[]; mode?: string };
type CertificateRecord = Record<string, unknown> & { traineeName?: string; certificateNumber?: string; issuedAt?: string; templateMode?: string; templateSnapshot?: Template };

const logos: Record<'ERNET' | 'Adding Dimensions', string> = {
  ERNET: `${import.meta.env.BASE_URL}assets/ernet-client-logo.jpeg`,
  'Adding Dimensions': `${import.meta.env.BASE_URL}assets/AddingDimensions.png`,
};
const value = (record: CertificateRecord, key: string) => typeof record[key] === 'string' ? record[key] as string : '';
const isTeacherSample = (design?: string) => design === 'teacher-sample';
function escapeHtml(input: string) { return input.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!); }

export function openCertificateForPrint(record: CertificateRecord) {
  const mode = value(record, 'templateMode') || 'Offline';
  let savedTemplates: Template[] = [];
  try { const stored: unknown = JSON.parse(localStorage.getItem('teacher-training-certificate-templates') ?? '[]'); if (Array.isArray(stored)) savedTemplates = stored as Template[]; } catch { /* Use the built-in default certificate template. */ }
  const projectTemplate = savedTemplates.find(template => template.mode === mode && (template as Template & { projectId?: string }).projectId === value(record, 'projectId'));
  const defaultTemplate = savedTemplates.find(template => template.mode === mode && !(template as Template & { projectId?: string }).projectId);
  const snap = record.templateSnapshot ?? projectTemplate ?? defaultTemplate ?? {
    mode, design: 'teacher-sample' as const, title: 'Certificate of Completion', sponsorName: value(record, 'sponsorName') || 'ERNET India', sponsor: 'ERNET' as const,
    primary: '#078bc5', accent: '#ffffff', wording: 'This certifies that {{traineeName}} has completed the teacher training programme.',
    signatory: 'Authorized Signatory', requiredDetails: ['Training plan', 'Training mode', 'Training dates', 'Organization / school', 'Certificate number', 'Issue date'],
  };
  if (isTeacherSample(snap.design)) { printTeacherCertificate(record); return true; }
  const issuedAt = value(record, 'issuedAt');
  const sponsorLogo = snap.logoData || (snap.sponsor === 'Schoolnet India' || snap.sponsor === 'Custom' ? '' : logos[snap.sponsor]);
  const fields: Record<string, string> = {
    traineeName: value(record, 'traineeName'), trainingPlan: value(record, 'trainingPlanName'), trainingMode: mode,
    startDate: value(record, 'trainingStartDate'), endDate: value(record, 'trainingEndDate'),
    organizationName: value(record, 'projectName') || value(record, 'sponsorName'),
    trainingDate: value(record, 'trainingStartDate') || value(record, 'trainingEndDate'),
  };
  const wording = escapeHtml(snap.wording).replace(/\{\{(\w+)\}\}/g, (_match, key: string) => escapeHtml(fields[key] ?? ''));
  const brand = sponsorLogo ? `<img src="${sponsorLogo}" alt="${escapeHtml(snap.sponsorName)} logo">` : `<strong>${escapeHtml(snap.sponsorName)}</strong>`;
  const detailsMap: Record<string, string> = {
    'Training plan': value(record, 'trainingPlanName'), 'Training mode': mode,
    'Training dates': `${value(record, 'trainingStartDate')} â€“ ${value(record, 'trainingEndDate')}`,
    'Organization / school': `${value(record, 'projectName')} Â· ${value(record, 'sponsorName')}`,
    'Certificate number': value(record, 'certificateNumber'), 'Issue date': issuedAt.slice(0, 10),
  };
  const details = [...new Set(['Trainee name', ...(snap.requiredDetails ?? [])])]
    .filter(label => label !== 'Trainee name' && detailsMap[label])
    .map(label => `<p class="meta">${escapeHtml(label)}: ${escapeHtml(detailsMap[label])}</p>`).join('');
  const sample = false;
  const sampleHeader = `<header class="logos"><div>${brand}</div><div class="placeholder">PARTNER LOGO</div></header>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(snap.title)}</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#eef2f5;font-family:Poppins,"Segoe UI",Arial,sans-serif;color:${sample ? '#fff' : '#263c50'}}.certificate{position:relative;width:min(1120px,calc(100% - 32px));min-height:760px;margin:24px auto;padding:70px 8%;background:${sample ? 'radial-gradient(ellipse at 70% 65%,#0aa4dc 0,transparent 42%),linear-gradient(125deg,#0878b1,#039bd0 65%,#0876b5)' : '#fff'};border:${sample ? '8px double #d8f5ff' : `12px double ${snap.accent}`};outline:${sample ? '1px solid #d8f5ff' : 'none'};outline-offset:${sample ? '-17px' : '0'};border-radius:${sample ? '26px 4px' : '0'};display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}.certificate img{max-width:190px;max-height:80px;object-fit:contain}.brand{font:700 24px Poppins,"Segoe UI",Arial,sans-serif;color:${sample ? '#fff' : snap.primary}}.logos{position:absolute;top:30px;left:5%;right:5%;display:flex;justify-content:space-between;align-items:center}.placeholder{width:150px;height:56px;border:1px dashed #d8f5ff;display:grid;place-items:center;font-size:12px}.eyebrow{margin-top:28px;letter-spacing:4px;color:${sample ? '#d8f5ff' : snap.accent};font:700 14px Poppins,"Segoe UI",Arial,sans-serif}.title{margin:20px 0;color:${sample ? '#fff' : snap.primary};font:${sample ? 'italic 700 48px Georgia,serif' : '700 42px Arial,sans-serif'}}.certificate p{font-size:14px}.name{font:700 22px Poppins,"Segoe UI",Arial,sans-serif;color:${sample ? '#fff' : snap.primary};margin:8px;border-bottom:2px dashed ${sample ? '#d8f5ff' : snap.accent};min-width:280px}.wording{max-width:900px;white-space:pre-line;font:20px/1.65 Poppins,"Segoe UI",Arial,sans-serif;color:${sample ? '#fff' : '#455c70'}}.meta{font:14px Poppins,"Segoe UI",Arial,sans-serif;color:${sample ? '#e7faff' : '#65798b'};margin:6px}.sign{margin-top:auto;padding-top:10px;border-top:1px solid ${sample ? '#d8f5ff' : snap.accent};min-width:280px;font:16px Poppins,"Segoe UI",Arial,sans-serif;color:${sample ? '#fff' : snap.primary}}@media(max-width:600px){.certificate{min-height:620px;padding:84px 8% 36px}.title{font-size:34px}.wording{font-size:17px}.placeholder{width:100px;height:42px}}@media print{@page{size:A4 landscape;margin:0}body{background:white}.certificate{margin:0;width:100vw;height:100vh;min-height:0;page-break-after:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><main class="certificate">${sample ? sampleHeader : `<div class="brand">${brand}</div>`}${sample ? '' : `<div class="eyebrow">CERTIFICATE OF COMPLETION Â· ${escapeHtml(mode.toUpperCase())}</div>`}<h1 class="title">${escapeHtml(snap.title)}</h1>${sample ? '' : `<p class="name">${escapeHtml(value(record, 'traineeName'))}</p>`}<p class="wording">${wording}</p>${sample ? '' : details}<div class="sign"><strong>${escapeHtml(snap.signatory)}</strong><br>${escapeHtml(value(record, 'sponsorName'))}</div></main><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),400))</script></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const opened = window.open(url, '_blank');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return Boolean(opened);
}
