import React from 'react';

function initials(name) {
  if (!name) return '?';
  return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
}

export default function TeacherChips({ teachers, selected, onSelect }) {
  return (
    <div className="flex flex-wrap gap-2 mb-6">
      {/* All Staff chip */}
      <button
        onClick={() => onSelect('all')}
        className="flex items-center gap-2 px-4 py-2 rounded-full font-medium text-sm transition-all border-2"
        style={selected === 'all'
          ? { backgroundColor: '#0A2240', color: 'white', borderColor: '#0A2240' }
          : { backgroundColor: 'white', color: '#0A2240', borderColor: '#0A2240' }
        }
      >
        <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-gray-200 text-gray-600">
          All
        </span>
        All Staff
      </button>

      {teachers.map(name => {
        const isActive = selected === name;
        return (
          <button
            key={name}
            onClick={() => onSelect(name)}
            className="flex items-center gap-2 px-4 py-2 rounded-full font-medium text-sm transition-all border-2"
            style={isActive
              ? { backgroundColor: '#007A87', color: 'white', borderColor: '#007A87' }
              : { backgroundColor: 'white', color: '#374151', borderColor: '#D1D5DB' }
            }
          >
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
              style={{ backgroundColor: isActive ? 'rgba(255,255,255,0.3)' : '#0A2240' }}
            >
              {initials(name)}
            </span>
            {name}
          </button>
        );
      })}
    </div>
  );
}