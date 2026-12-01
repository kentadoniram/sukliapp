// The ONE place for colours written in JavaScript (hex values). Anything that needs a colour the CSS tokens cannot give (category badges, chart slices, exchange and coin brand colours)
// imports it from here; a test fails when a hex colour is written in any other js file (moving the older ones in appearance.js and platicons.js here is next).
// Theme colours are CSS tokens in design.css and are used as var(--name), never as a hex.

// white text sits on each of these (category badges)
export const BADGE_COLORS = ['#1D4E89', '#16774E', '#9A4A00', '#7B3FA0', '#A8261F', '#006D77', '#5A5A1E', '#8C2F5F', '#3D5A80', '#6B4F2A', '#2E6B2E', '#7A2E2E'];
// platform (exchange) accent colours and the Investments pie
export const PLAT_COLORS = ['#2F6FDE', '#1F9D6B', '#C2410C', '#7C3AED', '#0E7490', '#BE185D', '#A16207', '#4D7C0F'];
export const PIE_COLORS = [...PLAT_COLORS, '#64748B'];
// coin brand colours (trade pair badges) and the colour of a coin with no entry
export const COIN_COLORS = { BTC: '#F7931A', ETH: '#627EEA', USDT: '#26A17B', USDC: '#2775CA', BNB: '#F0B90B', SOL: '#9945FF', XRP: '#23292F', DOGE: '#C2A633' };
export const COIN_FALLBACK = '#6B7886';
// plain fills used when drawing on a canvas (receipt photos) and in the style guide previews
export const CANVAS_WHITE = '#fff', CANVAS_GREY = '#777', PREVIEW_DARK = '#555';
