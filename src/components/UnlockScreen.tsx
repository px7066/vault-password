import React, { useState } from 'react';
import { Lock, KeyRound, ShieldAlert } from 'lucide-react';

interface UnlockScreenProps {
  onUnlock: (password: string) => boolean;
  isNew: boolean;
}

export default function UnlockScreen({ onUnlock, isNew }: UnlockScreenProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isNew) {
      if (password !== confirmPassword) {
        setError('Passwords do not match');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters');
        return;
      }
    }

    const success = onUnlock(password);
    if (!success && !isNew) {
      setError('Incorrect master password. Please verify and try again.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 font-sans p-6 text-slate-800">
      <div className="w-full max-w-md bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
        <div className="px-8 pt-8 pb-8 flex flex-col items-center text-center">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-md flex items-center justify-center mb-6">
            {isNew ? <ShieldAlert size={24} /> : <KeyRound size={24} />}
          </div>
          <h1 className="text-2xl font-bold tracking-tight mb-2">
            {isNew ? 'Setup Vault' : 'Unlock Vault'}
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            {isNew 
              ? 'Create a strong master password. This password will encrypt all your data locally and cannot be recovered if lost.'
              : 'Enter your master password to access your encrypted web, server, and middleware credentials.'}
          </p>

          {error && (
            <div className="mb-6 bg-red-50 text-red-600 text-sm py-2 px-3 rounded-lg w-full text-left font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="w-full space-y-4">
            <div>
              <input
                type="password"
                placeholder="Master Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                className="w-full px-4 py-2.5 bg-[#fafafa] border border-slate-200 rounded-md focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono text-[15px]"
              />
            </div>
            
            {isNew && (
              <div>
                <input
                  type="password"
                  placeholder="Confirm Master Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-2.5 bg-[#fafafa] border border-slate-200 rounded-md focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono text-[15px]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={!password || (isNew && !confirmPassword)}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed text-white font-semibold rounded-md transition-colors flex justify-center items-center gap-2"
            >
              {isNew ? 'Create Vault' : (
                <>
                  <Lock size={18} />
                  Unlock
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
