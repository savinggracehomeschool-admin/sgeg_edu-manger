import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { serve, requireAuth } from '../_shared/utils.ts';

serve(createClientFromRequest, async (_req, base44) => {
  await requireAuth(base44);

  const [missingCache, ungradedCache, lateCache] = await Promise.all([
    base44.asServiceRole.entities.CanvasCache.filter({ cache_key: 'missing' }),
    base44.asServiceRole.entities.CanvasCache.filter({ cache_key: 'ungraded' }),
    base44.asServiceRole.entities.CanvasCache.filter({ cache_key: 'late' }),
  ]);

  async function loadCacheFile(cache: any[]): Promise<any[]> {
    if (!cache?.length || !cache[0].data_json) return [];
    try {
      const res = await fetch(cache[0].data_json);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch { return []; }
  }

  const [missing, ungraded, late] = await Promise.all([
    loadCacheFile(missingCache),
    loadCacheFile(ungradedCache),
    loadCacheFile(lateCache),
  ]);

  return {
    missing, ungraded, late,
    counts: {
      missing: missing.length, ungraded: ungraded.length, late: late.length,
      total: missing.length + ungraded.length + late.length,
    },
  };
});
