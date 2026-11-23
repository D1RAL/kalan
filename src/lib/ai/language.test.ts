import { describe, expect, it } from 'vitest';
import { SAMPLE_EN, SAMPLE_FR } from '../../features/study-material/sampleNotes';
import { detectLanguage } from './language';

describe('detectLanguage', () => {
  it('recognizes the sample notes', () => {
    expect(detectLanguage(SAMPLE_EN.text)).toBe('en');
    expect(detectLanguage(SAMPLE_FR.text)).toBe('fr');
  });

  it('works on very short notes', () => {
    expect(detectLanguage('I love my new school. My new teacher is very kind with us.')).toBe('en');
    expect(detectLanguage("L'eau bout à 100 °C au niveau de la mer.")).toBe('fr');
  });

  it('handles French elisions', () => {
    expect(detectLanguage("L'indépendance de la Côte d'Ivoire est proclamée en 1960.")).toBe('fr');
  });

  it('returns null when there is no language signal', () => {
    expect(detectLanguage('E = mc2 ; 6 CO2 + 6 H2O → C6H12O6')).toBeNull();
  });
});
