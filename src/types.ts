export type Category = 'web' | 'server' | 'middleware';

export interface PasswordItem {
  id: string;
  title: string;
  category: Category;
  username?: string;
  password?: string;
  urlOrHost?: string;
  notes?: string;
  isFavorite?: boolean;
  createdAt: number;
  updatedAt: number;
}
