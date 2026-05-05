import React from 'react';

function calcGradeLevel(score) {
  if (score >= 80) return 7;
  if (score >= 70) return 6;
  if (score >= 60) return 5;
  if (score >= 50) return 4;
  if (score >= 40) return 3;
  if (score >= 30) return 2;
  return 1;
}

function gradeDesc(level) {
  const d = {
    7: 'Outstanding Achievement',
    6: 'Meritorious Achievement',
    5: 'Substantial Achievement',
    4: 'Adequate Achievement',
    3: 'Moderate Achievement',
    2: 'Elementary Achievement',
    1: 'Not Achieved',
  };
  return d[level] || '';
}

function formatDob(dob) {
  if (!dob) return '—';
  try {
    const d = new Date(dob);
    return d.toLocaleDateString('en-ZA', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch {
    return dob;
  }
}

export default function ReportCardPreview({ student, dob, curriculum, term, year, marks = [], comments, reportLabel, generated_at }) {
  const reportDate = generated_at ? new Date(generated_at).toLocaleDateString('en-ZA') : new Date().toLocaleDateString('en-ZA');

  // Build subject rows with all 4 terms: { subject_name, t1: score, t2: score, t3: score, t4: score }
  const subjectMap = {};
  marks.forEach(m => {
    const key = m.subject_name || m.course_id || 'Unknown';
    if (!subjectMap[key]) subjectMap[key] = { subject_name: key, t1: null, t2: null, t3: null, t4: null };
    if (m.term >= 1 && m.term <= 4) {
      subjectMap[key][`t${m.term}`] = m.score != null ? Math.round(m.score) : null;
    }
  });
  const subjectRows = Object.values(subjectMap);

  // Current term marks for overall average
  const currentTermMarks = marks.filter(m => m.term === Number(term));
  let totalSum = 0;
  currentTermMarks.forEach(s => { if (s.score != null) totalSum += s.score; });
  const overallAvg = currentTermMarks.length > 0 ? Math.round(totalSum / currentTermMarks.length) : null;

  return (
    <div id="report-card-printable" className="border border-border rounded-2xl overflow-hidden shadow-lg" style={{ fontFamily: 'Arial, sans-serif', maxWidth: 800 }}>
      {/* Header */}
      <div style={{ background: 'white', padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <img src="/images/logo-report.png" alt="SGEG Logo" style={{ height: 60, objectFit: 'contain' }} />
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ color: 'black', fontSize: 18, fontWeight: 700 }}>Progress Report Card</div>
          <div style={{ color: '#00B0B9', fontSize: 10, marginTop: 2 }}>Leaders in Online Homeschool &amp; Self-Paced Learning</div>
        </div>
        <div style={{ width: 80 }} />
      </div>

      {/* Student Info */}
      <div style={{ display: 'flex', gap: 24, padding: '16px 24px', background: '#f0f5ff' }}>
        <div style={{ flex: 1, background: '#00B0B9', borderRadius: 8, padding: '10px 14px' }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 9, fontWeight: 500 }}>STUDENT NAME</div>
              <div style={{ color: 'white', fontSize: 13, fontWeight: 700 }}>{student?.full_name || '—'}</div>
            </div>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 9, fontWeight: 500 }}>DATE OF BIRTH</div>
              <div style={{ color: 'white', fontSize: 13, fontWeight: 700 }}>{formatDob(dob)}</div>
            </div>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 9, fontWeight: 500 }}>YEAR</div>
              <div style={{ color: 'white', fontSize: 13, fontWeight: 700 }}>{year}</div>
            </div>
          </div>
        </div>
        <div style={{ flex: 1, background: '#00B0B9', borderRadius: 8, padding: '10px 14px' }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 9, fontWeight: 500 }}>CURRICULUM</div>
              <div style={{ color: 'white', fontSize: 13, fontWeight: 700 }}>{curriculum || '—'}</div>
            </div>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 9, fontWeight: 500 }}>REPORT CARD</div>
              <div style={{ color: 'white', fontSize: 13, fontWeight: 700 }}>{reportLabel || `Term ${term} ${year}`}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Body: Subjects Table with Term 1–4 columns */}
      <div style={{ padding: '16px 24px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ background: '#1A367E', color: 'white' }}>
              <th style={{ textAlign: 'left', padding: '6px 8px', fontWeight: 700 }}>Subject / Course</th>
              {[1, 2, 3, 4].map(t => (
                <th key={t} colSpan={2} style={{ padding: '6px 4px', fontWeight: 700, textAlign: 'center', borderLeft: '1px solid rgba(255,255,255,0.2)' }}>
                  Term {t}
                </th>
              ))}
            </tr>
            <tr style={{ background: '#2a4a8e', color: 'rgba(255,255,255,0.9)', fontSize: 9 }}>
              <th style={{ padding: '3px 8px' }} />
              {[1, 2, 3, 4].map(t => (
                <React.Fragment key={t}>
                  <th style={{ padding: '3px 4px', textAlign: 'center', fontWeight: 600, width: 40, borderLeft: '1px solid rgba(255,255,255,0.15)' }}>%</th>
                  <th style={{ padding: '3px 4px', textAlign: 'center', fontWeight: 600, width: 40 }}>Lvl</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {subjectRows.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ padding: '24px', color: '#888', fontStyle: 'italic', textAlign: 'center' }}>
                  No marks available
                </td>
              </tr>
            ) : subjectRows.map((row, idx) => (
              <tr key={idx} style={{ background: idx % 2 === 0 ? '#f5f8ff' : 'white' }}>
                <td style={{ padding: '5px 8px', fontWeight: 700, color: 'black' }}>{row.subject_name}</td>
                {[1, 2, 3, 4].map(t => {
                  const score = row[`t${t}`];
                  const gl = score != null ? calcGradeLevel(score) : null;
                  return (
                    <React.Fragment key={t}>
                      <td style={{ padding: '5px 4px', textAlign: 'center', fontWeight: 700, color: 'black', borderLeft: '1px solid #e5e7eb', width: 40 }}>
                        {score != null ? score : ''}
                      </td>
                      <td style={{ padding: '5px 4px', textAlign: 'center', fontWeight: 700, color: '#1A367E', width: 40 }}>
                        {gl || ''}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>
            ))}
            {/* Overall average row */}
            {subjectRows.length > 0 && (
              <tr style={{ background: '#1A367E', color: 'white' }}>
                <td style={{ padding: '6px 8px', fontWeight: 700 }}>Overall Average</td>
                {[1, 2, 3, 4].map(t => {
                  const termMarks = marks.filter(m => m.term === t && m.score != null);
                  const avg = termMarks.length > 0 ? Math.round(termMarks.reduce((s, m) => s + m.score, 0) / termMarks.length) : null;
                  return (
                    <React.Fragment key={t}>
                      <td style={{ padding: '6px 4px', textAlign: 'center', fontWeight: 700, borderLeft: '1px solid rgba(255,255,255,0.2)', width: 40 }}>
                        {avg != null ? avg : ''}
                      </td>
                      <td style={{ padding: '6px 4px', textAlign: 'center', fontWeight: 700, width: 40 }}>
                        {avg != null ? calcGradeLevel(avg) : ''}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Grading Scale - single uniform row */}
      <div style={{ padding: '0 24px 16px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 9 }}>
          <thead>
            <tr style={{ background: '#1A367E', color: 'white' }}>
              <th style={{ padding: '4px 6px', fontWeight: 700, fontSize: 10 }} colSpan={7}>Grading Scale</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              {[
                [7, '80–100', 'Outstanding'],
                [6, '70–79', 'Meritorious'],
                [5, '60–69', 'Substantial'],
                [4, '50–59', 'Adequate'],
                [3, '40–49', 'Moderate'],
                [2, '30–39', 'Elementary'],
                [1, '0–29', 'Not Achieved'],
              ].map(([level, range, desc], i) => (
                <td key={level} style={{
                  textAlign: 'center', padding: '4px 4px',
                  background: i % 2 === 0 ? '#f0f5ff' : 'white',
                  borderRight: i < 6 ? '1px solid #e5e7eb' : 'none',
                  borderBottom: '1px solid #e5e7eb',
                }}>
                  <div style={{ fontWeight: 700, color: '#1A367E', fontSize: 11 }}>{level}</div>
                  <div style={{ color: '#555', fontSize: 8 }}>{range}</div>
                  <div style={{ color: '#333', fontSize: 8 }}>{desc}</div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Comments Section */}
      <div style={{ padding: '0 24px 16px' }}>
        <div style={{ background: '#00B0B9', color: 'white', fontWeight: 700, fontSize: 11, padding: '6px 12px', borderRadius: '6px 6px 0 0' }}>
          Teacher's Comments and Feedback
        </div>
        <div style={{ background: '#f5fbfc', border: '1px solid #00B0B9', borderTop: 'none', padding: '12px', minHeight: 80, borderRadius: '0 0 6px 6px', fontSize: 12, color: '#333' }}>
          {comments ? (
            <>
              <div style={{ marginBottom: '10px' }}>
                {student?.full_name} performed well across the subjects and received an overall achievement of <span style={{ fontWeight: 700 }}>{overallAvg != null ? `${overallAvg}% (${gradeDesc(calcGradeLevel(overallAvg))})` : 'N/A'}</span>.
              </div>
              <div>{comments}</div>
            </>
          ) : (
            <div>
              {student?.full_name} performed well across the subjects and received an overall achievement of <span style={{ fontWeight: 700 }}>{overallAvg != null ? `${overallAvg}% (${gradeDesc(calcGradeLevel(overallAvg))})` : 'N/A'}</span>.
            </div>
          )}
        </div>
      </div>

      {/* Signature */}
      <div style={{ display: 'flex', gap: 32, padding: '16px 24px', fontSize: 11, color: '#555', alignItems: 'flex-end', background: '#f9f9f9' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span>Principal Signature:</span>
          <img src="/images/signature.png" alt="Principal Signature" style={{ height: 40, objectFit: 'contain' }} />
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span>Date:</span>
          <div style={{ borderBottom: '1px solid #ccc', width: 100, height: 24, display: 'flex', alignItems: 'center', paddingBottom: 2, fontSize: 10, color: '#333' }}>
            {reportDate}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div style={{ background: '#1A367E', padding: '10px 24px', display: 'flex', alignItems: 'center', gap: 16 }}>
        <span style={{ color: '#00B0B9', fontWeight: 700, fontSize: 14 }}>SGEG</span>
        <span style={{ color: 'white', fontSize: 10 }}>+27 10 880 6314</span>
        <span style={{ color: 'white', fontSize: 10 }}>info@savinggraceeducation.co.za</span>
        <span style={{ color: 'white', fontSize: 10 }}>www.savinggraceeducation.co.za</span>
      </div>
    </div>
  );
}