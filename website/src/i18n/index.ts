import { en } from './en';
import { pl, type Dict } from './pl';

export type Lang = 'pl' | 'en';
export const isLang = (v: unknown): v is Lang => v === 'pl' || v === 'en';

export const dicts: Record<Lang, Dict> = { pl, en };
export type { Dict } from './pl';
