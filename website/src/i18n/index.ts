import { en } from './en';
import { pl, type Dict } from './pl';
import type { Lang } from './pickLang';

export const dicts: Record<Lang, Dict> = { pl, en };
export type { Dict } from './pl';
export { isLang, pickLang, type Lang } from './pickLang';
