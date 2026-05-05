import { Router } from 'express';
import puppeteer from 'puppeteer';
import archiver from 'archiver';
import { LOGO_B64, SIG_B64 } from '../assets_b64.js';

const router = Router();

const NAVY    = '#1a367e';
const TEAL    = '#00afb8';
const ROW_ALT = '#eff4ff';

function getLevel(mark) {
  if (mark >= 80) return 7;
  if (mark >= 70) return 6;
  if (mark >= 60) return 5;
  if (mark >= 50) return 4;
  if (mark >= 40) return 3;
  if (mark >= 30) return 2;
  return 1;
}

const LEVEL_EN = {
  7:'outstanding',6:'meritorious',5:'substantial',
  4:'adequate',3:'moderate',2:'basic',1:'not achieved'
};

function buildHTML({ name, grade, dob, curriculum, term, subjects }) {
  const avg     = subjects.length ? subjects.reduce((s,r)=>s+r.mark,0)/subjects.length : 0;
  const avgLvl  = getLevel(avg);
  const first   = name.split(' ')[0];
  const comment = `${first} has achieved a ${LEVEL_EN[avgLvl]} overall average of ${Math.round(avg)}% in ${term}.`;
  const today   = new Date().toLocaleDateString('en-ZA',{day:'2-digit',month:'2-digit',year:'numeric'});

  const rows = subjects.map((s,i) => {
    const lvl = getLevel(s.mark);
    const cls = i%2===0 ? '' : 'alt';
    return `<tr class="${cls}">
      <td class="sn">${s.subject}</td>
      <td>${Math.round(s.mark)}</td><td>${lvl}</td>
      <td></td><td></td><td></td><td></td><td></td><td></td>
    </tr>`;
  }).join('\n');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>
@page { size: A4; margin: 0; }
* { margin:0; padding:0; box-sizing:border-box; }
body {
  font-family: Arial, Helvetica, sans-serif; font-size:9pt; color:#1a1a1a;
  width:210mm; min-height:297mm; display:flex; flex-direction:column; background:white;
}
.page-content { flex:1; padding:14mm 18mm 8mm 18mm; }
.header { display:flex; align-items:center; gap:14px; margin-bottom:4px; }
.header img.logo { height:52px; width:auto; }
.header-title h1 { font-size:21pt; font-weight:900; color:${NAVY}; line-height:1.1; }
.header-title p  { font-size:10pt; font-style:italic; color:${TEAL}; margin-top:3px; }
hr.divider { border:none; border-top:0.5pt solid #c8d4e8; margin:5px 0 7px 0; }
.info-panels { display:flex; gap:5px; margin-bottom:10px; }
.panel { background:${TEAL}; padding:9px 12px 12px 12px; border-radius:6px; }
.panel.left  { flex:1.25; }
.panel.right { flex:1; }
.panel-row { display:flex; gap:8px; align-items:flex-start; }
.panel-cell { flex:1; }
.panel-cell.year-cell { flex:0.45; min-width:36px; }
.panel-label { font-size:6.5pt; color:rgba(255,255,255,0.8); text-transform:uppercase;
               letter-spacing:0.5px; margin-bottom:4px; font-weight:600; line-height:1; }
.panel-value { font-size:10.5pt; font-weight:700; color:white; line-height:1.3; }
.marks-table { width:100%; border-collapse:collapse; margin-bottom:7px; font-size:8.5pt; table-layout:fixed; }
.marks-table col.subj { width:36%; }
.marks-table col.tc   { width:8%; }
.marks-table thead tr.main-hdr th {
  background:${NAVY}; color:white; font-weight:700; font-size:8.5pt;
  padding:6px 5px; text-align:center; border:0.3pt solid rgba(255,255,255,0.12);
}
.marks-table thead tr.main-hdr th.sh { text-align:left; padding-left:9px; }
.marks-table thead tr.sub-hdr th {
  background:#f4f8ff; color:#777; font-weight:400; font-size:7.5pt;
  padding:3px 5px; text-align:center; border:0.3pt solid #ccd8ec;
}
.marks-table tbody td { font-size:8.5pt; padding:5.5px 5px; text-align:center; border:0.3pt solid #ccd8ec; background:white; }
.marks-table tbody td.sn { text-align:left; font-weight:700; padding-left:9px; }
.marks-table tbody tr.alt td { background:${ROW_ALT}; }
.marks-table tbody tr.avg td { background:${TEAL} !important; color:white; font-weight:700; font-size:8.5pt; padding:6px 5px; }
.marks-table tbody tr.avg td.sn { color:white; }
.gs-table { width:100%; border-collapse:collapse; margin-bottom:7px; table-layout:fixed; }
.gs-table .gs-hdr td { background:${TEAL}; color:white; font-weight:700; font-size:8.5pt; padding:5px 9px; }
.gs-table td { border:0.3pt solid #ccd8ec; text-align:center; padding:3px 2px; background:white; }
.gs-num   { font-size:12pt; font-weight:700; color:${NAVY}; display:block; }
.gs-range { font-size:6.5pt; color:#777; display:block; margin-top:1px; }
.gs-label { font-size:6.5pt; color:#777; display:block; margin-top:1px; }
.cmnt-hdr { background:${TEAL}; color:white; font-weight:700; font-size:8.5pt; padding:5px 10px; }
.cmnt-body { border:0.5pt solid #ccd8ec; border-top:none; padding:10px; min-height:58px; font-size:9pt; background:white; margin-bottom:9px; }
.sig-row { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px; }
.sig-label { font-size:9pt; color:#222; margin-bottom:4px; }
.sig-img { height:50px; width:auto; max-width:180px; display:block; mix-blend-mode:multiply; }
.date-label { font-size:9pt; color:#222; padding-top:2px; }
.footer { background:${NAVY}; padding:8px 18mm; display:flex; align-items:center; justify-content:space-between; gap:12px; }
.footer-logo { height:28px; width:auto; }
.footer-text { font-size:7pt; color:rgba(255,255,255,0.85); line-height:1.8; }
.footer-web  { font-size:7pt; color:rgba(255,255,255,0.85); text-align:right; }
</style></head><body>
<div class="page-content">
<div class="header">
  <img class="logo" src="${LOGO_B64}">
  <div class="header-title">
    <h1>Progress Report Card</h1>
    <p>Leaders in Online Homeschool &amp; Self-Paced Learning</p>
  </div>
</div>
<hr class="divider">
<div class="info-panels">
  <div class="panel left">
    <div class="panel-row">
      <div class="panel-cell">
        <div class="panel-label">Student Name</div>
        <div class="panel-value">${name}</div>
      </div>
      <div class="panel-cell">
        <div class="panel-label">Date of Birth</div>
        <div class="panel-value">${dob || '—'}</div>
      </div>
      <div class="panel-cell year-cell">
        <div class="panel-label">Year</div>
        <div class="panel-value">2026</div>
      </div>
    </div>
  </div>
  <div class="panel right">
    <div class="panel-row">
      <div class="panel-cell">
        <div class="panel-label">Curriculum</div>
        <div class="panel-value">${curriculum || 'CAPS'}</div>
      </div>
      <div class="panel-cell">
        <div class="panel-label">Report Card</div>
        <div class="panel-value">${term}</div>
      </div>
    </div>
  </div>
</div>
<table class="marks-table">
  <col class="subj"><col class="tc"><col class="tc">
  <col class="tc"><col class="tc"><col class="tc">
  <col class="tc"><col class="tc"><col class="tc">
  <thead>
    <tr class="main-hdr">
      <th class="sh">Subject / Course</th>
      <th colspan="2">Term 1</th><th colspan="2">Term 2</th>
      <th colspan="2">Term 3</th><th colspan="2">Term 4</th>
    </tr>
    <tr class="sub-hdr">
      <th></th><th>%</th><th>Lvl</th><th>%</th><th>Lvl</th>
      <th>%</th><th>Lvl</th><th>%</th><th>Lvl</th>
    </tr>
  </thead>
  <tbody>
    ${rows}
    <tr class="avg"><td class="sn">Overall Average</td>
      <td>${Math.round(avg)}</td><td>${avgLvl}</td>
      <td></td><td></td><td></td><td></td><td></td><td></td>
    </tr>
  </tbody>
</table>
<table class="gs-table">
  <tr class="gs-hdr"><td colspan="7">Grading Scale</td></tr>
  <tr>
    <td><span class="gs-num">7</span><span class="gs-range">80–100</span><span class="gs-label">Outstanding</span></td>
    <td><span class="gs-num">6</span><span class="gs-range">70–79</span><span class="gs-label">Meritorious</span></td>
    <td><span class="gs-num">5</span><span class="gs-range">60–69</span><span class="gs-label">Substantial</span></td>
    <td><span class="gs-num">4</span><span class="gs-range">50–59</span><span class="gs-label">Adequate</span></td>
    <td><span class="gs-num">3</span><span class="gs-range">40–49</span><span class="gs-label">Moderate</span></td>
    <td><span class="gs-num">2</span><span class="gs-range">30–39</span><span class="gs-label">Basic</span></td>
    <td><span class="gs-num">1</span><span class="gs-range">0–29</span><span class="gs-label">Not Achieved</span></td>
  </tr>
</table>
<div class="cmnt-hdr">Teacher's Comments and Feedback</div>
<div class="cmnt-body">${comment}</div>
<div class="sig-row">
  <div>
    <div class="sig-label">Principal Signature:</div>
    <img class="sig-img" src="${SIG_B64}">
  </div>
  <div class="date-label">Date: &nbsp; ${today}</div>
</div>
</div>
<div class="footer">
  <img class="footer-logo" src="${LOGO_B64}">
  <div class="footer-text">+27 21 300 8859<br>info@savinggraceeducation.co.za</div>
  <div class="footer-web">www.savinggraceeducation.co.za</div>
</div>
</body></html>`;
}

// POST /api/pdf/generate-bulk
// Body: { students: [{name, grade, dob, curriculum, term, subjects:[{subject,mark}]}] }
router.post('/generate-bulk', async (req, res) => {
  const { students } = req.body;
  if (!students?.length) return res.status(400).json({ error: 'No students provided' });

  let browser;
  try {
    browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox','--disable-setuid-sandbox'] });
    const page = await browser.newPage();

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="reports.zip"');

    const archive = archiver('zip', { zlib: { level: 6 } });
    archive.pipe(res);

    for (const student of students) {
      const html = buildHTML(student);
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdf = await page.pdf({ format: 'A4', printBackground: true, margin: { top:0,right:0,bottom:0,left:0 } });
      const safe = student.name.toLowerCase().replace(/[^a-z0-9]/g,'_');
      archive.append(Buffer.from(pdf), { name: `Grade${student.grade}_${safe}.pdf` });
    }

    await page.close();
    await browser.close();
    await archive.finalize();
  } catch (err) {
    if (browser) await browser.close().catch(()=>{});
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

export default router;
