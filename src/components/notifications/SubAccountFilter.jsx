import React, { useMemo } from 'react';

const PRIORITY_ORDER = [
  'CAPS',
  'Remedial CAPS',
  'Special Needs CAPS',
  'Cambridge',
  'Special Needs Cambridge',
  'Special Needs',
];

/**
 * Two cascading dropdowns:
 *   1. Curriculum (top-level sub-account)
 *   2. Sub-account (any descendant of the chosen curriculum, e.g. Phase or Grade)
 *
 * Value passed up is a single sub-account id (or 'all').
 */
export default function SubAccountFilter({ subAccounts, rootAccountId, curriculumValue, onCurriculumChange, subAccountValue, onSubAccountChange }) {
  // Top-level accounts = children of root, grouped by curriculum label
  const topLevelByCurriculum = new Map();
  for (const a of subAccounts) {
    if (String(a.parent_account_id) === String(rootAccountId) && a.curriculum) {
      topLevelByCurriculum.set(a.curriculum, a);
    }
  }

  // Curricula in priority order
  const curriculaAvailable = PRIORITY_ORDER.filter(c => topLevelByCurriculum.has(c));

  // Descendants of currently selected curriculum
  const descendants = useMemo(() => {
    if (curriculumValue === 'all') return [];
    const root = topLevelByCurriculum.get(curriculumValue);
    if (!root) return [];
    // Build parent map, then collect everything under root
    const children = new Map();
    for (const a of subAccounts) {
      const pid = String(a.parent_account_id);
      if (!children.has(pid)) children.set(pid, []);
      children.get(pid).push(a);
    }
    const out = [];
    const walk = (id) => {
      const kids = children.get(String(id)) || [];
      for (const k of kids) {
        out.push(k);
        walk(k.account_id);
      }
    };
    walk(root.account_id);
    // Sort: phase first (depth 1), then grade (deeper), alphabetical within each
    out.sort((a, b) => (a.depth - b.depth) || (a.name || '').localeCompare(b.name || ''));
    return out;
  }, [curriculumValue, subAccounts, topLevelByCurriculum]);

  return (
    <>
      <select
        value={curriculumValue}
        onChange={(e) => {
          onCurriculumChange(e.target.value);
          onSubAccountChange('all');
        }}
        className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-400 min-w-[180px]"
      >
        <option value="all">All Curricula</option>
        {curriculaAvailable.map(c => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>

      <select
        value={subAccountValue}
        onChange={(e) => onSubAccountChange(e.target.value)}
        disabled={curriculumValue === 'all' || descendants.length === 0}
        className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-400 min-w-[200px] disabled:opacity-50"
      >
        <option value="all">All Sub-Accounts</option>
        {descendants.map(a => (
          <option key={a.account_id} value={a.account_id}>
            {'\u00A0\u00A0'.repeat(a.depth - 1)}{a.name}
          </option>
        ))}
      </select>
    </>
  );
}