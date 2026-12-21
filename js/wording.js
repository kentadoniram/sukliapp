// Plain wording variety for the Outlook notes (warnings, tips, rewards).
// The same month and note always read the same, so nothing flickers on a redraw; a new month brings a different turn of phrase.
export const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const vary = (seed, ...options) => options[hash(seed) % options.length];
