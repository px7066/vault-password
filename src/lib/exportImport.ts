import * as XLSX from 'xlsx';
import { PasswordItem } from '../types';

export const exportToExcel = (items: PasswordItem[], filename = 'vault_export.xlsx') => {
  // Format items for export by stripping out sensitive internal IDs or just exporting raw format
  const dataToExport = items.map(item => ({
    Title: item.title,
    Category: item.category,
    Username: item.username || '',
    Password: item.password || '',
    URL_or_Host: item.urlOrHost || '',
    Notes: item.notes || '',
    Favorite: item.isFavorite ? 'Yes' : 'No',
    CreatedAt: new Date(item.createdAt).toLocaleString(),
    UpdatedAt: new Date(item.updatedAt).toLocaleString()
  }));

  const worksheet = XLSX.utils.json_to_sheet(dataToExport);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Passwords');

  // Trigger download (works in web browsers and Electron webviews)
  XLSX.writeFile(workbook, filename);
};

export const exportToJSON = (items: PasswordItem[], filename = 'vault_backup.json') => {
  const dataStr = JSON.stringify(items, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const exportToCSV = (items: PasswordItem[], filename = 'vault_export.csv') => {
  const dataToExport = items.map(item => ({
    Title: item.title,
    Category: item.category,
    Username: item.username || '',
    Password: item.password || '',
    URL_or_Host: item.urlOrHost || '',
    Notes: item.notes || '',
    Favorite: item.isFavorite ? 'Yes' : 'No'
  }));

  const worksheet = XLSX.utils.json_to_sheet(dataToExport);
  const csvStr = XLSX.utils.sheet_to_csv(worksheet);

  const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
};

export const importFromExcelOrCSV = (file: File): Promise<Partial<PasswordItem>[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const json = XLSX.utils.sheet_to_json(worksheet);

        // Map the parsed JSON back into items structure
        const importedItems: Partial<PasswordItem>[] = json.map((row: any) => ({
          title: row.Title || row.title || 'Imported Entry',
          category: (row.Category || row.category || 'web').toLowerCase(),
          username: row.Username || row.username || '',
          password: row.Password || row.password || '',
          urlOrHost: row.URL_or_Host || row.urlOrHost || row.url || '',
          notes: row.Notes || row.notes || '',
          isFavorite: row.Favorite === 'Yes' || row.favorite === 'true' || !!row.isFavorite,
        }));

        resolve(importedItems);
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = (err) => {
      reject(err);
    };

    reader.readAsBinaryString(file);
  });
};

export const importFromJSON = (file: File): Promise<PasswordItem[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const items = JSON.parse(content);
        if (Array.isArray(items)) {
          resolve(items);
        } else {
          reject(new Error('Invalid backup file format: Root must be an array.'));
        }
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsText(file);
  });
};
