import React from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { useSyncContext } from '@/lib/SyncContext';

/**
 * A reusable sync button that is aware of all global sync states.
 *
 * Props:
 *  - syncType: which mutation to trigger ('submissions' | 'staff' | 'teacherEnrollments' | 'teacherActivity' | 'subAccounts')
 *  - label: button text when idle (default: "Sync from Canvas")
 *  - syncingLabel: button text when syncing (default: "Syncing…")
 *  - mutateArgs: optional args passed to mutation.mutate()
 *  - className: optional extra classes
 */
export default function GlobalSyncButton({
  syncType = 'submissions',
  label = 'Sync from Canvas',
  syncingLabel = 'Syncing…',
  mutateArgs,
  className = '',
}) {
  const ctx = useSyncContext();

  const mutationMap = {
    submissions: ctx.submissionsSyncMutation,
    staff: ctx.staffSyncMutation,
    teacherEnrollments: ctx.teacherEnrollmentsSyncMutation,
    teacherActivity: ctx.teacherActivitySyncMutation,
    subAccounts: ctx.subAccountSyncMutation,
  };

  const mutation = mutationMap[syncType];
  const isBusy = ctx.isAnySyncing;
  const isThisSyncing = mutation?.isPending;

  const handleClick = () => {
    if (isBusy) return;
    mutation.mutate(mutateArgs ?? {});
  };

  // Determine what to show
  let displayLabel = label;
  let icon = <RefreshCw className="w-5 h-5" />;

  if (isThisSyncing) {
    displayLabel = syncingLabel;
    icon = <Loader2 className="w-5 h-5 animate-spin" />;
  } else if (isBusy) {
    displayLabel = 'Sync in progress…';
    icon = <Loader2 className="w-5 h-5 animate-spin" />;
  }

  return (
    <button
      onClick={handleClick}
      disabled={isBusy}
      className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-base transition-all disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      style={{
        backgroundColor: isBusy ? '#ccc' : '#007A87',
        color: 'white',
      }}
    >
      {icon}
      {displayLabel}
    </button>
  );
}