/**
 * 1 form for a phone number, so "0812-3456-7890" and "+62 812 3456 7890" are the same person.
 * A number with no country code is read as Indonesian. Gives null for text that is not a phone number.
 */
export function normalizePhone(text: string): string | null {
  let value = text.replace(/[\s().-]/g, '');
  if (value.startsWith('00')) value = `+${value.slice(2)}`;
  else if (value.startsWith('0')) value = `+62${value.slice(1)}`;
  else if (value.startsWith('62')) value = `+${value}`;
  // People also write the first 0 after the country code: +62 0812.
  if (value.startsWith('+620')) value = `+62${value.slice(4)}`;
  return /^\+[1-9]\d{7,14}$/.test(value) ? value : null;
}
