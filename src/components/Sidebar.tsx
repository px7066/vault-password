import React from 'react';
import { Category, PasswordItem } from '../types.ts';
import { Globe, Server, Database, Shield, LogOut, Star } from 'lucide-react';
import { cn } from '../lib/utils.ts';

interface SidebarProps {
  items: PasswordItem[];
  activeCategory: Category | 'all' | 'favorites';
  onChangeCategory: (category: Category | 'all' | 'favorites') => void;
  onLock: () => void;
  onOpenDataManagement: () => void;
}

export default function Sidebar({ items, activeCategory, onChangeCategory, onLock, onOpenDataManagement }: SidebarProps) {
  const counts = {
    all: items.length,
    favorites: items.filter(i => i.isFavorite).length,
    web: items.filter(i => i.category === 'web').length,
    server: items.filter(i => i.category === 'server').length,
    middleware: items.filter(i => i.category === 'middleware').length,
  };

  const navItems: { id: Category | 'all' | 'favorites'; label: string; icon: React.ReactNode }[] = [
    { id: 'all', label: 'All Items', icon: <Shield size={18} /> },
    { id: 'favorites', label: 'Favorites', icon: <Star size={18} /> },
    { id: 'web', label: 'Websites', icon: <Globe size={18} /> },
    { id: 'server', label: 'Servers', icon: <Server size={18} /> },
    { id: 'middleware', label: 'Middleware', icon: <Database size={18} /> },
  ];

  return (
    <aside className="w-[240px] bg-slate-50 border-r border-slate-200 flex flex-col select-none">
      <div className="p-6 border-b border-slate-200 flex items-center gap-2 drag-region">
        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 shadow-sm flex items-center justify-center overflow-hidden no-drag">
          <img src="/icon.svg" alt="Logo" className="w-6 h-6" referrerPolicy="no-referrer" />
        </div>
        <span className="font-bold text-[18px] text-blue-600 tracking-tight">VaultMaster</span>
      </div>

      <nav className="flex-1 py-4">
        <div className="px-6 pb-2 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
          Categories
        </div>
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onChangeCategory(item.id)}
            className={cn(
              "w-full flex items-center justify-between px-6 py-2.5 text-sm transition-colors border-l-[3px]",
              activeCategory === item.id 
                ? "bg-blue-50 text-blue-600 border-blue-600 font-medium" 
                : "text-slate-800 border-transparent hover:bg-slate-100"
            )}
          >
            <div className="flex items-center gap-3">
              {item.icon}
              {item.label}
            </div>
            <span className={cn(
              "text-[10px] px-2 py-0.5 rounded-full font-bold",
              activeCategory === item.id ? "bg-blue-200/50 text-blue-700" : "bg-slate-200 text-slate-600"
            )}>
              {counts[item.id]}
            </span>
          </button>
        ))}
      </nav>

      <div className="p-6 border-t border-slate-200 space-y-2">
        <button
          onClick={onOpenDataManagement}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 text-slate-600 hover:bg-slate-100 hover:text-slate-800 rounded-md font-semibold text-sm transition-colors border border-transparent hover:border-slate-300"
        >
          <Database size={16} />
          Data Management
        </button>
        <button
          onClick={onLock}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-600 rounded-md font-semibold text-sm transition-colors"
        >
          <LogOut size={16} />
          Lock Vault
        </button>
      </div>
    </aside>
  );
}
