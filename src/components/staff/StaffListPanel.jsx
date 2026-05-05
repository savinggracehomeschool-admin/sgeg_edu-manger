import React from 'react';
import { Search, Users } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export default function StaffListPanel({ staffList, selectedStaffId, onSelectStaff, searchTerm, onSearchChange }) {
  const filtered = staffList.filter(s =>
    s.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full bg-white rounded-lg border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 bg-white">
        <h3 className="text-sm font-semibold text-slate-900 mb-4">Staff Members</h3>
        <div className="relative">
          <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Search by name or email..."
            className="pl-9 h-9 text-sm bg-slate-50 border-slate-200"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <p className="text-xs text-slate-500 mt-2">{filtered.length} of {staffList.length}</p>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-slate-400">
            <Users className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-sm">No staff found</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map(staff => {
              const courseCount = staff.courses?.length || 0;
              const errorCount = staff.courses?.reduce((sum, c) => sum + (c.blockErrors?.length || 0), 0) || 0;

              return (
                <button
                  key={staff.id}
                  onClick={() => onSelectStaff(staff.id)}
                  className={cn(
                    'w-full text-left px-6 py-4 transition-colors border-l-4',
                    selectedStaffId === staff.id
                      ? 'bg-blue-50 border-l-blue-500'
                      : 'bg-white border-l-transparent hover:bg-slate-50'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{staff.full_name}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{staff.email}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-xs font-semibold text-slate-700">{courseCount}</p>
                        <p className="text-xs text-slate-500">courses</p>
                      </div>
                      {errorCount > 0 && (
                        <div className="w-6 h-6 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-xs font-bold">
                          {errorCount}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}