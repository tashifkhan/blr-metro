// Station names that are initialisms and must stay in capitals.
const ACRONYMS = new Set([
  'AIIMS', 'DLF', 'GTB', 'IFFCO', 'IGI', 'IIT', 'INA', 'ISBT', 'ITO', 'JLN', 'MG', 'NIA', 'NSIC',
  'DDA', 'ESI', 'IGNOU', 'NHPC', 'NSEZ', 'KG',
]);

function titleWord(word: string): string {
  const upper = word.toUpperCase();
  if (ACRONYMS.has(upper)) return upper;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Station names as shown on screen: words in capitals are title-cased, except
 * initialisms, and stray spaces are tidied.
 */
export function stationName(name: string): string {
  if (!name) return name;
  return name
    .replace(/\b[A-Z][A-Z.']+\b/g, (word) =>
      word.replace(/[A-Za-z]+/g, (part) => titleWord(part)),
    )
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\){2,}/g, ')')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
