/** Languages Kalan configures the on-device session for (see `capabilities.ts`). */
export type NoteLanguage = 'en' | 'fr';

export const LANGUAGE_NAMES: Readonly<Record<NoteLanguage, string>> = {
  en: 'English',
  fr: 'French',
};

// Frequent function words that are unambiguous between the two languages
// ("a", "on", "or", "plus"... exist in both and are left out).
const FRENCH = new Set(
  'le la les des du de un une et est sont que qui dans pour pas sur au aux avec ce cette ces il elle ils elles nous vous par son sa ses leur leurs être été mais où ne se lui'.split(
    ' ',
  ),
);
const ENGLISH = new Set(
  'the and is are of to in an that it with for was were this by be he she they we you from at but not have has which their its my our your'.split(
    ' ',
  ),
);

/**
 * Detects whether notes are written in English or French by counting frequent function words.
 * Small models follow "write in French" far more reliably than "write in the language of the
 * notes" when their session accepts several languages.
 *
 * @returns null when the text gives no signal (e.g. only numbers or formulas).
 */
export function detectLanguage(text: string): NoteLanguage | null {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  let french = 0;
  let english = 0;
  for (const word of words.slice(0, 3000)) {
    if (FRENCH.has(word)) french += 1;
    else if (ENGLISH.has(word)) english += 1;
  }
  if (french === 0 && english === 0) return null;
  return french > english ? 'fr' : 'en';
}
