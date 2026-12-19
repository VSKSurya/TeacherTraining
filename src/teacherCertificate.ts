import certificateCss from './teacherCertificate.css?inline';

type RecordData = Record<string, unknown>;
const val = (record: RecordData, ...keys: string[]) => {
  for (const key of keys) if (typeof record[key] === 'string' && record[key]) return record[key] as string;
  return '';
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const date = (value: string) => value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }) : '';

export function teacherCertificateMarkup(record: RecordData) {
  const templateSnapshot = record.templateSnapshot && typeof record.templateSnapshot === 'object' ? record.templateSnapshot as Record<string, unknown> : {};
  const title = typeof templateSnapshot.title === 'string' ? templateSnapshot.title : 'Certificate of Completion';
  const trainee = val(record, 'traineeName', 'name') || ' ';
  const school = val(record, 'schoolName', 'school', 'organizationName', 'projectName') || ' ';
  const district = val(record, 'district') || ' ';
  const state = val(record, 'state') || ' ';
  const training = val(record, 'trainingPlanName', 'trainingName') || 'Empowering Education Using Technology';
  const start = date(val(record, 'trainingStartDate', 'startDate'));
  const end = date(val(record, 'trainingEndDate', 'endDate'));
  const period = start && end ? `${escapeHtml(start)} to ${escapeHtml(end)}` : escapeHtml(start || end || ' ');
  const number = val(record, 'certificateNumber') || ' ';
  const issued = date(val(record, 'issuedAt', 'issueDate')) || ' ';
  const duration = val(record, 'trainingHours', 'totalHours', 'durationHours') || '___';
  const ernetLogo = `${import.meta.env.BASE_URL}assets/ernet-client-logo.jpeg`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${certificateCss}</style></head><body><main class="certificate-artboard" aria-label="Certificate of Completion"><header class="cert-top"><img class="cert-ernet" src="${ernetLogo}" alt="ERNET India, Education and Research Network"><div class="cert-schoolnet"><span class="cert-brand-row"><span>SCH</span><span class="cert-schoolnet-orb"></span><span>OLNET</span></span><span class="cert-schoolnet-sub">LEARNING FOR LIFE</span></div></header><h1 class="cert-title">${escapeHtml(title)}</h1><div class="cert-meta"><span>Certificate No.: <span class="cert-line">${escapeHtml(number)}</span></span><span>Date of Issue: <span class="cert-line">${escapeHtml(issued)}</span></span></div><section class="cert-copy"><p>This certifies that <span class="cert-trainee">${escapeHtml(trainee)}</span></p><p>from <span class="cert-school">${escapeHtml(school)}</span> District <span class="cert-school">${escapeHtml(district)}</span> State <span class="cert-school">${escapeHtml(state)}</span></p><p>has successfully completed the teacher training program on<br><span class="cert-training">“${escapeHtml(training)}”</span></p><p>held from ${period} (${escapeHtml(duration)} hours)</p><p class="cert-program"><strong>under the Advanced Integrated Digital Infrastructure &amp; Training Program in 750<br>KGBV Schools across 13 States conducted by Schoolnet India Ltd.</strong><br>in partnership with ERNET India.</p></section><footer class="cert-signatures"><div class="cert-signature"><strong>Kishor Lala</strong>Director of ERNET India Limited</div><div class="cert-signature"><strong>Lokesh Bajaj</strong>Chief Operator Officer, Schoolnet India Limited</div></footer></main><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),450))</script></body></html>`;
}

export function printTeacherCertificate(record: RecordData) {
  const windowRef = window.open(URL.createObjectURL(new Blob([teacherCertificateMarkup(record)], { type: 'text/html' })), '_blank');
  return Boolean(windowRef);
}
