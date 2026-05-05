import React, { useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/api/apiClient';
import { CAPS_GRADES, CAMBRIDGE_GRADES, GRADE_ORDER, detectGradeFromText } from '@/lib/termConfig';
import { useQuery } from '@tanstack/react-query';
import { Search, BookOpen, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import PageHeader from '../components/shared/PageHeader';
import EmptyState from '../components/shared/EmptyState';
import CurriculumTree from '../components/courses/CurriculumTree';

const CURRICULUM_ORDER = [
  'Special Needs',
  'CAPS',
  'Assessment Only',
  'Special Needs CAPS',
  'Remedial',
  'Cambridge',
  'Other'
];


// Map sub-account to canonical curriculum + phase + grade.
// Grade is derived from the sub-account hierarchy first (reliable structured data),
// not from free-text course title parsing.
function classifySubAccount(sa) {
  const name = (sa.name || '').trim();
  const path = sa.path || '';

  let curriculum = sa.curriculum || '';
  let phase = sa.phase || '';

  if (/Assessment Only/i.test(name)) {
    curriculum = 'Assessment Only';
  }

  if (!curriculum) {
    if (/Special Needs CAPS|SNCAPS/i.test(path)) curriculum = 'Special Needs CAPS';
    else if (/Special Needs|SNC/i.test(path)) curriculum = 'Special Needs';
    else if (/Remedial/i.test(path)) curriculum = 'Remedial';
    else if (/Cambridge/i.test(path)) curriculum = 'Cambridge';
    else if (/Assessment Only/i.test(path)) curriculum = 'Assessment Only';
    else if (/CAPS/i.test(path)) curriculum = 'CAPS';
  }

  if (curriculum === 'Remedial CAPS') curriculum = 'Remedial';

  if (!phase) {
    if (/foundation/i.test(name)) phase = 'Foundation Phase';
    else if (/intermediate/i.test(name)) phase = 'Intermediate Phase';
    else if (/senior/i.test(name)) phase = 'Senior Phase';
    else if (/\bFET\b/i.test(name)) phase = 'FET Phase';
    else if (/\bprimary\b/i.test(name)) phase = 'Primary';
    else if (/upper\s*secondary/i.test(name)) phase = 'Secondary';
    else if (/\bsecondary\b/i.test(name)) phase = 'Secondary';
    else if (/\bIGCSE\b/i.test(name)) phase = 'IGCSE';
    else if (/assessment\s*only/i.test(name)) phase = 'Assessment Only';
  }

  if (phase === 'FET') phase = 'FET Phase';

  // Grade: check sub-account name first, then walk up the path segments
  const grade = detectGradeFromText(name) || detectGradeFromText(path);

  return { curriculum: curriculum || 'Other', phase: phase || 'Other', grade: grade || null };
}

export default function Courses() {
  // Filters are stored in URL params so they survive navigation (back button, linking)
  const [searchParams, setSearchParams] = useSearchParams();
  const search          = searchParams.get('q')          || '';
  const curriculumFilter = searchParams.get('curriculum') || 'all';
  const gradeFilter     = searchParams.get('grade')       || 'all';

  const setFilter = useCallback((key, value) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (!value || value === 'all') next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const { data: activeCourses = [], isLoading: loadingCourses } = useQuery({
    queryKey: ['canvas-active-courses'],
    queryFn: () => api.entities.CanvasActiveCourses.list('-created_date', 2000),
    staleTime: 5 * 60 * 1000, // courses don't change mid-session
  });

  const { data: subAccounts = [], isLoading: loadingSA } = useQuery({
    queryKey: ['sub-accounts'],
    queryFn: () => api.entities.CanvasSubAccount.list('-created_date', 200),
    staleTime: 30 * 60 * 1000, // sub-accounts almost never change
  });

  const isLoading = loadingCourses || loadingSA;

  const saMap = useMemo(() => {
    const m = {};
    subAccounts.forEach(sa => {
      const classified = classifySubAccount(sa);
      m[String(sa.account_id)] = { ...sa, ...classified };
    });
    return m;
  }, [subAccounts]);

  const courses = useMemo(() => {
    return activeCourses.map(c => {
      const sa = saMap[String(c.sub_account_id)];
      // Grade comes from sub-account hierarchy (structured Canvas data) — more reliable.
      // Fall back to parsing the course title only if the sub-account gives nothing.
      const grade = sa?.grade || detectGradeFromText(c.course_name);
      return {
        id: c.course_id,
        title: c.course_name || `Course ${c.course_id}`,
        status: 'active',
        sub_account_id: String(c.sub_account_id || ''),
        curriculum: sa?.curriculum || 'Other',
        phase: sa?.phase || 'Other',
        grade,
        sync_status: c.sync_status,
      };
    });
  }, [activeCourses, saMap]);

  // Grade tabs — only show grades that have courses, in canonical order
  const availableGrades = useMemo(() => {
    const set = new Set(courses.map(c => c.grade).filter(Boolean));
    return GRADE_ORDER.filter(g => set.has(g));
  }, [courses]);

  // Grade counts for badges
  const gradeCounts = useMemo(() => {
    const counts = { all: courses.length };
    for (const c of courses) {
      if (c.grade) counts[c.grade] = (counts[c.grade] || 0) + 1;
    }
    return counts;
  }, [courses]);

  const filtered = useMemo(() => {
    return courses.filter(c => {
      const matchSearch = !search || c.title?.toLowerCase().includes(search.toLowerCase());
      const matchCurriculum = curriculumFilter === 'all' || c.curriculum === curriculumFilter;
      const matchGrade = gradeFilter === 'all' || c.grade === gradeFilter;
      return matchSearch && matchCurriculum && matchGrade;
    });
  }, [courses, search, curriculumFilter, gradeFilter]);

  const grouped = useMemo(() => {
    const tree = {};
    filtered.forEach(c => {
      const cur = c.curriculum || 'Other';
      const ph = c.phase || 'Other';
      if (!tree[cur]) tree[cur] = {};
      if (!tree[cur][ph]) tree[cur][ph] = [];
      tree[cur][ph].push(c);
    });
    return tree;
  }, [filtered]);

  const sortedCurricula = useMemo(() => {
    return Object.keys(grouped).sort((a, b) => {
      const ai = CURRICULUM_ORDER.indexOf(a);
      const bi = CURRICULUM_ORDER.indexOf(b);
      if (ai === -1 && bi === -1) return a.localeCompare(b);
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });
  }, [grouped]);

  const availableCurricula = useMemo(() => {
    const set = new Set(courses.map(c => c.curriculum));
    return CURRICULUM_ORDER.filter(c => set.has(c));
  }, [courses]);

  return (
    <div>
      <PageHeader
        title="Courses"
        description={`${courses.length} total courses across all curricula`}
      />

      <div className="max-w-6xl mx-auto px-4 md:px-6">
        {/* Search + curriculum dropdown */}
        <div className="flex flex-wrap gap-3 mb-4">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search courses..."
              value={search}
              onChange={e => setFilter('q', e.target.value)}
              className="pl-9 rounded-xl bg-white border-gray-200"
            />
          </div>
          <Select value={curriculumFilter} onValueChange={v => setFilter('curriculum', v)}>
            <SelectTrigger className="w-48 rounded-xl">
              <SelectValue placeholder="All Curricula" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Curricula</SelectItem>
              {availableCurricula.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Grade / Year filter tabs */}
        {!isLoading && availableGrades.length > 0 && (
          <div className="mb-5 overflow-x-auto">
            <div className="flex gap-1.5 items-center min-w-max pb-1">
              {/* All tab */}
              <button
                onClick={() => setFilter('grade', 'all')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  gradeFilter === 'all'
                    ? 'bg-[#0A2240] text-white shadow-sm'
                    : 'bg-white text-gray-500 border border-gray-200 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                All
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${gradeFilter === 'all' ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                  {gradeCounts.all}
                </span>
              </button>

              {/* CAPS grades */}
              {availableGrades.filter(g => CAPS_GRADES.includes(g)).map(grade => {
                const active = gradeFilter === grade;
                return (
                  <button key={grade} onClick={() => setFilter('grade', grade)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[#007A87] text-white shadow-sm'
                        : 'bg-white text-gray-500 border border-gray-200 hover:border-gray-300 hover:text-gray-700'
                    }`}
                  >
                    {grade}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${active ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                      {gradeCounts[grade] || 0}
                    </span>
                  </button>
                );
              })}

              {/* Divider between CAPS and Cambridge — only if both exist */}
              {availableGrades.some(g => CAPS_GRADES.includes(g)) && availableGrades.some(g => CAMBRIDGE_GRADES.includes(g)) && (
                <div className="h-5 w-px bg-gray-200 mx-1 shrink-0" />
              )}

              {/* Cambridge years + IGCSE */}
              {availableGrades.filter(g => CAMBRIDGE_GRADES.includes(g)).map(grade => {
                const active = gradeFilter === grade;
                return (
                  <button key={grade} onClick={() => setFilter('grade', grade)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-violet-700 text-white shadow-sm'
                        : 'bg-white text-gray-500 border border-gray-200 hover:border-gray-300 hover:text-gray-700'
                    }`}
                  >
                    {grade}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${active ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                      {gradeCounts[grade] || 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-10 h-10 animate-spin" style={{ color: '#007A87' }} />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState title="No courses found" description="Try adjusting your search or filters." icon={BookOpen} />
        ) : (
          <div className="space-y-4 pb-10">
            {sortedCurricula.map(curriculum => (
              <CurriculumTree
                key={curriculum}
                curriculumName={curriculum}
                phases={grouped[curriculum]}
                defaultOpen={gradeFilter !== 'all' || curriculumFilter !== 'all' || sortedCurricula.length <= 3}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
