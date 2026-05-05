import React, { useState } from 'react';
import { ChevronDown, BookOpen, FileText, CheckCircle, Circle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

const ITEM_ICONS = {
  assignment: FileText,
  quiz: BookOpen,
  page: FileText,
  discussion: AlertCircle,
  file: FileText,
  video: BookOpen,
};

const getItemTypeColor = (type) => {
  switch (type?.toLowerCase()) {
    case 'assignment': return 'bg-orange-100 text-orange-700';
    case 'quiz': return 'bg-purple-100 text-purple-700';
    case 'page': return 'bg-blue-100 text-blue-700';
    case 'discussion': return 'bg-pink-100 text-pink-700';
    default: return 'bg-gray-100 text-gray-700';
  }
};

const getStatusColor = (isPublished) => {
  return isPublished 
    ? 'bg-green-100 text-green-700 border-green-300'
    : 'bg-gray-100 text-gray-700 border-gray-300';
};

const StatusBadge = ({ isPublished }) => (
  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border ${getStatusColor(isPublished)}`}>
    {isPublished ? (
      <>
        <CheckCircle className="w-3 h-3" />
        Published
      </>
    ) : (
      <>
        <Circle className="w-3 h-3" />
        Draft
      </>
    )}
  </span>
);

export default function CourseModuleViewer({ course }) {
  const [expandedModules, setExpandedModules] = useState({});

  if (!course) {
    return <div className="text-slate-500 text-sm">No course data available</div>;
  }

  const modules = course.modules || [];
  const hasModules = modules.length > 0;

  const toggleModule = (moduleId) => {
    setExpandedModules(prev => ({
      ...prev,
      [moduleId]: !prev[moduleId]
    }));
  };

  return (
    <div className="space-y-4">
      {!hasModules ? (
        <div className="bg-slate-50 rounded-lg border border-slate-200 p-8 text-center">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">No modules created yet</p>
        </div>
      ) : (
        modules.map(module => {
          const isExpanded = expandedModules[module.id];
          const itemCount = (module.items || []).length;
          const publishedItems = (module.items || []).filter(i => i.published).length;

          return (
            <div key={module.id} className="border border-slate-200 rounded-lg overflow-hidden bg-white hover:shadow-md transition-shadow">
              {/* Module Header */}
              <button
                onClick={() => toggleModule(module.id)}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <ChevronDown 
                    className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                  />
                  <div className="text-left min-w-0">
                    <h3 className="font-semibold text-slate-900 truncate">{module.name}</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {itemCount} item{itemCount !== 1 ? 's' : ''} • {publishedItems} published
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-4">
                  <StatusBadge isPublished={module.published} />
                </div>
              </button>

              {/* Module Items */}
              {isExpanded && itemCount > 0 && (
                <div className="border-t border-slate-200 bg-slate-50 divide-y divide-slate-200">
                  {(module.items || []).map((item, idx) => {
                    const ItemIcon = ITEM_ICONS[item.type?.toLowerCase()] || FileText;
                    return (
                      <div key={`${module.id}-${idx}`} className="px-6 py-4 hover:bg-slate-100 transition-colors flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4 flex-1 min-w-0">
                          <div className={`p-2 rounded-lg shrink-0 ${getItemTypeColor(item.type)}`}>
                            <ItemIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 text-sm truncate">{item.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5 capitalize">{item.type}</p>
                          </div>
                        </div>
                        <StatusBadge isPublished={item.published} />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Empty State */}
              {isExpanded && itemCount === 0 && (
                <div className="border-t border-slate-200 bg-slate-50 px-6 py-6 text-center">
                  <p className="text-slate-500 text-sm">No items in this module</p>
                </div>
              )}

              {/* Module Actions */}
              {isExpanded && (
                <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 flex gap-2">
                  <Button variant="outline" size="sm" className="text-xs">
                    View Module
                  </Button>
                  <Button variant="outline" size="sm" className="text-xs">
                    Edit
                  </Button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}