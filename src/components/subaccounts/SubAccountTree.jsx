import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Folder, FolderOpen } from 'lucide-react';

function TreeNode({ node, childrenMap, level = 0 }) {
  const [open, setOpen] = useState(level < 1);
  const children = childrenMap.get(String(node.account_id)) || [];
  const hasChildren = children.length > 0;

  return (
    <div>
      <div
        className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-gray-50 cursor-pointer"
        style={{ paddingLeft: `${level * 20 + 8}px` }}
        onClick={() => hasChildren && setOpen(!open)}
      >
        {hasChildren ? (
          open ? <ChevronDown className="w-4 h-4 text-gray-500" /> : <ChevronRight className="w-4 h-4 text-gray-500" />
        ) : (
          <span className="w-4" />
        )}
        {hasChildren ? (
          open ? <FolderOpen className="w-4 h-4 text-amber-500" /> : <Folder className="w-4 h-4 text-amber-500" />
        ) : (
          <Folder className="w-4 h-4 text-gray-400" />
        )}
        <span className="text-sm font-medium text-gray-900">{node.name}</span>
        <span className="text-xs text-gray-400 font-mono">#{node.account_id}</span>
        {node.curriculum && level === 0 && (
          <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 font-semibold">
            {node.curriculum}
          </span>
        )}
        {node.phase && (
          <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
            {node.phase}
          </span>
        )}
      </div>
      {open && hasChildren && (
        <div>
          {children.map(child => (
            <TreeNode key={child.account_id} node={child} childrenMap={childrenMap} level={level + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SubAccountTree({ accounts, rootAccountId }) {
  // Build children map: parent_account_id -> [children]
  const childrenMap = new Map();
  for (const a of accounts) {
    const pid = String(a.parent_account_id);
    if (!childrenMap.has(pid)) childrenMap.set(pid, []);
    childrenMap.get(pid).push(a);
  }
  // Sort each bucket alphabetically
  for (const arr of childrenMap.values()) {
    arr.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }

  const topLevel = childrenMap.get(String(rootAccountId)) || accounts.filter(a => a.depth === 0);

  if (topLevel.length === 0) {
    return <p className="text-sm text-gray-500 p-4">No sub-accounts found. Run discovery first.</p>;
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      {topLevel.map(node => (
        <TreeNode key={node.account_id} node={node} childrenMap={childrenMap} level={0} />
      ))}
    </div>
  );
}