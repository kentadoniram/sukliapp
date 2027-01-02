// Beginner help for a few pages (Simple mode only): a small "?" in the header opens a short, plain explanation (what the page is, how to use it, one tip).
import { button } from './components.js';
import { ACT, sheet, esc } from './ui.js';
import { get, appMode } from './core.js';

export const HELP = {
  home: ['Home', 'Your month at a glance.', ['The top numbers show what came in and what went out this month.', 'Use the arrows at the top to look at other months.', 'Tap the round + to add something you spent or earned.'], 'Add an entry every day, even a small one. A word and a number are enough.'],
  summary: ['Summary Report', 'The totals of any period, in one place.', ['Pick a period, or set the From and To dates.', 'Tick categories, platforms, accounts or currencies to narrow it. Nothing ticked means all.', 'Tap a box to open its list; tap outside to close it.', 'Tap a heading to fold a section away.'], 'Use Clear all filters to start again.'],
  ledger: ['Transactions', 'Everything you have recorded, newest first.', ['Tap an entry to change or delete it.', 'Use search to find a shop, a note or an amount.', 'Transfers, debts and lending are shown too, but they are never counted as spending.'], 'Deleted something by mistake? Open Undo in the menu, or the Recycle bin.'],
  calendar: ['Calendar', 'See your money day by day.', ['Each day shows what you spent or earned.', 'Tap a day to see its entries.', 'Use the arrows to move to another month.'], 'Look for the busiest days to see where money goes.'],
  budget: ['Budget', 'A plan for how much to spend on each kind of thing.', ['Set a limit for a category, for example Food.', 'The bar shows how much of the limit you have used.', 'Alerts never shame needs like rent.'], 'Start with two or three categories. You can add more later.'],
  accounts: ['Accounts', 'Where your money sits: cash, bank, e-wallet, card.', ['Each account has a balance. Entries change it.', 'Tap an account to see its history.', 'Net worth is what you own minus what you owe.'], 'If a balance looks wrong, open the account and check the opening balance.'],
  debts: ['Debts', 'Cards and loans you owe, with a plan for paying them.', ['Sukli puts the debt that is due first on top.', 'The plan leaves money for daily living, so it never asks for all your income.', 'Record a payment with + then Debt then “I paid a debt”.'], 'Paying more than the minimum on the highest interest saves the most.'],
  savings: ['Savings', 'Goals you save toward, like a trip or a laptop.', ['Add a goal with a target amount and, if you like, a target date.', 'Follow an account, or add and take out money by hand.', 'Sukli shows how much to save each month to reach the date.'], 'Start with one small goal and add money when you can.'],
  reimburse: ['Reimbursement', 'Money you spent for work that your company pays back.', ['Turn on Reimbursable when you add an expense, or on a Pasmo or Suica reading.', 'While it waits it is not counted as your spending.', 'When the company pays, tick the lines and tap Mark Paid Back. It is not income.'], 'This is not Owed to You, which is for people who borrowed from you.'],
  owed: ['Owed to you', 'Money other people owe you.', ['Record lending with + then Lent then “I lent money”.', 'When they pay, use “They paid me back”. It is not income.', 'Lent money is not counted as spending.'], 'Tap Change on a person to set the date you expect it back. It is only a reminder for you.'],
};
const key = () => (location.hash.replace(/^#\/?/, '').split(/[?/]/)[0] || 'home');
export const helpBtn = () => (HELP[key()] && appMode(get()) === 'simple' ? `${button({ label: '?', kind: 'plain', cls: 'iconbtn helpbtn', act: 'tab-help', aria: 'Help for this page' })}` : '');
ACT['tab-help'] = () => {
  const h = HELP[key()]; if (!h) return;
  sheet(`<p><b>${esc(h[1])}</b></p><ul class="helplist">${h[2].map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="hint"><b>Tip:</b> ${esc(h[3])}</p><div class="btnrow left">${button({ label: 'Words explained', kind: 'link', act: 'glossary' })}</div>`, { title: h[0] + ': help' });
};
