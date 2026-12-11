// INTEGRATION: the item summary used as an entry name (itemsummary.js)
import { ok, done } from '../lib.mjs';
import { itemSummary, namedItems, itemCountText } from '../../js/itemsummary.js';
const t = (n, c, x) => ok(!!c, n + (c ? '' : ' ' + JSON.stringify(x)));
t('quantity in brackets: Milk (2), Cup noodles (3)', itemSummary([{ n: 'milk', q: 2 }, { n: 'cup noodles', q: 3 }]) === 'Milk (2), Cup noodles (3)', itemSummary([{ n: 'milk', q: 2 }, { n: 'cup noodles', q: 3 }]));
t('quantity 1 shows no number', itemSummary([{ n: 'eggs', q: 1 }, { n: 'bread' }]) === 'Eggs, Bread');
t('more than three: first three then +N more', itemSummary(['a', 'b', 'c', 'd', 'e'].map((n) => ({ n }))) === 'A, B, C +2 more');
t('the same item twice adds its quantities', itemSummary([{ n: 'Milk', q: 1 }, { n: 'milk', q: 2 }]) === 'Milk (3)');
t('rows without a name, tax and discounts are left out', itemSummary([{ n: '', q: 1 }, { n: 'tax', tax: true }, { n: 'coupon', wd: true }, { n: 'tea' }]) === 'Tea');
t('no names: empty, so the app falls back to its own guess', itemSummary([{ n: '' }]) === '' && itemSummary([]) === '' && itemSummary(undefined) === '');
t('long names shorten the list instead of running on', itemSummary([{ n: 'a very long item name number one' }, { n: 'another very long item name two' }, { n: 'third long item name here' }]).length <= 70);
t('same input, same output', itemSummary([{ n: 'x', q: 2 }]) === itemSummary([{ n: 'x', q: 2 }]));
t('count text', itemCountText([{}, {}]) === '2 items' && itemCountText([{}]) === '1 item' && itemCountText([]) === '');
t('namedItems merges case-insensitively', namedItems([{ n: 'A' }, { n: 'a' }]).length === 1);
done();
