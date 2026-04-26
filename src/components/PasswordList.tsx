import React, { useState } from 'react';
import { PasswordItem } from '../types.ts';
import { Globe, Server, Database, Copy, Edit2, ExternalLink, Check, Trash2, Star, Terminal } from 'lucide-react';
import { cn } from '../lib/utils.ts';

interface PasswordListProps {
  items: PasswordItem[];
  onEdit: (item: PasswordItem) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onManageServer?: (item: PasswordItem) => void;
}

export default function PasswordList({ items, onEdit, onDelete, onToggleFavorite, onManageServer }: PasswordListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (text: string | undefined, id: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getIcon = (category: string) => {
    switch (category) {
      case 'web': return <Globe className="text-blue-500" size={20} />;
      case 'server': return <Server className="text-purple-500" size={20} />;
      case 'middleware': return <Database className="text-amber-500" size={20} />;
      default: return <Globe className="text-slate-500" size={20} />;
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
      {items.map((item) => (
        <div 
          key={item.id} 
          className="group relative bg-white border border-slate-200 rounded-lg p-5 hover:bg-slate-50/50 transition-all flex flex-col"
        >
          <div className="absolute top-4 right-4 flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={() => onToggleFavorite(item.id)}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                item.isFavorite ? "text-amber-500 bg-amber-50" : "text-slate-400 hover:text-amber-500 hover:bg-amber-50"
              )}
              title={item.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
            >
              <Star size={16} fill={item.isFavorite ? "currentColor" : "none"} />
            </button>
            <button 
              onClick={() => onEdit(item)}
              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
              title="Edit"
            >
              <Edit2 size={16} />
            </button>
            {item.category === 'server' && onManageServer && (
              <button 
                onClick={() => onManageServer(item)}
                className="p-1.5 text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-all"
                title="Quick SSH & SFTP"
              >
                <Terminal size={16} />
              </button>
            )}
            <button 
              onClick={() => {
                if (window.confirm('Are you sure you want to delete this item?')) {
                  onDelete(item.id);
                }
              }}
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
              title="Delete"
            >
              <Trash2 size={16} />
            </button>
          </div>

          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-slate-50 rounded-lg">
              {getIcon(item.category)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-slate-800 text-[14px] leading-tight truncate max-w-[180px]" title={item.title}>
                  {item.title}
                </h3>
                {item.isFavorite && (
                  <Star size={12} className="text-amber-500 fill-amber-500 shrink-0" />
                )}
              </div>
              {item.urlOrHost && (
                <a 
                  href={item.urlOrHost.startsWith('http') ? item.urlOrHost : `https://${item.urlOrHost}`}
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-xs text-slate-500 hover:text-blue-500 flex items-center gap-1 mt-0.5 truncate"
                >
                  {item.urlOrHost}
                  <ExternalLink size={10} />
                </a>
              )}
            </div>
          </div>

          <div className="space-y-3 mt-2 flex-grow">
            {item.username && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-slate-500 uppercase tracking-wide">Username / Access Key</span>
                <div className="flex items-center border border-slate-200 rounded-md bg-[#fafafa] px-3.5 py-2.5">
                  <span className="flex-1 text-[15px] font-mono text-slate-800 truncate">
                    {item.username}
                  </span>
                  <button 
                    onClick={() => handleCopy(item.username, `user-${item.id}`)}
                    className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 ml-3 shrink-0"
                  >
                    {copiedId === `user-${item.id}` ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            {item.password && (
              <div className="flex flex-col gap-1.5 mt-4">
                <span className="text-[12px] font-semibold text-slate-500 uppercase tracking-wide">Password / Secret Key</span>
                <div className="flex items-center border border-slate-200 rounded-md bg-[#fafafa] px-3.5 py-2.5">
                  <span className="flex-1 text-[15px] font-mono text-slate-800 truncate tracking-widest">
                    ••••••••••••
                  </span>
                  <button 
                    onClick={() => handleCopy(item.password, `pass-${item.id}`)}
                    className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 ml-3 shrink-0"
                  >
                    {copiedId === `pass-${item.id}` ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
            
            {item.notes && (
              <div className="mt-5 pt-4 border-t border-slate-200">
                <p className="text-sm text-slate-500 line-clamp-3 bg-[#fafafa] p-3 border border-slate-200 rounded-md">{item.notes}</p>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
