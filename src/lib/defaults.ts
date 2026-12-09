import type { AccountType, CategoryKind } from './types';

export interface DefaultCategory {
  key: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  fa: string;
  en: string;
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { key: 'salary', kind: 'income', icon: '💼', color: '#2ee59d', fa: 'حقوق', en: 'Salary' },
  { key: 'business', kind: 'income', icon: '🏢', color: '#3fd0d4', fa: 'کسب‌وکار', en: 'Business' },
  { key: 'freelance', kind: 'income', icon: '💻', color: '#4f7cff', fa: 'فریلنس', en: 'Freelance' },
  { key: 'gift', kind: 'income', icon: '🎁', color: '#ffb82e', fa: 'هدیه', en: 'Gift' },
  { key: 'investment', kind: 'income', icon: '📈', color: '#a07cff', fa: 'سرمایه‌گذاری', en: 'Investment' },
  { key: 'other_income', kind: 'income', icon: '➕', color: '#e9a28b', fa: 'سایر درآمدها', en: 'Other income' },
  { key: 'food', kind: 'expense', icon: '🍽️', color: '#ffb82e', fa: 'خوراک', en: 'Food' },
  { key: 'shopping', kind: 'expense', icon: '🛍️', color: '#4f7cff', fa: 'خرید', en: 'Shopping' },
  { key: 'transport', kind: 'expense', icon: '🚌', color: '#3fd0d4', fa: 'حمل و نقل', en: 'Transportation' },
  { key: 'housing', kind: 'expense', icon: '🏠', color: '#a07cff', fa: 'مسکن', en: 'Housing' },
  { key: 'internet', kind: 'expense', icon: '🌐', color: '#6a5cf6', fa: 'اینترنت', en: 'Internet' },
  { key: 'phone', kind: 'expense', icon: '📱', color: '#5b8def', fa: 'تلفن', en: 'Phone' },
  { key: 'education', kind: 'expense', icon: '🎓', color: '#2ee59d', fa: 'آموزش', en: 'Education' },
  { key: 'entertainment', kind: 'expense', icon: '🎬', color: '#ff7a9a', fa: 'سرگرمی', en: 'Entertainment' },
  { key: 'health', kind: 'expense', icon: '🩺', color: '#ff5c6c', fa: 'سلامت', en: 'Health' },
  { key: 'bills', kind: 'expense', icon: '🧾', color: '#c084fc', fa: 'قبوض و خدمات', en: 'Bills' },
  { key: 'travel', kind: 'expense', icon: '✈️', color: '#38bdf8', fa: 'سفر', en: 'Travel' },
  { key: 'personal', kind: 'expense', icon: '🙂', color: '#e9a28b', fa: 'شخصی', en: 'Personal' },
  { key: 'other_expense', kind: 'expense', icon: '📦', color: '#94a3b8', fa: 'سایر هزینه‌ها', en: 'Other expenses' }
];

export const ACCOUNT_TYPES: Array<{ type: AccountType; icon: string }> = [
  { type: 'bank', icon: '🏦' },
  { type: 'card', icon: '💳' },
  { type: 'cash', icon: '💵' },
  { type: 'savings', icon: '🐖' },
  { type: 'personal', icon: '👛' },
  { type: 'other', icon: '📁' }
];

export const ACCOUNT_COLORS = ['#6a5cf6', '#2ee59d', '#4f7cff', '#ff5c6c', '#ffb82e', '#3fd0d4', '#a07cff', '#e9a28b', '#ff7a1a', '#94a3b8'];

export const CATEGORY_ICONS = ['🍽️', '🛒', '🛍️', '🚌', '🚗', '⛽', '🏠', '💡', '🌐', '📱', '🎓', '📚', '🎬', '🎮', '🩺', '💊', '🧾', '✈️', '🏖️', '🙂', '👕', '💇', '🐾', '👶', '🎁', '☕', '🍕', '🏋️', '🔧', '📦', '💼', '🏢', '💻', '📈', '💰', '🪙', '🏦', '➕'];

export const DONUT_PALETTE = ['#4f7cff', '#ff5c6c', '#ffb82e', '#a07cff', '#3fd0d4', '#e9a28b'];
