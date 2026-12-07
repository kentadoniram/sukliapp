// Time and calendar constants, written once (v16.89). Pure: nothing is imported, so tests and workers can use it.
export const SEC_MS = 1e3;
export const MIN_MS = 6e4;
export const HOUR_MS = 36e5;
export const DAY_MS = 864e5;
export const WEEK_MS = 7 * DAY_MS;
export const DAYS_PER_YEAR = 365;                      // the day count behind every "% a year / 365" accrual in the app
export const MONTHS_PER_YEAR = 12;
export const HOURS_PER_YEAR = DAYS_PER_YEAR * 24;      // hourly accrual (Earn, crypto loans)
