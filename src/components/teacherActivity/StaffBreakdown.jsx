import React from 'react';
import { FileText, FolderOpen, Layers } from 'lucide-react';

export default function StaffBreakdown({ activities = [], monitoredStaff = [] }) {
  const staffMap = new Map();
  monitoredStaff.forEach(staff => {
    staffMap.set(staff.name, {
      name: staff.name,
      activities: [],
      counts: { pages: 0, files: 0, modules: 0, other: 0 }
    });
  });

  // Populate with activities
  activities.forEach(a => {
    if (!a.teacherName) return;
    const staff = staffMap.get(a.teacherName);
    if (!staff) return;
    
    staff.activities.push(a);
    
    if (a.type === 'page') staff.counts.pages++;
    else if (a.type === 'file') staff.counts.files++;
    else if (['module', 'module_item', 'quiz', 'video', 'external_url', 'discussion'].includes(a.type)) {
      staff.counts.modules++;
    } else {
      staff.counts.other++;
    }
  });

  // Sort by total activity
  const staffList = Array.from(staffMap.values())
    .filter(s => s.activities.length > 0)
    .sort((a, b) => b.activities.length - a.activities.length);

  if (staffList.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        No activity recorded for this period
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {staffList.map(staff => (
        <div
          key={staff.name}
          className="rounded-2xl p-6 border-2"
          style={{ borderColor: '#0A2240', backgroundColor: 'white' }}
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold text-gray-900">{staff.name}</h3>
            <div className="text-3xl font-bold" style={{ color: '#007A87' }}>
              {staff.activities.length}
            </div>
          </div>
          <p className="text-gray-600 text-sm mb-5">activity items</p>

          {/* Activity type breakdown */}
          <div className="space-y-3 mb-6 pb-6 border-b border-gray-200">
            {staff.counts.pages > 0 && (
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4" style={{ color: '#007A87' }} />
                  <span className="text-gray-700">Pages & Content</span>
                </div>
                <span className="font-semibold text-gray-900">{staff.counts.pages}</span>
              </div>
            )}
            {staff.counts.files > 0 && (
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" style={{ color: '#007A87' }} />
                  <span className="text-gray-700">Files & Resources</span>
                </div>
                <span className="font-semibold text-gray-900">{staff.counts.files}</span>
              </div>
            )}
            {staff.counts.modules > 0 && (
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4" style={{ color: '#007A87' }} />
                  <span className="text-gray-700">Modules & Quizzes</span>
                </div>
                <span className="font-semibold text-gray-900">{staff.counts.modules}</span>
              </div>
            )}
          </div>

          {/* Recent activities */}
          <p className="text-xs font-semibold text-gray-600 uppercase mb-3">Recent activity</p>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {staff.activities.slice(0, 5).map(activity => (
              <div key={activity.id} className="text-xs text-gray-600 p-2 rounded bg-gray-50">
                <div className="font-medium text-gray-900">{activity.action}</div>
                <div className="text-gray-500 truncate">{activity.title}</div>
                <div className="text-gray-400 text-xs mt-1">{activity.courseName}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}