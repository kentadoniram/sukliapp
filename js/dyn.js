// Data-driven inline styles live here: a bar's width, a category colour, a marker's position. They depend on the data, so they cannot be classes.
// Everything that does not depend on data belongs in CSS, not here.
export const bgStyle = (c) => ` style="background:${c}"`;
export const wStyle = (pct) => ` style="width:${pct}%"`;
export const hStyle = (pct) => ` style="height:${pct}%"`;
export const leftStyle = (pct) => ` style="left:${pct}%"`;
export const pcStyle = (c) => ` style="--pc:${c}"`;
export const colorStyle = (c) => ` style="color:${c}"`;
export const selStyle = (n, i) => ` style="--n:${n};--sel:${i}"`;
export const sizeStyle = (px) => ` style="font-size:${px}px"`;   // a text-size sample: the size is the data
