import React from 'react';

/**
 * Shared navy header band used across every page.
 * Matches the Notifications page design:
 *   - full-width #0A2240 navy band
 *   - white title, light-blue subtitle
 *   - right-aligned actions slot
 */
export default function PageHeader({ title, description, actions }) {
  return (
    <div style={{ backgroundColor: '#0A2240' }} className="px-6 py-6 -mx-4 md:-mx-6 lg:-mx-8 -mt-4 md:-mt-6 lg:-mt-8 mb-6">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-white font-bold text-2xl md:text-3xl tracking-tight">{title}</h1>
          {description && <p className="text-blue-200 mt-1 text-base">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-3">{actions}</div>}
      </div>
    </div>
  );
}