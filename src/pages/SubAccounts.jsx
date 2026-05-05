import React, { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/apiClient';
import { Loader2, Layers } from 'lucide-react';
import SubAccountTree from '@/components/subaccounts/SubAccountTree';

const PRIORITY_ORDER = ['CAPS', 'Remedial CAPS', 'Special Needs CAPS', 'Cambridge', 'Special Needs Cambridge', 'Special Needs'];

export default function SubAccounts() {
  const queryClient = useQueryClient();

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ['canvas-subaccounts'],
    queryFn: () => api.entities.CanvasSubAccount.list('', 1000),
    staleTime: 30000,
  });

  const rootAccountId = useMemo(() => {
    // Find the parent id that isn't itself in the list
    const ids = new Set(accounts.map(a => String(a.account_id)));
    for (const a of accounts) {
      const pid = String(a.parent_account_id);
      if (!ids.has(pid)) return pid;
    }
    return '1';
  }, [accounts]);

  // Priority curriculum summary
  const curriculumSummary = useMemo(() => {
    const topLevel = accounts.filter(a => String(a.parent_account_id) === String(rootAccountId));
    return PRIORITY_ORDER
      .map(curr => {
        const match = topLevel.find(a => a.curriculum === curr);
        if (!match) return null;
        const descendantCount = accounts.filter(a => a.path?.startsWith(match.name)).length;
        return { curriculum: curr, root: match, descendantCount };
      })
      .filter(Boolean);
  }, [accounts, rootAccountId]);

  const unclassified = accounts.filter(a => String(a.parent_account_id) === String(rootAccountId) && !a.curriculum);

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f4f6f9' }}>
      <div style={{ backgroundColor: '#0A2240' }} className="px-6 py-6 mb-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-white font-bold text-2xl md:text-3xl tracking-tight flex items-center gap-2">
              <Layers className="w-7 h-7" />
              Canvas Sub-Accounts
            </h1>
            <p className="text-blue-200 mt-1 text-base">
              Curriculum → Phase → Grade hierarchy from Canvas
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 md:px-6 pb-10">
        {isLoading ? (
          <div className="flex justify-center py-24">
            <Loader2 className="w-10 h-10 animate-spin" style={{ color: '#007A87' }} />
          </div>
        ) : accounts.length === 0 ? (
          <div className="text-center py-24">
            <Layers className="w-14 h-14 mx-auto opacity-20 text-gray-600 mb-3" />
            <p className="text-xl font-semibold text-gray-700">No sub-accounts yet</p>
            <p className="text-gray-500 text-sm mt-1">Sub-account data is synced automatically from Canvas.</p>
          </div>
        ) : (
          <>
            {/* Priority curriculum cards */}
            {curriculumSummary.length > 0 && (
              <div className="mb-6">
                <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-3">Priority curricula</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {curriculumSummary.map(({ curriculum, root, descendantCount }) => (
                    <div key={curriculum} className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-bold text-gray-900">{curriculum}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{root.name}</p>
                        </div>
                        <span className="text-xs font-mono text-gray-400">#{root.account_id}</span>
                      </div>
                      <p className="text-2xl font-bold mt-3" style={{ color: '#007A87' }}>
                        {descendantCount} <span className="text-xs font-normal text-gray-500">sub-accounts</span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Unclassified warning */}
            {unclassified.length > 0 && (
              <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
                <strong>{unclassified.length} top-level sub-account(s)</strong> couldn't be auto-classified: {unclassified.map(a => a.name).join(', ')}.
              </div>
            )}

            {/* Full tree */}
            <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-3">
              Full hierarchy ({accounts.length} sub-accounts)
            </h2>
            <SubAccountTree accounts={accounts} rootAccountId={rootAccountId} />
          </>
        )}
      </div>
    </div>
  );
}