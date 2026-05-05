import React from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Navy stat tile matching the Notifications page summary cards.
 * Clickable when href is provided.
 */
export default function StatCard({ title, value, icon: Icon, href }) {
  const navigate = useNavigate();
  const clickable = !!href;
  return (
    <div
      onClick={() => clickable && navigate(href)}
      className={`rounded-2xl p-5 flex items-center gap-4 shadow-md ${clickable ? 'cursor-pointer transition-all hover:opacity-90' : ''}`}
      style={{ backgroundColor: '#0A2240' }}
    >
      <div className="rounded-xl p-2" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}>
        {Icon && <Icon className="w-5 h-5 text-white" />}
      </div>
      <div>
        <p className="text-3xl font-bold text-white">{value}</p>
        <p className="text-blue-200 text-xs font-medium mt-0.5">{title}</p>
      </div>
    </div>
  );
}