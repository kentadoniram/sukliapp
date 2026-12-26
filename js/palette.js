// The ONE place for colours written in JavaScript (hex values). Anything that needs a colour the CSS tokens cannot give (category badges, chart slices, exchange and coin brand colours)
// imports it from here; a test fails when a hex colour is written in any other js file (moving the older ones in appearance.js and platicons.js here is next).
// Theme colours are CSS tokens in design.css and are used as var(--name), never as a hex.

// white text sits on each of these (category badges)
export const BADGE_COLORS = ['#1D4E89', '#16774E', '#9A4A00', '#7B3FA0', '#A8261F', '#006D77', '#5A5A1E', '#8C2F5F', '#3D5A80', '#6B4F2A', '#2E6B2E', '#7A2E2E'];
// platform (exchange) accent colours and the Investments pie
export const PLAT_COLORS = ['#2F6FDE', '#1F9D6B', '#C2410C', '#7C3AED', '#0E7490', '#BE185D', '#A16207', '#4D7C0F'];
export const PIE_COLORS = [...PLAT_COLORS, '#64748B'];
// coin brand colours (trade pair badges) and the colour of a coin with no entry
export const COIN_COLORS = { BTC: '#F7931A', ETH: '#627EEA', USDT: '#26A17B', USDC: '#2775CA', BNB: '#F0B90B', SOL: '#9945FF', XRP: '#23292F', DOGE: '#C2A633', U: '#5B4BDB' };
// coins with no logo file that still get their own colour (our own plain badge, not the issuer's logo)
export const OWN_BADGE = new Set(['U']);
export const COIN_FALLBACK = '#6B7886';
// plain fills used when drawing on a canvas (receipt photos) and in the style guide previews
export const CANVAS_WHITE = '#fff', CANVAS_GREY = '#777', PREVIEW_DARK = '#555';

// Accent colour presets: [colour, tint, text on colour] for light and dark. appearance.js applies them.
export const ACCENTS = {
  // grouped by colour family (blue, green, warm, red/pink, purple, grey) so the picker is easy to scan. New colours use the standard Tailwind 700 shade (light) and 300 shade (dark).
  blue: { n: 'Navy Blue', l: ['#1D4E89', '#E4ECF5', '#FFFFFF'], d: ['#7AB0EE', '#1A2A3B', '#0E141A'] },
  cobalt: { n: 'Cobalt Blue', l: ['#1D4ED8', '#DBEAFE', '#FFFFFF'], d: ['#93C5FD', '#14234A', '#0A1020'] },
  ocean: { n: 'Ocean Blue', l: ['#0B6E99', '#DDEEF6', '#FFFFFF'], d: ['#62C0E8', '#10303F', '#0A151B'] },
  sky: { n: 'Sky Blue', l: ['#0369A1', '#E0F2FE', '#FFFFFF'], d: ['#7DD3FC', '#0C2A3D', '#0A151B'] },
  indigo: { n: 'Indigo', l: ['#3F4BB8', '#E5E7F7', '#FFFFFF'], d: ['#9AA5F2', '#1E2240', '#0F1120'] },
  cyan: { n: 'Cyan', l: ['#0E7490', '#CFFAFE', '#FFFFFF'], d: ['#67E8F9', '#0B2F36', '#09161A'] },
  teal: { n: 'Teal', l: ['#0F6E6E', '#DFF0EE', '#FFFFFF'], d: ['#5CC9C0', '#14302F', '#0B1514'] },
  emerald: { n: 'Emerald', l: ['#047857', '#D1FAE5', '#FFFFFF'], d: ['#6EE7B7', '#0B2E22', '#08150F'] },
  green: { n: 'Leaf Green', l: ['#2E6B34', '#E3EFE2', '#FFFFFF'], d: ['#7FCB88', '#18301B', '#0C140D'] },
  forest: { n: 'Forest Green', l: ['#1F5E3B', '#DDEDE3', '#FFFFFF'], d: ['#6FD09A', '#14301F', '#0A150E'] },
  lime: { n: 'Lime Green', l: ['#4D7C0F', '#ECFCCB', '#FFFFFF'], d: ['#BEF264', '#213008', '#0F1405'] },
  gold: { n: 'Antique Gold', l: ['#8A6500', '#F5ECD3', '#FFFFFF'], d: ['#E8C45C', '#37300F', '#1A1606'] },
  amber: { n: 'Amber', l: ['#B45309', '#FEF3C7', '#FFFFFF'], d: ['#FCD34D', '#3A2C08', '#1A1405'] },
  orange: { n: 'Burnt Orange', l: ['#A8540C', '#F6E9DC', '#FFFFFF'], d: ['#F0A867', '#3A2714', '#1B120A'] },
  brown: { n: 'Espresso Brown', l: ['#78350F', '#F5EBDD', '#FFFFFF'], d: ['#D6A77A', '#33231A', '#17100B'] },
  coral: { n: 'Coral Red', l: ['#C2412D', '#F8E4DF', '#FFFFFF'], d: ['#F59A8A', '#3C1B16', '#1C0C09'] },
  red: { n: 'Crimson Red', l: ['#B91C1C', '#FEE2E2', '#FFFFFF'], d: ['#FCA5A5', '#3B1414', '#1C0B0B'] },
  burgundy: { n: 'Burgundy', l: ['#881337', '#FFE4E6', '#FFFFFF'], d: ['#FDA4AF', '#3F101C', '#1C0A0E'] },
  rose: { n: 'Rose Pink', l: ['#B03A5B', '#F6E4EA', '#FFFFFF'], d: ['#F08AA6', '#3A1B27', '#1B0D13'] },
  pink: { n: 'Hot Pink', l: ['#BE185D', '#FCE7F3', '#FFFFFF'], d: ['#F9A8D4', '#3A1429', '#1B0A13'] },
  purple: { n: 'Royal Purple', l: ['#5B3FA0', '#EBE6F5', '#FFFFFF'], d: ['#B39DF0', '#2A2140', '#120E1B'] },
  violet: { n: 'Violet', l: ['#6D28D9', '#EDE9FE', '#FFFFFF'], d: ['#C4B5FD', '#251848', '#120D1F'] },
  fuchsia: { n: 'Fuchsia', l: ['#A21CAF', '#FAE8FF', '#FFFFFF'], d: ['#F0ABFC', '#35113A', '#180A1A'] },
  plum: { n: 'Plum', l: ['#8A2D7B', '#F3E3F0', '#FFFFFF'], d: ['#E39AD6', '#341A31', '#180B16'] },
  slate: { n: 'Slate Grey', l: ['#334155', '#E2E8F0', '#FFFFFF'], d: ['#CBD5E1', '#1E293B', '#0F172A'] },
  graphite: { n: 'Graphite', l: ['#3B4650', '#E6E9EC', '#FFFFFF'], d: ['#AEBBC7', '#232B33', '#0E141A'] },
  mono: { n: 'Monochrome', l: ['#111111', '#EDEDED', '#FFFFFF'], d: ['#F2F2F2', '#262626', '#0A0A0A'] },
};
// The browser bar colour (meta theme-color)
export const THEME_COLOR = { dark: '#0E141A', legacy: '#F3F5F2', light: '#FFFFFF' };

// Exchange and wallet brand colours: name starts with -> [badge shape, colour]. platicons.js draws them.
export const EXCHANGE_BRANDS = [
  ['binance', 'diamond', '#F0B90B'], ['bybit', 'bars', '#F7A600'], ['bitget', 'hex', '#0E9AA7'], ['okx', 'plus', '#000000'], ['kucoin', 'ring', '#23AF91'],
  ['coinbase', 'moon', '#0052FF'], ['kraken', 'wave', '#5741D9'], ['bitfinex', 'leaf', '#4E9A2F'], ['gate', 'shield', '#2354E6'], ['mexc', 'tri', '#1972E2'],
  ['htx', 'drop', '#1B67C2'], ['huobi', 'drop', '#1C9CC2'], ['cryptocom', 'half', '#1E3A8A'], ['upbit', 'star', '#0891B2'], ['bithumb', 'chev', '#EA6A12'],
  ['bitflyer', 'bolt', '#2563EB'], ['coincheck', 'arrow', '#0F766E'], ['bitbank', 'stack', '#0369A1'], ['gemini', 'hash', '#0E7490'], ['bitstamp', 'down', '#15803D'],
  ['moomoo', 'crown', '#E8590C'], ['futu', 'crown', '#E8590C'], ['tiger', 'grid', '#C2410C'], ['interactivebrokers', 'pent', '#B91C1C'], ['ibkr', 'pent', '#B91C1C'],
  ['webull', 'cross', '#2B6CB0'], ['rakuten', 'square', '#BF0000'], ['sbi', 'square', '#1D4ED8'], ['matsui', 'square', '#7C3AED'], ['monex', 'square', '#0F766E'],
  ['gcash', 'square', '#007CFF'], ['maya', 'square', '#00B36B'], ['paymaya', 'square', '#00B36B'], ['paypay', 'square', '#FF0033'], ['paypal', 'square', '#003087'], ['wise', 'square', '#9FE870'], ['revolut', 'square', '#191C1F'], ['seabank', 'square', '#F26B21'], ['gotyme', 'square', '#1BB6C7'], ['bdo', 'square', '#0B3C8C'], ['bpi', 'square', '#B3282D'], ['unionbank', 'square', '#F58220'], ['metrobank', 'square', '#0A3D91'], ['landbank', 'square', '#0B7A3E'],
  ['phemex', 'star', '#4D7C0F'], ['bingx', 'wave', '#2563EB'], ['bitmart', 'grid', '#0D9488'], ['lbank', 'stack', '#7E22CE'], ['poloniex', 'moon', '#047857'], ['bitmex', 'bars', '#B45309'],
];
