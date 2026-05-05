import React, { useState } from 'react';
import { api } from '@/api/apiClient';
import { ChevronDown, ChevronUp, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DebugPanel({ monitoredStaff = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [debugData, setDebugData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [syncLogs, setSyncLogs] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const loadDebugData = async () => {
    setIsLoading(true);
    try {
      const res = await api.functions.invoke('debugTeacherActivitySync', {});
      setDebugData(res.data);
      setIsOpen(true);
    } catch (err) {
      alert('Error loading debug data: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFreshSync = async () => {
    setIsSyncing(true);
    setSyncLogs([]);
    try {
      setSyncLogs(prev => [...prev, { msg: '🔄 Clearing cache and running fresh sync...', type: 'info' }]);
      const syncRes = await api.functions.invoke('freshSyncTeacherActivity', {});
      setSyncLogs(prev => [...prev, { msg: `✅ Sync complete: ${syncRes.data.total} records after filtering`, type: 'success' }]);

      setSyncLogs(prev => [...prev, { msg: '🔄 Loading diagnostic data...', type: 'info' }]);
      const debugRes = await api.functions.invoke('debugTeacherActivitySync', {});
      setDebugData(debugRes.data);
      setSyncLogs(prev => [...prev, { msg: '✅ Debug panel ready', type: 'success' }]);
      setIsOpen(true);
    } catch (err) {
      setSyncLogs(prev => [...prev, { msg: `❌ Error: ${err.message}`, type: 'error' }]);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="mb-6 border border-border rounded-xl overflow-hidden bg-card">
      {/* Header */}
      <div
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted transition-colors"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-2">
          <span className="text-lg">🔧</span>
          <span className="font-semibold">Debug Panel</span>
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </div>

      {/* Content */}
      {isOpen && (
        <div className="border-t border-border p-4 space-y-4">
          {/* Action buttons */}
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={loadDebugData}
              disabled={isLoading}
              variant="outline"
              className="gap-2"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Load Debug Data
            </Button>
            <Button
              onClick={handleFreshSync}
              disabled={isSyncing}
              variant="outline"
              className="gap-2"
            >
              {isSyncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Run Fresh Sync + Debug
            </Button>
          </div>

          {/* Sync logs */}
          {syncLogs.length > 0 && (
            <div className="bg-muted p-3 rounded-lg text-xs font-mono space-y-1">
              <p className="font-bold text-muted-foreground mb-2">Sync Log:</p>
              {syncLogs.map((log, i) => (
                <p key={i} className={log.type === 'error' ? 'text-destructive' : log.type === 'success' ? 'text-emerald-500' : 'text-muted-foreground'}>
                  {log.msg}
                </p>
              ))}
            </div>
          )}

          {/* Debug data sections */}
          {debugData && (
            <div className="space-y-4">
              {/* Section 1: Last Sync Report */}
              <div className="bg-muted/50 p-4 rounded-lg border border-border">
                <h3 className="font-bold mb-3">📊 Last Sync Report</h3>
                <div className="text-xs space-y-2 font-mono">
                  <p>🕐 Last synced: {debugData.syncedAt ? new Date(debugData.syncedAt).toLocaleString() : 'Never'}</p>
                  <p>📦 Total raw records cached: {debugData.rawRecordsCount}</p>
                  <div className="mt-3 font-bold">Records per staff member:</div>
                  {monitoredStaff.map(staff => (
                    <p key={staff.canvasId} className={debugData.countsPerStaff[staff.canvasId] > 0 ? 'text-emerald-500' : 'text-destructive'}>
                      ID {String(staff.canvasId).padStart(4)} ({staff.name.padEnd(15)}) → {debugData.countsPerStaff[staff.canvasId] ?? 0} records
                    </p>
                  ))}
                </div>
              </div>

              {/* Section 2: Canvas API Response Check */}
              <div className="bg-muted/50 p-4 rounded-lg border border-border">
                <h3 className="font-bold mb-3">🔌 Canvas API Response Check</h3>
                <div className="text-xs space-y-3 font-mono">
                  {monitoredStaff.map(staff => {
                    const result = debugData.staffTestResults?.[staff.canvasId] || { tests: {} };
                    return (
                      <div key={staff.canvasId} className="border-b border-border pb-2 last:border-0">
                        <p className="font-bold">{staff.name} (ID {staff.canvasId})</p>
                        {result.tests.page_views && (
                          <p className={result.tests.page_views.status === 'success' ? 'text-emerald-500' : 'text-destructive'}>
                            {result.tests.page_views.status === 'success'
                              ? `✅ page_views: ${result.tests.page_views.count} records`
                              : `❌ page_views: ${result.tests.page_views.message}`}
                          </p>
                        )}
                        {result.tests.audit && (
                          <p className={result.tests.audit.status === 'success' ? 'text-emerald-500' : 'text-destructive'}>
                            {result.tests.audit.status === 'success'
                              ? `✅ audit: ${result.tests.audit.count} records`
                              : `❌ audit: ${result.tests.audit.message}`}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 3: Raw Data Sample */}
              <div className="bg-muted/50 p-4 rounded-lg border border-border">
                <h3 className="font-bold mb-3">📋 Raw Data Sample (First 5 records)</h3>
                <pre className="text-xs overflow-auto max-h-64 font-mono bg-background p-3 rounded border border-border">
                  {JSON.stringify(debugData.rawSample, null, 2)}
                </pre>
              </div>

              {/* Section 4: Filter Check */}
              <div className="bg-muted/50 p-4 rounded-lg border border-border">
                <h3 className="font-bold mb-3">🔍 Filter Check (First 20 records)</h3>
                <div className="overflow-x-auto">
                  <table className="text-xs w-full font-mono">
                    <thead className="border-b border-border">
                      <tr>
                        <th className="text-left p-2">Canvas ID</th>
                        <th className="text-left p-2">Stored Name</th>
                        <th className="text-left p-2">Is Monitored?</th>
                        <th className="text-left p-2">Mapped Name</th>
                      </tr>
                    </thead>
                    <tbody>
                      {debugData.filterCheck.map((row, i) => (
                        <tr key={i} className="border-b border-border/50">
                          <td className="p-2">{row.canvasUserId}</td>
                          <td className="p-2">{row.teacherName}</td>
                          <td className={`p-2 ${row.isMonitored ? 'text-emerald-500' : 'text-destructive'}`}>
                            {row.isMonitored ? '✅ Yes' : '❌ No'}
                          </td>
                          <td className="p-2">{row.matchedName || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}