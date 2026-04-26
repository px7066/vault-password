import React, { useState, useEffect } from 'react';
import { PasswordItem, Category } from './types.ts';
import { encryptData, decryptData } from './lib/crypto.ts';
import UnlockScreen from './components/UnlockScreen.tsx';
import Sidebar from './components/Sidebar.tsx';
import PasswordList from './components/PasswordList.tsx';
import PasswordForm from './components/PasswordForm.tsx';
import DataManagementModal from './components/DataManagementModal.tsx';
import ServerManagementModal from './components/ServerManagementModal.tsx';
import { Lock, Search } from 'lucide-react';
import { generateId } from './lib/utils.ts';

const VAULT_STORAGE_KEY = 'vault_data';

export default function App() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [masterPassword, setMasterPassword] = useState('');
  const [items, setItems] = useState<PasswordItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<Category | 'all' | 'favorites'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<PasswordItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDataModalOpen, setIsDataModalOpen] = useState(false);
  const [managedServer, setManagedServer] = useState<PasswordItem | null>(null);

  // Check if vault exists
  const vaultExists = !!localStorage.getItem(VAULT_STORAGE_KEY);

  const handleUnlock = (password: string) => {
    const rawData = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!rawData) {
      // First time setup, just set the master password and empty vault
      setMasterPassword(password);
      setIsUnlocked(true);
      setItems([]);
      saveVault([], password);
      return true;
    }

    // Try to decrypt
    const decryptedStr = decryptData(rawData, password);
    if (decryptedStr) {
      try {
        const parsed = JSON.parse(decryptedStr);
        setItems(parsed);
        setMasterPassword(password);
        setIsUnlocked(true);
        return true;
      } catch (e) {
        return false;
      }
    }
    return false;
  };

  const handleLock = () => {
    setIsUnlocked(false);
    setMasterPassword('');
    setItems([]);
    setSelectedItem(null);
    setIsFormOpen(false);
  };

  const saveVault = (newItems: PasswordItem[], passwordStr = masterPassword) => {
    if (!passwordStr) return;
    const jsonStr = JSON.stringify(newItems);
    const encrypted = encryptData(jsonStr, passwordStr);
    localStorage.setItem(VAULT_STORAGE_KEY, encrypted);
    setItems(newItems);
  };

  const handleSaveItem = (item: PasswordItem) => {
    const isNew = !items.find(i => i.id === item.id);
    const newItems = isNew
      ? [...items, item]
      : items.map(i => (i.id === item.id ? item : i));
    saveVault(newItems);
    setIsFormOpen(false);
    setSelectedItem(null);
  };

  const handleDeleteItem = (id: string) => {
    saveVault(items.filter(i => i.id !== id));
    if (selectedItem?.id === id) {
      setSelectedItem(null);
    }
  };

  const handleToggleFavorite = (id: string) => {
    const newItems = items.map(item => 
      item.id === id ? { ...item, isFavorite: !item.isFavorite, updatedAt: Date.now() } : item
    );
    saveVault(newItems);
  };

  const handleImport = (importedData: Partial<PasswordItem>[]) => {
    const now = Date.now();
    const newItems = importedData.map(item => ({
      id: generateId(),
      title: item.title || 'Untitled',
      category: item.category as Category || 'web',
      username: item.username || '',
      password: item.password || '',
      urlOrHost: item.urlOrHost || '',
      notes: item.notes || '',
      isFavorite: !!item.isFavorite,
      createdAt: item.createdAt || now,
      updatedAt: now,
    }));

    saveVault([...items, ...newItems]);
  };

  if (!isUnlocked) {
    return <UnlockScreen onUnlock={handleUnlock} isNew={!vaultExists} />;
  }

  const filteredItems = items.filter(item => {
    let matchesCategory = activeCategory === 'all' || item.category === activeCategory;
    if (activeCategory === 'favorites') {
      matchesCategory = !!item.isFavorite;
    }
    const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (item.username || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.urlOrHost || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  }).sort((a, b) => {
    // Favorites first
    if (a.isFavorite && !b.isFavorite) return -1;
    if (!a.isFavorite && b.isFavorite) return 1;
    // Then by updatedAt descending
    return b.updatedAt - a.updatedAt;
  });

  return (
    <div className="flex h-screen w-full bg-slate-100 text-slate-800 overflow-hidden font-sans">
      <Sidebar 
        items={items}
        activeCategory={activeCategory} 
        onChangeCategory={setActiveCategory}
        onLock={handleLock}
        onOpenDataManagement={() => setIsDataModalOpen(true)}
      />
      <main className="flex-1 flex flex-col h-full bg-white relative">
        {/* Header */}
        <header className="h-16 border-b border-slate-200 flex items-center px-6 shrink-0 justify-between">
          <div className="flex-1 max-w-[400px] relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search name, URL, or IP..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-100 border-transparent rounded-lg focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-sm outline-none text-slate-600"
            />
          </div>
          <button 
            onClick={() => { setSelectedItem(null); setIsFormOpen(true); }}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-semibold text-sm transition-colors border-none cursor-pointer"
          >
            + New Entry
          </button>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8">
          {filteredItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400">
              {searchQuery ? (
                <>
                  <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                    <Search className="w-8 h-8 opacity-20" />
                  </div>
                  <p className="text-lg font-semibold text-slate-600">No matching items</p>
                  <p className="text-sm mt-1">Try adjusting your search or category filter.</p>
                </>
              ) : (
                <>
                  <Lock className="w-12 h-12 mb-4 opacity-50" />
                  <p className="text-lg font-medium">Your vault is empty</p>
                  <p className="text-sm">Click "New Entry" to store your first password or key.</p>
                </>
              )}
            </div>
          ) : (
            <PasswordList 
              items={filteredItems} 
              onEdit={(item) => { setSelectedItem(item); setIsFormOpen(true); }}
              onDelete={handleDeleteItem}
              onToggleFavorite={handleToggleFavorite}
              onManageServer={(item) => setManagedServer(item)}
            />
          )}
        </div>
      </main>

      {isFormOpen && (
        <PasswordForm 
          item={selectedItem!} 
          onClose={() => setIsFormOpen(false)} 
          onSave={handleSaveItem}
          activeCategory={activeCategory === 'all' ? 'web' : activeCategory}
        />
      )}

      {isDataModalOpen && (
        <DataManagementModal 
          items={items} 
          onClose={() => setIsDataModalOpen(false)} 
          onImport={handleImport} 
        />
      )}

      {managedServer && (
        <ServerManagementModal 
          item={managedServer} 
          onClose={() => setManagedServer(null)} 
        />
      )}
    </div>
  );
}
