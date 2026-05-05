import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { SyncProvider } from '@/lib/SyncContext';
import ErrorBoundary from '@/components/ErrorBoundary';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';

import Login from './pages/Login';
import AppLayout from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';
import Students from './pages/Students';
import StudentDetail from './pages/StudentDetail';
import StudentCourseDetail from './pages/StudentCourseDetail';
import EnrollmentDetail from './pages/EnrollmentDetail';
import Courses from './pages/Courses';
import CourseDetail from './pages/CourseDetail';
import StaffPage from './pages/StaffPage';
import StaffDashboard from './pages/StaffDashboard';
import StaffDetail from './pages/StaffDetail';
import StaffConfirmed from './pages/StaffConfirmed';
import TermAnalytics from './pages/TermAnalytics';
import Reports from './pages/Reports';
import ReportNew from './pages/ReportNew';
import ReportDetail from './pages/ReportDetail';
import Notifications from './pages/Notifications';
import TeacherActivityMonitor from './pages/TeacherActivityMonitor';
import Settings from './pages/Settings';
import SubAccounts from './pages/SubAccounts';
import TeacherEnrollments from './pages/TeacherEnrollments';
import BulkManager from './pages/BulkManager';
import QuizBuilderHome from './pages/quiz/QuizBuilderHome';
import CreateQuiz from './pages/quiz/CreateQuiz';
import QuizEditor from './pages/quiz/QuizEditor';
import QuizPlayer from './pages/quiz/QuizPlayer';
import WeeklyUpload from './pages/quiz/WeeklyUpload';
import WeeklyResults from './pages/quiz/WeeklyResults';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (authError?.type === 'auth_required') {
    return <Login />;
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Navigate to="/staff-dashboard" replace />} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/:id" element={<StudentDetail />} />
        <Route path="/students/:studentId/course/:courseId" element={<StudentCourseDetail />} />
        <Route path="/students/:id/enrollment/:enrollmentId" element={<EnrollmentDetail />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/courses/:id" element={<CourseDetail />} />
        <Route path="/staff" element={<StaffPage />} />
        <Route path="/staff-dashboard" element={<StaffDashboard />} />
        <Route path="/staff-dashboard/:id" element={<StaffDetail />} />
        <Route path="/staff-dashboard/:id/confirmed" element={<StaffConfirmed />} />
        <Route path="/staff-dashboard/term/:termNumber" element={<TermAnalytics />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/reports/new" element={<ReportNew />} />
        <Route path="/reports/:id" element={<ReportDetail />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/teacher-activity" element={<TeacherActivityMonitor />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/sub-accounts" element={<SubAccounts />} />
        <Route path="/teacher-enrollments" element={<TeacherEnrollments />} />
        <Route path="/bulk-manager" element={<BulkManager />} />
        <Route path="/quiz-builder" element={<QuizBuilderHome />} />
        <Route path="/quiz-builder/create" element={<CreateQuiz />} />
        <Route path="/quiz-builder/edit/:id" element={<QuizEditor />} />
        <Route path="/quiz-builder/play/:id/:question" element={<QuizPlayer />} />
        <Route path="/quiz-builder/weekly-upload" element={<WeeklyUpload />} />
        <Route path="/quiz-builder/weekly/:id" element={<WeeklyResults />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <QueryClientProvider client={queryClientInstance}>
          <SyncProvider>
            <Router>
              <ErrorBoundary>
                <AuthenticatedApp />
              </ErrorBoundary>
            </Router>
            <Toaster />
          </SyncProvider>
        </QueryClientProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}

export default App