// The first n characters, for a badge or an avatar. A plain slice counts
// UTF-16 units, and one that lands inside an emoji leaves half of it, drawn
// as "�".
export const firstChars = (text: string, n: number): string => Array.from(text).slice(0, n).join('');
