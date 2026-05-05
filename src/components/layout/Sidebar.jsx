import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { UserCog, BarChart2, FileText, Users, Settings, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getCurrentTeachingWeek } from '@/lib/termConfig';

export default function Sidebar({ isOpen, onToggle }) {
  const location = useLocation();
  const currentWeek = getCurrentTeachingWeek();
  const currentTerm = currentWeek?.term || 1;

  const navItems = [
    { key: 'staff-dashboard', label: 'Staff Dashboard', icon: UserCog, path: '/staff-dashboard' },
    { key: 'term-analytics', label: `Term ${currentTerm} Analytics`, icon: BarChart2, path: `/staff-dashboard/term/${currentTerm}` },
    { key: 'students', label: 'Students', icon: Users, path: '/students' },
    { key: 'reports', label: 'Reports', icon: FileText, path: '/reports' },
    { key: 'settings', label: 'Settings', icon: Settings, path: '/settings' },
  ];

  const visibleItems = navItems;

  return (
    <>
      {isOpen &&
      <div className="fixed inset-0 bg-black/30 z-40 lg:hidden" onClick={onToggle} />
      }
      <aside className={cn(
        "fixed top-0 left-0 h-full z-50 bg-card border-r border-border transition-transform duration-300 flex flex-col",
        "w-64 lg:translate-x-0",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex items-center gap-3 px-6 h-16 border-b border-border">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center">
            
          </div>
          <span className="font-bold text-lg tracking-tight">EduManager</span>
          <button onClick={onToggle} className="ml-auto lg:hidden">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {visibleItems.map((item) => {
            const isTermAnalytics = location.pathname.startsWith('/staff-dashboard/term/');
            const isActive =
              item.key === 'term-analytics'
                ? isTermAnalytics
                : item.key === 'staff-dashboard'
                ? location.pathname === '/staff-dashboard' || (location.pathname.startsWith('/staff-dashboard') && !isTermAnalytics)
                : location.pathname.startsWith(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => window.innerWidth < 1024 && onToggle()}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                  isActive ?
                  "bg-primary text-primary-foreground shadow-md shadow-primary/25" :
                  "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}>
                
                <item.icon className="w-[18px] h-[18px]" />
                {item.label}
              </Link>);

          })}
        </nav>
      </aside>
    </>);

}