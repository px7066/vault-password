import React, { useRef, useState } from 'react';
import { PasswordItem } from '../types';
import { Download, Upload, X, FileSpreadsheet, FileText, FileJson } from 'lucide-react';
import { exportToExcel, exportToCSV, exportToJSON, importFromExcelOrCSV, importFromJSON } from '../lib/exportImport';

interface DataManagementModalProps {
  items: PasswordItem[];
  onClose: () => void;
  onImport: (newItems: Partial<PasswordItem>[]) => void;
}

export default function DataManagementModal({ items, onClose, onImport }: DataManagementModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>('');

  const handleExportExcel = () => exportToExcel(items);
  const handleExportCSV = () => exportToCSV(items);
  const handleExportJSON = () => exportToJSON(items);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;

      const importedData = await importFromExcelOrCSV(file);
      onImport(importedData);
      onClose();
    } catch (err) {
      setError('Failed to import file. Please make sure it is a valid Excel or CSV file.');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleJSONChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;

      const importedData = await importFromJSON(file);
      onImport(importedData);
      onClose();
    } catch (err) {
      setError('Failed to import backup. Please make sure it is a valid JSON file.');
    }
    if (jsonInputRef.current) jsonInputRef.current.value = '';
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800 tracking-tight">Data & Config Management</h2>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto max-h-[80vh]">
          {error && (
            <div className="bg-red-50 text-red-600 px-4 py-3 rounded-md text-sm font-medium">
              {error}
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-widest mb-3">Backup & Export</h3>
            <div className="grid grid-cols-3 gap-3">
              <button 
                onClick={handleExportJSON}
                className="flex flex-col items-center gap-2 p-3 border border-slate-200 bg-[#fafafa] hover:bg-slate-50 hover:border-blue-400 rounded-md transition-all text-xs font-medium text-slate-700"
              >
                <FileJson className="text-orange-500" size={20} />
                JSON Backup
              </button>
              
              <button 
                onClick={handleExportExcel}
                className="flex flex-col items-center gap-2 p-3 border border-slate-200 bg-[#fafafa] hover:bg-slate-50 hover:border-blue-400 rounded-md transition-all text-xs font-medium text-slate-700"
              >
                <FileSpreadsheet className="text-green-600" size={20} />
                Excel
              </button>
              
              <button 
                onClick={handleExportCSV}
                className="flex flex-col items-center gap-2 p-3 border border-slate-200 bg-[#fafafa] hover:bg-slate-50 hover:border-blue-400 rounded-md transition-all text-xs font-medium text-slate-700"
              >
                <FileText className="text-blue-500" size={20} />
                CSV
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-widest mb-3">Restore & Import</h3>
            
            <div className="flex flex-col gap-3">
              <div className="space-y-2">
                <p className="text-xs text-slate-500 font-medium">Import from Full JSON Backup:</p>
                <button 
                  onClick={() => jsonInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md transition-all font-semibold text-sm shadow-sm"
                >
                  <Upload size={16} />
                  Restore JSON Backup
                </button>
                <input 
                  type="file" 
                  ref={jsonInputRef} 
                  className="hidden" 
                  accept=".json"
                  onChange={handleJSONChange}
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs text-slate-500 font-medium">Import from Spreadsheet (CSV/Excel):</p>
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 border border-dashed border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-md transition-all font-semibold text-sm"
                >
                  <FileSpreadsheet size={16} />
                  Import from CSV/Excel
                </button>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  className="hidden" 
                  accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                  onChange={handleFileChange}
                />
              </div>
            </div>

            <p className="text-[10px] text-slate-400 mt-4 leading-relaxed">
              * Note: Importing will merge data with your current vault. Backups contain unencrypted data if you have already unlocked the vault, so keep your exported files secure.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
