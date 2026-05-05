import { useState } from 'react';
import { api } from '@/api/apiClient';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, Upload, Edit2, Loader2, CheckCircle2, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import ReportCardPreview from '../components/reports/ReportCardPreview';

const statusColors = {
  draft:     'bg-amber-100 text-amber-700',
  complete:  'bg-blue-100 text-blue-700',
  published: 'bg-emerald-100 text-emerald-700',
};

export default function ReportDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editingComments, setEditingComments] = useState(false);
  const [comments, setComments] = useState('');
  const [uploading, setUploading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [canvasFolder, setCanvasFolder] = useState(null);

  const { data: report, isLoading: loadingReport } = useQuery({
    queryKey: ['report-detail', id],
    queryFn: async () => {
      const all = await api.entities.StudentReport.filter({ id });
      return all.length > 0 ? all[0] : null;
    },
  });

  const { data: marks = [] } = useQuery({
    queryKey: ['report-marks', id, report?.student_id, report?.year],
    queryFn: async () => {
      return await api.entities.SubjectMark.filter({
        student_id: report.student_id,
        year: report.year,
      });
    },
    enabled: !!report,
  });

  const handleSaveComments = async () => {
    await api.entities.StudentReport.update(id, { teacher_comments: comments });
    queryClient.invalidateQueries({ queryKey: ['report-detail', id] });
    setEditingComments(false);
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      if (editingComments) {
        await api.entities.StudentReport.update(id, { teacher_comments: comments });
        setEditingComments(false);
      }
      await api.functions.invoke('generateReportPDF', { report_id: id });
      queryClient.invalidateQueries({ queryKey: ['report-detail', id] });
      toast({
        title: 'Success',
        description: 'PDF generated successfully',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to generate PDF',
        variant: 'destructive',
      });
    } finally {
      setRegenerating(false);
    }
  };

  const handleUpload = async () => {
    setUploading(true);
    try {
      let pdfUrl = report.pdf_url;

      // If PDF hasn't been generated yet, generate it server-side first
      if (!pdfUrl) {
        await api.functions.invoke('generateReportPDF', {
          report_id: id,
        });
        // Wait a moment for DB to sync, then refresh
        await new Promise(resolve => setTimeout(resolve, 500));
        const updated = await api.entities.StudentReport.get(id);
        pdfUrl = updated.pdf_url;
        if (!pdfUrl) {
          throw new Error('PDF generation failed. Please try again.');
        }
        queryClient.setQueryData(['report-detail', id], updated);
      }

      const res = await api.functions.invoke('uploadReportToCanvasWithFolders', {
        reportId: id,
        studentId: report.student_id,
        term: report.term,
        year: report.year,
        pdfUrl,
        fileName: `Report_Term${report.term}_${report.year}.pdf`,
      });

      if (res.data?.folderUrl) {
        setCanvasFolder(res.data.folderUrl);
      }

      toast({
        title: 'Success',
        description: 'Report uploaded to Canvas successfully',
      });

      queryClient.invalidateQueries({ queryKey: ['report-detail', id] });
    } catch (error) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to upload report',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
    }
  };

  if (loadingReport) {
    return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>;
  }

  if (!report) {
    return <div className="text-center py-16 text-muted-foreground">Report not found.</div>;
  }

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate('/reports')} className="mb-6 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Reports
      </Button>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold">{report.student_name}</h1>
          <div className="flex items-center gap-2 mt-1">
            {report.dob && <><span className="text-sm text-muted-foreground">DOB: {report.dob}</span><span className="text-muted-foreground">·</span></>}
            {report.curriculum && <><span className="text-sm text-muted-foreground">{report.curriculum}</span><span className="text-muted-foreground">·</span></>}
            {report.phase && <><span className="text-sm text-muted-foreground">{report.phase}</span><span className="text-muted-foreground">·</span></>}
            <span className="text-sm text-muted-foreground">{report.report_label || `Term ${report.term} ${report.year}`}</span>
            <Badge className={cn('text-xs', statusColors[report.status] || 'bg-slate-100')}>{report.status}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
           <Button onClick={handleRegenerate} disabled={regenerating} className="gap-2">
             {regenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
             Download PDF
           </Button>
           <Button
             variant="outline"
             onClick={handleUpload}
             disabled={uploading || regenerating}
             className="gap-2"
           >
             {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
             Upload to Canvas
           </Button>
         </div>
      </div>

      {/* Canvas upload status */}
      {report.canvas_file_id && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Uploaded to Canvas</span>
          </div>
          {canvasFolder && (
            <a href={canvasFolder} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-medium">
              View Folder <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Teacher Comments */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold">Teacher's Comments</p>
          <Button variant="ghost" size="sm" onClick={() => { setComments(report.teacher_comments || ''); setEditingComments(!editingComments); }}>
            <Edit2 className="w-3.5 h-3.5 mr-1" /> {editingComments ? 'Cancel' : 'Edit'}
          </Button>
        </div>
        {editingComments ? (
          <div className="space-y-2">
            <Textarea value={comments} onChange={e => setComments(e.target.value)} rows={4} className="rounded-xl" />
            <Button size="sm" onClick={handleSaveComments}>Save Comments</Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground bg-muted/30 rounded-xl p-3">
            {report.teacher_comments || 'No comments added yet.'}
          </p>
        )}
      </div>

      {/* Report Preview */}
      <ReportCardPreview
        student={{ full_name: report.student_name }}
        dob={report.dob}
        curriculum={report.curriculum}
        term={report.term}
        year={report.year}
        marks={marks}
        comments={report.teacher_comments}
        reportLabel={report.report_label}
        generated_at={report.generated_at}
      />
    </div>
  );
}