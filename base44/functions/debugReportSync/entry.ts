import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, assertCanvasId } from '../_shared/utils.ts';

// Diagnoses the full report pipeline for a given student/term/year.
// Returns what SubjectMarks exist, whether a StudentReport exists,
// and confirms the generateReportPDF function can reach its data.
serve(createClientFromRequest, async (req, base44) => {
  await requireAuth(base44);

  const body = await req.json().catch(() => ({}));
  const { student_id, term, year, report_id } = body;
  if (student_id) assertCanvasId(student_id, 'student_id');

  const result: Record<string, any> = {
    inputs: { student_id, term, year, report_id },
    canvas_credentials: {},
    subject_marks: {},
    student_report: {},
    pdf_check: {},
    canvas_profile: {},
  };

  // 1. Canvas credentials
  try {
    const { host } = getCanvas();
    result.canvas_credentials = { ok: true, host };
  } catch (err: any) {
    result.canvas_credentials = { ok: false, error: err.message };
    return result;
  }

  const { host, headers } = getCanvas();

  // 2. Canvas profile (if student_id given)
  if (student_id) {
    try {
      const res = await fetch(`https://${host}/api/v1/users/${student_id}/profile`, { headers });
      if (res.ok) {
        const p = await res.json();
        result.canvas_profile = { ok: true, name: p.name, sis_user_id: p.sis_user_id, login_id: p.login_id };
      } else {
        result.canvas_profile = { ok: false, status: res.status };
      }
    } catch (err: any) {
      result.canvas_profile = { ok: false, error: err.message };
    }
  }

  // 3. SubjectMark records
  if (student_id && term && year) {
    try {
      const marks = await base44.asServiceRole.entities.SubjectMark.filter({
        student_id: String(student_id),
        year: Number(year),
        term: Number(term),
      });
      result.subject_marks = {
        ok: true,
        count: marks.length,
        subjects: marks.map((m: any) => ({
          subject_name: m.subject_name,
          score: m.score,
          grade_level: m.grade_level,
          curriculum: m.curriculum,
          phase: m.phase,
          canvas_score_source: m.canvas_score_source,
        })),
      };
    } catch (err: any) {
      result.subject_marks = { ok: false, error: err.message };
    }
  }

  // 4. StudentReport record
  const reportFilter: Record<string, any> = {};
  if (report_id) reportFilter.id = report_id;
  else if (student_id && term && year) {
    reportFilter.student_id = String(student_id);
    reportFilter.year = Number(year);
    reportFilter.term = Number(term);
  }

  if (Object.keys(reportFilter).length > 0) {
    try {
      const reports = await base44.asServiceRole.entities.StudentReport.filter(reportFilter);
      if (reports && reports.length > 0) {
        const r = reports[0];
        result.student_report = {
          ok: true,
          id: r.id,
          student_name: r.student_name,
          sis_id: r.sis_id,
          curriculum: r.curriculum,
          report_label: r.report_label,
          status: r.status,
          has_pdf_url: !!r.pdf_url,
          has_canvas_file_id: !!r.canvas_file_id,
          generated_at: r.generated_at,
        };
      } else {
        result.student_report = { ok: false, error: 'No report found for given filters' };
      }
    } catch (err: any) {
      result.student_report = { ok: false, error: err.message };
    }
  }

  // 5. PDF accessibility check
  if (result.student_report?.has_pdf_url) {
    try {
      const reports = await base44.asServiceRole.entities.StudentReport.filter(reportFilter);
      const pdfUrl = reports?.[0]?.pdf_url;
      if (pdfUrl) {
        const pdfRes = await fetch(pdfUrl, { method: 'HEAD' });
        result.pdf_check = { ok: pdfRes.ok, status: pdfRes.status, url_preview: pdfUrl.substring(0, 80) };
      }
    } catch (err: any) {
      result.pdf_check = { ok: false, error: err.message };
    }
  }

  // 6. Canvas enrollments check (counts active courses)
  if (student_id) {
    try {
      const res = await fetch(
        `https://${host}/api/v1/users/${student_id}/enrollments?type[]=StudentEnrollment&state[]=active&per_page=10`,
        { headers },
      );
      if (res.ok) {
        const data = await res.json();
        const sample = Array.isArray(data) ? data.slice(0, 3).map((e: any) => ({
          course_id: e.course_id,
          current_score: e.grades?.current_score,
          final_score: e.grades?.final_score,
        })) : [];
        result.canvas_enrollments = { ok: true, sample_count: sample.length, sample };
      } else {
        result.canvas_enrollments = { ok: false, status: res.status };
      }
    } catch (err: any) {
      result.canvas_enrollments = { ok: false, error: err.message };
    }
  }

  return result;
});
