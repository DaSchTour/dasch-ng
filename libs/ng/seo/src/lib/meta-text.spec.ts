import { pageTitle, toMetaDescription } from './meta-text';

describe('pageTitle', () => {
  it('appends the brand when it fits', () => {
    expect(pageTitle('Pricing', 'Example')).toBe('Pricing | Example');
    expect(pageTitle('Pricing', 'Example', { separator: ' - ' })).toBe('Pricing - Example');
  });

  it('keeps only the title when the result would be too long', () => {
    const title = 'x'.repeat(55);
    expect(pageTitle(title, 'Example')).toBe(title);
    expect(pageTitle('Pricing', 'Example', { max: 10 })).toBe('Pricing');
  });

  it('allows exactly max characters and counts code points', () => {
    expect(pageTitle('ab', 'cd', { max: 7 })).toBe('ab | cd');
    expect(pageTitle('😀', '😀', { max: 5 })).toBe('😀 | 😀');
  });

  it('handles empty parts and whitespace', () => {
    expect(pageTitle('', 'Example')).toBe('Example');
    expect(pageTitle('Pricing', ' ')).toBe('Pricing');
    expect(pageTitle(' A \n B ', 'C')).toBe('A B | C');
  });
});

describe('toMetaDescription', () => {
  it('returns null for empty text', () => {
    expect(toMetaDescription('')).toBeNull();
    expect(toMetaDescription(' \n\t ')).toBeNull();
  });

  it('collapses whitespace and keeps short text', () => {
    expect(toMetaDescription('  Hello \n\n  world  ')).toBe('Hello world');
  });

  it('cuts at a word boundary and appends an ellipsis within max', () => {
    const out = toMetaDescription('The quick brown fox jumps over the lazy dog', 20) as string;
    expect(out).toBe('The quick brown fox…');
    expect([...out].length).toBeLessThanOrEqual(20);
  });

  it('does not leave dangling punctuation before the ellipsis', () => {
    expect(toMetaDescription('Hello, wonderful world of text', 9)).toBe('Hello…');
  });

  it('keeps text of exactly max characters', () => {
    expect(toMetaDescription('abcde fghij', 11)).toBe('abcde fghij');
  });

  it('never splits surrogate pairs or combined characters', () => {
    const out = toMetaDescription('😀😀😀😀😀😀', 4) as string;
    expect(out).toBe('😀😀😀…');
    const family = '👨‍👩‍👧‍👦'.repeat(5);
    const cut = toMetaDescription(family, 8) as string;
    expect(cut.endsWith('…')).toBe(true);
    expect(cut.replace('…', '').length % '👨‍👩‍👧‍👦'.length).toBe(0);
  });

  it('cuts a single very long word between characters', () => {
    expect(toMetaDescription('abcdefghijklmnop', 6)).toBe('abcde…');
  });

  it('handles text without spaces', () => {
    const out = toMetaDescription('日本語のテキストはスペースなしで続きます', 8) as string;
    expect([...out].length).toBeLessThanOrEqual(8);
    expect(out.endsWith('…')).toBe(true);
  });
});
