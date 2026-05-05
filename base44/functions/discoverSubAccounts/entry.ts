import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth, getCanvas, fetchAll, sleep } from '../_shared/utils.ts';

function classifyCurriculum(name: string): string | null {
  const n = name.toLowerCase();
  if (n.includes('special needs caps')) return 'Special Needs CAPS';
  if (n.includes('special needs cambridge')) return 'Special Needs Cambridge';
  if (n.includes('special needs')) return 'Special Needs';
  if (n.includes('remedial')) return 'Remedial';
  if (n.includes('cambridge')) return 'Cambridge';
  if (n.includes('caps')) return 'CAPS';
  return null;
}

function classifyPhase(name: string): string | null {
  const n = name.toLowerCase();
  if (n.includes('foundation')) return 'Foundation Phase';
  if (n.includes('intermediate')) return 'Intermediate Phase';
  if (n.includes('senior')) return 'Senior Phase';
  if (n.includes('fet') || n.includes('further education')) return 'FET';
  if (n.includes('cambridge')) return 'Cambridge';
  return null;
}

serve(createClientFromRequest, async (_req, base44) => {
  await requireAuth(base44, { admin: true, scheduled: true });
  const { baseUrl, headers } = getCanvas();

  const rawAccounts: any[] = await fetchAll(
    `${baseUrl}/accounts/1/sub_accounts?recursive=true&per_page=100`,
    headers, 200,
  );

  if (rawAccounts.length === 0) {
    return { error: 'No sub-accounts returned from Canvas' };
  }

  const byId = new Map<string, any>(rawAccounts.map(a => [String(a.id), a]));

  function getDepth(accountId: string, visited = new Set<string>()): number {
    if (visited.has(accountId)) return 0;
    visited.add(accountId);
    const acc = byId.get(accountId);
    if (!acc || !acc.parent_account_id || String(acc.parent_account_id) === '1') return 0;
    return 1 + getDepth(String(acc.parent_account_id), visited);
  }

  function getPath(accountId: string, visited = new Set<string>()): string {
    if (visited.has(accountId)) return '';
    visited.add(accountId);
    const acc = byId.get(accountId);
    if (!acc) return '';
    const parentPath = acc.parent_account_id && String(acc.parent_account_id) !== '1'
      ? getPath(String(acc.parent_account_id), visited)
      : '';
    return parentPath ? `${parentPath}/${acc.name}` : acc.name;
  }

  const existing = await base44.asServiceRole.entities.CanvasSubAccount.list();
  const existingMap = new Map<string, any>(existing.map((e: any) => [String(e.account_id), e]));

  let created = 0, updated = 0;

  for (const acc of rawAccounts) {
    const accountId = String(acc.id);
    const depth = getDepth(accountId);
    const path = getPath(accountId);

    let curriculum: string | null = null;
    let phase: string | null = null;
    for (const part of path.split('/')) {
      if (!curriculum) curriculum = classifyCurriculum(part);
      if (!phase) phase = classifyPhase(part);
    }

    const payload: Record<string, any> = {
      account_id: accountId,
      parent_account_id: String(acc.parent_account_id || '1'),
      name: acc.name || '',
      depth,
      path,
    };
    if (curriculum) payload.curriculum = curriculum;
    if (phase) payload.phase = phase;

    try {
      const rec = existingMap.get(accountId);
      if (rec) {
        await base44.asServiceRole.entities.CanvasSubAccount.update(rec.id, payload);
        updated++;
      } else {
        await base44.asServiceRole.entities.CanvasSubAccount.create(payload);
        created++;
      }
      await sleep(50);
    } catch (err: any) {
      console.error(`Failed to upsert sub-account ${accountId}:`, err.message);
    }
  }

  return { success: true, total: rawAccounts.length, created, updated, synced_at: new Date().toISOString() };
});
