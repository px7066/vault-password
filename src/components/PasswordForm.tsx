import React, { useState, useEffect } from 'react';
import { PasswordItem, Category } from '../types.ts';
import { generateId } from '../lib/utils.ts';
import { X, Globe, Server, Database, Save, Eye, EyeOff, Star } from 'lucide-react';
import { cn } from '../lib/utils.ts';

interface PasswordFormProps {
  item?: PasswordItem;
  activeCategory?: Category;
  onClose: () => void;
  onSave: (item: PasswordItem) => void;
}

export default function PasswordForm({ item, activeCategory = 'web', onClose, onSave }: PasswordFormProps) {
  const [formData, setFormData] = useState<Partial<PasswordItem>>({
    title: '',
    category: activeCategory,
    username: '',
    password: '',
    urlOrHost: '',
    notes: '',
    isFavorite: false,
  });
  
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (item) {
      setFormData(item);
    }
  }, [item]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title) return;

    const now = Date.now();
    onSave({
      id: item?.id || generateId(),
      title: formData.title,
      category: formData.category as Category,
      username: formData.username,
      password: formData.password,
      urlOrHost: formData.urlOrHost,
      notes: formData.notes,
      isFavorite: formData.isFavorite || false,
      createdAt: item?.createdAt || now,
      updatedAt: now,
    });
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6" onClick={handleBackdropClick}>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <h2 className="text-xl font-bold text-slate-800 tracking-tight">
            {item ? 'Edit Entry' : 'Add New Entry'}
          </h2>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          <form id="password-form" onSubmit={handleSubmit} className="space-y-5">
            {/* Category Selection */}
            <div className="grid grid-cols-3 gap-3">
              {(['web', 'server', 'middleware'] as Category[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFormData({ ...formData, category: cat })}
                  className={cn(
                    "flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-md border transition-all text-sm font-medium",
                    formData.category === cat 
                      ? "border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600" 
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  )}
                >
                  {cat === 'web' && <Globe size={20} />}
                  {cat === 'server' && <Server size={20} />}
                  {cat === 'middleware' && <Database size={20} />}
                  <span className="capitalize">{cat}</span>
                </button>
              ))}
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Production Database"
                  className="w-full px-4 py-2.5 bg-[#fafafa] border border-slate-200 rounded-md focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  {formData.category === 'web' ? 'URL' : 'Host / IP'}
                </label>
                <input
                  type="text"
                  value={formData.urlOrHost}
                  onChange={(e) => setFormData({ ...formData, urlOrHost: e.target.value })}
                  placeholder={formData.category === 'web' ? "https://example.com" : "1.2.3.4 or 1.2.3.4:2222"}
                  className="w-full px-4 py-2.5 bg-[#fafafa] border border-slate-200 rounded-md focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-slate-900 font-mono text-[15px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Username</label>
                  <input
                    type="text"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    className="w-full px-4 py-2.5 bg-[#fafafa] border border-slate-200 rounded-md focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono text-[15px] text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full px-4 py-2.5 bg-[#fafafa] border border-slate-200 rounded-md focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono text-[15px] pr-10 text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 rounded-md"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  className="w-full px-4 py-2.5 bg-[#fafafa] border border-slate-200 rounded-md focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-sm text-slate-900 resize-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, isFavorite: !formData.isFavorite })}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2 rounded-md border transition-all text-sm font-medium",
                    formData.isFavorite
                      ? "border-amber-400 bg-amber-50 text-amber-700 shadow-sm"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  )}
                >
                  <Star size={16} fill={formData.isFavorite ? "currentColor" : "none"} className={formData.isFavorite ? "text-amber-500" : ""} />
                  Mark as Favorite
                </button>
              </div>
            </div>
          </form>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-white shrink-0 flex justify-end gap-3 flex-wrap">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 font-semibold text-sm rounded-md transition-colors"
          >
            Cancel
          </button>
          <button
            form="password-form"
            type="submit"
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-md transition-colors flex items-center gap-2"
          >
            <Save size={16} />
            Save Entry
          </button>
        </div>
      </div>
    </div>
  );
}
