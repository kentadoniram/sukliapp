// Borrowing: a planner that shows what a loan really costs before you take it, recording a loan with fees taken upfront,
// charges and late fees on a debt, and the "financial losses" card for Home. Rough first version.
import { homeFx as homeFxOf, factorFor, get, commit, uid, stamp, nowStamp, rateFor, findOrAddCategory, catMap, accountMap, balances, shiftMonth, groupColor, thisMonth, monthOf } from './core.js';
import { num } from './basics.js';
import { DAY_MS } from './time.js';
import { ACT, sheet, ic, esc, toast, confirmDialog } from './ui.js';
import { isLiability } from './finance.js';
import { pickAll } from './picker.js';
import { loanCalc, smartKind, loanProgress } from './loancalc.js';
import { amortHtml } from './amort.js';
export { loanCalc, smartKind, loanProgress };
// payments into a loan account (not the money you received from it), oldest first, in the loan's currency
export const loanPayments = (db, a) => db.txs.filter((t) => !t.deleted && t.kind === 'transfer' && t.toAcct === a.id && !t.loan).sort((x, y) => (x.date < y.date ? -1 : 1)).map((t) => ({ date: t.date, amount: t.toAmount != null ? t.toAmount : t.amount }));

export const LOAN_KINDS = { home: 'Home loan', car: 'Car loan', personal: 'Personal loan', cash: 'Credit to cash', other: 'Other loan' };
const m2 = (n) => (Math.round(n * 100) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

import { tipBtn, calcHtml, bindCalc } from './interest.js';
import { button, textField, selectField, card as uiCard } from './components.js';
export function openLoanPlanner(pre = {}) {
  const db = get(), live = db.accounts.filter((a) => !a.deleted && !a.archived);
  const recv = live.filter((a) => !isLiability(a)), debts = live.filter((a) => a.type === 'loan');
  const s = sheet(`<form id="lp" novalidate>
    <p class="hint">See what a loan really costs before you take it. Nothing is saved until you press Record.</p>
    ${selectField({ label: 'What kind', name: 'kind', aria: null, optionsHtml: Object.entries(LOAN_KINDS).map(([k, l]) => `<option value="${k}" ${pre.kind === k ? 'selected' : ''}>${l}</option>`).join('') })}
    <div class="two">${textField({ label: 'Amount borrowed', tip: tipBtn('principal'), name: 'principal', inputmode: 'decimal', value: String(pre.principal || ''), placeholder: 'e.g. 500000' })}
      ${textField({ label: 'Interest % a year', tip: tipBtn('rate'), name: 'rate', inputmode: 'decimal', value: String(pre.rate || ''), placeholder: 'e.g. 8.5' })}</div>
    <div class="two">${textField({ label: 'Length (months)', tip: tipBtn('term'), name: 'months', inputmode: 'numeric', value: String(pre.months || ''), placeholder: 'e.g. 60' })}
      ${textField({ label: 'Due day of month', name: 'dueDay', inputmode: 'numeric', value: pre.dueDay || '', placeholder: '1–31' })}</div>
    <div class="two">${textField({ label: 'Upfront fees', name: 'fees', inputmode: 'decimal', value: pre.fees || '', placeholder: 'processing, other' })}
      ${textField({ label: 'Late fee % of the payment', name: 'lateFee', inputmode: 'decimal', value: pre.lateFee || '', placeholder: 'e.g. 3' })}</div>
    ${calcHtml('monthly')}
    <div id="lp-out" class="lpout" aria-live="polite"></div>
    ${recv.length ? `${selectField({ label: 'Money arrives in', name: 'recv', aria: null, optionsHtml: recv.map((a) => `<option value="${a.id}">${esc(a.name)} · ${a.cur}</option>`).join('') })}
    ${selectField({ label: 'Record the debt in', name: 'debt', aria: null, optionsHtml: `<option value="">A new loan account</option>${debts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}` })}` : '<p class="hint">Add an account first to record a loan.</p>'}
    <div class="btnrow">${button({ label: 'Close', kind: 'ghost', attr: { 'data-close2': true } })}${recv.length ? button({ label: 'Record this loan', kind: 'primary', attr: { 'data-rec': true } }) : ''}</div></form>`, { title: 'Loan Planner', wide: true });
  pickAll(s.el);
  const form = s.el.querySelector('#lp'), out = s.el.querySelector('#lp-out');
  bindCalc(s.el, { onUse: (nm) => { form.rate.value = String(+nm.toFixed(4)); form.rate.dispatchEvent(new Event('input', { bubbles: true })); } });
  const vals = () => ({ kind: form.kind.value, principal: num(form.principal.value), rate: num(form.rate.value), months: num(form.months.value), fees: num(form.fees.value), lateFee: num(form.lateFee.value), dueDay: Math.round(num(form.dueDay.value)) });
  const draw = () => {
    const v = vals(); if (!(v.principal > 0 && v.months > 0)) { out.innerHTML = '<p class="muted">Fill in the amount and the length to see the cost.</p>'; return; }
    const c = loanCalc(v), warn = [];
    if (c.fees > 0) warn.push(`${m2(c.fees)} is taken before you get the money, so you receive ${m2(c.net)}, not ${m2(v.principal)}, but you repay on the full ${m2(v.principal)}.`);
    if (c.costPct >= 40) warn.push(`Heavy: the loan costs ${Math.round(c.costPct)}% of the money you actually receive.`);
    else if (c.costPct >= 15) warn.push(`The loan costs ${Math.round(c.costPct)}% of the money you actually receive.`);
    if (['home', 'car'].includes(v.kind)) warn.push(`Over ${c.n} months you will pay ${m2(c.interest)} in interest alone (${Math.round((c.interest / v.principal) * 100)}% on top of what you borrow).`);
    if (v.kind === 'cash') warn.push('Credit to cash usually charges a fee and monthly interest from day one. Compare it with a personal loan.');
    if (c.lateEach > 0) warn.push(`Each late payment adds about ${m2(c.lateEach)}; paying every installment late would add ${m2(c.lateAll)}. Late payments can also raise the interest and hurt your credit record.`);
    out.innerHTML = `<div class="facts three"><div><span>Monthly payment</span><b>${m2(c.monthly)}</b></div><div><span>Total interest</span><b class="cr">${m2(c.interest)}</b></div><div><span>Total you repay</span><b>${m2(c.totalPaid)}</b></div></div>
      <div class="facts three"><div><span>You receive</span><b class="cg">${m2(c.net)}</b></div><div><span>Fees upfront</span><b class="cr">${m2(c.fees)}</b></div><div><span>Real cost</span><b class="cr">${m2(c.cost)}</b></div></div>
      ${warn.map((w) => `<p class="lpwarn">${ic('spark')} ${esc(w)}</p>`).join('')}
      ${amortHtml(v, m2, { fees: v.fees })}`;
  };
  form.addEventListener('input', draw); draw();
  s.el.querySelector('[data-close2]').onclick = () => s.close();
  const rec = s.el.querySelector('[data-rec]');
  if (rec) rec.onclick = async () => {
    const v = vals(); if (!(v.principal > 0 && v.months > 0)) { toast('Fill in the amount and the length first.'); return; }
    const c = loanCalc(v), ra = accountMap(get()).get(form.recv.value);
    const ok = await confirmDialog(`Record ${LOAN_KINDS[v.kind]}? You borrow ${m2(v.principal)}${c.fees > 0 ? `, ${m2(c.fees)} fees are deducted upfront, and ${m2(c.net)} arrives in ${ra.name}` : ` and ${m2(c.net)} arrives in ${ra.name}`}. The loan is saved as one entry showing the amount borrowed, the fees deducted and the amount received.`, 'Yes, record it');
    if (!ok) return;
    commit((d) => {
      let debt = form.debt.value && d.accounts.find((a) => a.id === form.debt.value);
      const meta = { kind: v.kind, principal: v.principal, rate: v.rate, months: v.months, fees: v.fees, net: c.net, monthly: +c.monthly.toFixed(2), lateFee: v.lateFee, dueDay: v.dueDay, start: nowStamp().slice(0, 10) };
      if (!debt) { debt = stamp({ id: uid(), name: `${LOAN_KINDS[v.kind]} ${nowStamp().slice(0, 7)}`, cur: ra.cur, type: 'loan', open: 0, include: false, archived: false, loan: meta, dueDay: v.dueDay }); d.accounts.push(debt); } else { debt.loan = meta; if (v.dueDay) debt.dueDay = v.dueDay; stamp(debt); }
      const fx = rateFor(d, ra.cur) || 1, when = nowStamp();
      // one row: the full amount borrowed leaves the debt account, the fee is deducted on arrival, so the account receives the net amount
      const lcat = v.fees > 0 ? findOrAddCategory(d, 'Financial loss', 'Loan fees', 'expense') : null;
      d.txs.push(stamp({ id: uid(), kind: 'transfer', amount: v.principal, cur: ra.cur, fx, date: when, name: `${LOAN_KINDS[v.kind]}`, cat: '', acct: debt.id, toAcct: ra.id, toAmount: v.principal, notes: `Borrowed ${m2(v.principal)} at ${v.rate}% for ${v.months} months. Monthly ${m2(c.monthly)}.`, loan: true,
        loanNet: { principal: v.principal, fees: v.fees || 0, net: c.net },
        ...(v.fees > 0 ? { fee: v.fees, feeCat: lcat.id, feeBy: 'to', feeCur: ra.cur, feeFx: fx } : {}) }));
    });
    s.close(); toast('Loan recorded. Open the account to see the payment plan.');
  };
}
ACT['loan-plan'] = () => openLoanPlanner();

// a charge on a debt: interest, late fee, penalty. It raises what you owe and counts as a financial loss.
export function openLoanCharge(acctId) {
  const a = get().accounts.find((x) => x.id === acctId); if (!a) return;
  const s = sheet(`<form id="lc">${selectField({ label: 'What was charged', name: 'what', aria: null, optionsHtml: '<option>Interest charge</option><option>Late fee</option><option>Penalty</option><option>Annual fee</option><option>Other charge</option>' })}
    ${textField({ label: `Amount (${a.cur})`, name: 'amt', inputmode: 'decimal', attr: { autofocus: true } })}
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-close2': true } })}${button({ label: 'Add charge', kind: 'primary', submit: true })}</div></form>`, { title: `Charge on ${a.name}` });
  s.el.querySelector('[data-close2]').onclick = () => s.close();
  pickAll(s.el);
  s.el.querySelector('#lc').onsubmit = (e) => { e.preventDefault(); const f = e.target, amt = num(f.amt.value); if (!(amt > 0)) return;
    commit((d) => { const cat = findOrAddCategory(d, 'Financial loss', f.what.value, 'expense'); d.txs.push(stamp({ id: uid(), kind: 'expense', amount: amt, cur: a.cur, fx: rateFor(d, a.cur) || 1, date: nowStamp(), name: f.what.value, cat: cat.id, acct: a.id, notes: `Charged on ${a.name}` })); });
    s.close(); toast('Added. It counts as a financial loss.'); };
}
ACT['loan-charge'] = (el) => openLoanCharge(el.dataset.id);

// plan, next due date and overdue warning shown on a loan's account page
export function loanBox(db, a, money) {
  const L = a.loan, today = nowStamp().slice(0, 10), dd = +(a.dueDay || (L && L.dueDay)) || 0;
  if (!L && !dd) return '';
  const [y, m, d0] = today.split('-').map(Number), last = (yy, mm) => new Date(yy, mm, 0).getDate(), p2 = (n) => String(n).padStart(2, '0');
  let due = dd ? `${y}-${p2(m)}-${p2(Math.min(dd, last(y, m)))}` : '';
  const paid = dd ? db.txs.some((t) => !t.deleted && t.kind === 'transfer' && t.toAcct === a.id && t.date.slice(0, 7) === today.slice(0, 7) && t.date.slice(0, 10) >= `${y}-${p2(m)}-01` && !t.loan) : false;
  let status = '';
  if (dd && !paid) { const days = Math.round((new Date(today) - new Date(due)) / DAY_MS); if (days > 0) { const late = L && L.monthly && L.lateFee ? L.monthly * L.lateFee / 100 : 0; status = `<p class="lpwarn">${ic('spark')} Payment was due ${esc(due)} (${days} day${days === 1 ? '' : 's'} ago) and none is recorded this month.${late ? ` A late fee of about ${money(late, a.cur)} may apply.` : ''} Late payments can add penalties and hurt your credit record.</p>`; } else status = `<p class="hint">Next payment due ${esc(due)}${days === 0 ? ' (today)' : ` (in ${-days} day${days === -1 ? '' : 's'})`}.</p>`; }
  else if (dd && paid) status = '<p class="hint">This month’s payment is recorded.</p>';
  return `${uiCard({ kind: 'cardbox', tag: 'div', body: `<h3>${L ? esc(LOAN_KINDS[L.kind] || 'Loan') : 'Payments'}</h3>
    ${L ? `<ul class="calfacts"><li><span>Borrowed</span><b>${money(L.principal, a.cur)}</b></li><li><span>Received after fees</span><b>${money(L.net, a.cur)}</b></li><li><span>Monthly payment</span><b>${money(L.monthly, a.cur)}</b></li><li><span>Rate and length</span><b>${L.rate}% · ${L.months} months</b></li></ul>${(() => { const pr = loanProgress(L, loanPayments(db, a)); return pr.count ? `<h3 class="subh">Paid so far (${pr.count} ${pr.count === 1 ? 'payment' : 'payments'})</h3><ul class="calfacts"><li><span>Total paid</span><b>${money(pr.paid, a.cur)}</b></li><li><span>Of which interest (estimate)</span><b class="cr">${money(pr.interest, a.cur)}</b></li><li><span>Of which principal</span><b>${money(pr.principal, a.cur)}</b></li><li><span>Still owed (principal)</span><b>${money(pr.balance, a.cur)}</b></li><li><span>Payments left</span><b>about ${pr.paymentsLeft}</b></li></ul>` : '<p class="hint">Payments you record as transfers into this account are split into interest and principal here.</p>'; })()}` : ''}
    ${status}
    ${L && L.principal > 0 && L.months > 0 ? `<details class="amyear"><summary>Payment charts: where the money goes</summary>${amortHtml(L, (v) => money(v, a.cur), { done: loanProgress(L, loanPayments(db, a)).count, fees: L.fees })}</details>` : ''}
    <div class="btnrow tight">${button({ label: 'Add interest, late fee or penalty', kind: 'ghost', size: 'sm', act: 'loan-charge', attr: { 'data-id': a.id } })}</div>` })}`;
}

// Home card: money lost to fees, interest and penalties, plus tax taken from interest
export function lossCard(db, ym, coll, R) {
  const cm = catMap(db), tx = [...db.txs.filter((t) => !t.deleted && t.kind === 'expense' && (cm.get(t.cat) || {}).group === 'Financial loss'),
    ...db.txs.filter((t) => !t.deleted && t.kind === 'transfer' && t.fee > 0 && (cm.get(t.feeCat) || {}).group === 'Financial loss').map((t) => ({ date: t.date, cat: t.feeCat, amount: t.fee, fx: t.feeFx || t.fx }))];   // a fee kept on its loan or trade row counts too
  const taxes = db.txs.filter((t) => !t.deleted && t.auto && t.tax > 0);
  const inM = (t) => t.date.startsWith(ym), sum = (l, f = (t) => t.amount * factorFor(db, t)) => l.reduce((a, t) => a + f(t), 0);
  const from = shiftMonth(ym, -11), in12 = (t) => monthOf(t.date) >= from && monthOf(t.date) <= ym;
  const by = new Map(); for (const t of tx.filter(in12)) { const n = (cm.get(t.cat) || {}).name || 'Other'; by.set(n, (by.get(n) || 0) + t.amount * factorFor(db, t)); }
  const tm = sum(taxes.filter(inM), (t) => t.tax * factorFor(db, t)), t12 = sum(taxes.filter(in12), (t) => t.tax * factorFor(db, t));
  const li = db.accounts.filter((a) => !a.deleted && a.loan).flatMap((a) => loanProgress(a.loan, loanPayments(db, a)).rows.map((x) => ({ date: x.date, v: x.interest * (homeFxOf(db, a.cur)) })));
  const intM = li.filter((x) => x.date.startsWith(ym)).reduce((q, x) => q + x.v, 0), int12 = li.filter((x) => monthOf(x.date) >= from && monthOf(x.date) <= ym).reduce((q, x) => q + x.v, 0);
  if (!tx.length && !taxes.length && !li.length) return '';
  return coll('h-loss', 'Money Lost to Fees and Interest', `<ul class="calfacts"><li><span>This month</span><b class="cr">${R(sum(tx.filter(inM)))}</b></li><li><span>Last 12 months (by kind below)</span><b class="cr">${R(sum(tx.filter(in12)))}</b></li>
    ${[...by.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li><span>${esc(k)}</span><b>${R(v)}</b></li>`).join('')}
    ${int12 ? `<li><span>Loan interest paid, estimate (12 months${intM ? `, ${R(intM)} this month` : ''})</span><b>${R(int12)}</b></li>` : ''}
    ${t12 ? `<li><span>Tax taken from interest (12 months)</span><b>${R(t12)}</b></li>` : ''}</ul><p class="hint">Fees, interest charges, late fees and penalties you recorded.</p>`);
}
