import { api } from '@/api/apiClient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

// Master list of pages that can be toggled. Keys must match route paths (no leading slash for non-root).
export const TOGGLEABLE_PAGES = [
  { key: 'dashboard', label: 'Dashboard', path: '/' },
  { key: 'students', label: 'Students', path: '/students' },
  { key: 'reports', label: 'Report Cards', path: '/reports' },
  { key: 'courses', label: 'Courses', path: '/courses' },
  { key: 'observers', label: 'Observers', path: '/staff' },
  { key: 'teacher-activity', label: 'Teacher Activity', path: '/teacher-activity' },
  { key: 'sub-accounts', label: 'Sub-Accounts', path: '/sub-accounts' },
  { key: 'teacher-enrollments', label: 'Teacher Enrollments', path: '/teacher-enrollments' },
];

async function fetchVisibilityRecord() {
  const list = await api.entities.PageVisibilitySettings.list();
  return list[0] || null;
}

export function usePageVisibility() {
  return useQuery({
    queryKey: ['page-visibility'],
    queryFn: async () => {
      const rec = await fetchVisibilityRecord();
      return { id: rec?.id || null, hidden_pages: rec?.hidden_pages || [] };
    },
    staleTime: 60 * 1000,
  });
}

export function useUpdatePageVisibility() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (hidden_pages) => {
      const existing = await fetchVisibilityRecord();
      if (existing) {
        return api.entities.PageVisibilitySettings.update(existing.id, { hidden_pages });
      }
      return api.entities.PageVisibilitySettings.create({ hidden_pages });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['page-visibility'] });
    },
  });
}