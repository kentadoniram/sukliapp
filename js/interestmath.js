// The compounding maths, written once (v16.89). Pure functions, no imports besides the time constants, so tests and every screen can use them.
// interest.js re-exports everything here. Rates are in percent.
import { DAYS_PER_YEAR, MONTHS_PER_YEAR } from './time.js';

// growth (a fraction, 0.05 = +5 %) after `periods` periods when a yearly rate is compounded `perYear` times a year
export const compound = (ratePct, perYear, periods) => (1 + (+ratePct || 0) / 100 / perYear) ** periods - 1;
// the rate of ONE period that makes an effective yearly rate (EAR) come out right (a fraction): the inverse of compounding
export const periodRate = (earPct, perYear) => (1 + (+earPct || 0) / 100) ** (1 / perYear) - 1;
// simple accrual on a balance for one day at a yearly rate: what is added to a balance each day before it compounds
export const dailyRate = (ratePct) => (+ratePct || 0) / 100 / DAYS_PER_YEAR;
// the monthly payment of an installment loan: principal P, monthly rate rm (a fraction), m months; interest-free loans just divide
export const pmt = (P, rm, m) => (rm === 0 ? P / m : (P * rm) / (1 - (1 + rm) ** -m));
export const monthlyFromYearly = (ratePct) => (+ratePct || 0) / 100 / MONTHS_PER_YEAR;
