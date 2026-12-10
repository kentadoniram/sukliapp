// Meaning-aware guesses for "What is it?" (v16.101). The history model (predict.js) only knows words you typed before.
// This adds general knowledge (a word list: English, Japanese, Filipino, shops and brands you meet in Japan and the
// Philippines), mapped to the categories YOU have, plus the time of day. Nothing is created, nothing leaves the phone.
//   knowledge(text, cats, kind, ctx)   what the words mean: [{ id, p, why }]
//   predictSmart(model, cats, ...)     history first, knowledge fills what history does not know
//   basketOf(text, amount)             "milk, eggs, bread" is several items, not one: offers the Items window
//   nameHints(text)                    completions for the "What is it?" field when history has too few
import { norm } from './merchants.js';
import { predict } from './predict.js';

// id, English words, Japanese words, category names to look for (best first; a name or a group), flags
//   shop: a place where one buys many different things     item: an item that can be a line of a basket
const C = (id, en, ja, cats, o = {}) => ({ id, en, ja, cats, ...o });
export const LEX = {
  expense: [
    C('grocerystore', 'life|aeon|seiyu|maruetsu|summit|ito-?yokado|gyomu|costco|shopwise|puregold|megamart|robinsons|sm hypermarket|supermarket|wet market|market|grocery|groceries|groceri|supermart', '', ['grocery', 'groceries', 'home meals', 'fruits', 'food'], { shop: true, label: 'groceries', names: ['Groceries', 'Supermarket', 'Aeon', 'Life', 'Seiyu', 'Maruetsu', 'Costco'] }),
    C('conbini', '7-?eleven|seven eleven|lawson|family ?mart|ministop|alfamart|convenience store|conbini|711', '', ['snack', 'drinks', 'grocery', 'convenience'], { shop: true, label: 'convenience store', names: ['7-Eleven', 'Lawson', 'FamilyMart', 'Convenience store'] }),
    C('drugstore', 'matsukiyo|matsumoto kiyoshi|welcia|sugi|tsuruha|cocokara|mercury drug|watsons|drug ?store|pharmacy', '', ['medicine', 'pharmacy', 'household supplies', 'personal', 'health'], { shop: true, label: 'drugstore', names: ['Matsukiyo', 'Welcia', 'Pharmacy', 'Mercury Drug'] }),
    C('homestore', 'daiso|seria|can ?do|nitori|ikea|muji|hands|cainz|hardware|handyman|true value|ace hardware|sm home|home depot', '', ['house items', 'household supplies', 'household', 'supplies'], { shop: true, label: 'home goods', names: ['Daiso', 'Nitori', 'Muji', 'Ikea', 'Cainz'] }),
    C('staple', 'rice|egg|eggs|bread|pandesal|milk|noodles|pasta|tofu|cheese|butter|yogurt|flour|sugar|salt|oil|soy sauce|vinegar|ketchup|mayo|miso|natto|canned|sardines|corned beef|instant noodles|cup noodles|cereal|oats', '', ['grocery', 'groceries', 'home meals', 'food'], { item: true, label: 'groceries' }),
    C('produce', 'vegetable|vegetables|veggies|veggie|fruit|fruits|banana|apple|orange|mango|grapes|tomato|onion|garlic|potato|cabbage|carrot|lettuce|cucumber|eggplant|corn|lemon|strawberry|avocado', '', ['fruits & veg', 'fruits', 'vegetable', 'grocery', 'home meals'], { item: true, label: 'fruits & vegetables' }),
    C('meatfish', 'chicken|pork|beef|meat|fish|tilapia|shrimp|squid|sausage|hotdog|bacon|ham|salmon|tuna|ground meat|mince', '', ['grocery', 'groceries', 'home meals', 'food'], { item: true, label: 'groceries' }),
    C('snack', 'snack|snacks|chips|chocolate|candy|cookies|biscuit|ice cream|sweets|dessert|cake|donut|doughnut|mister donut|krispy kreme|gum|pudding|mochi', '', ['snack', 'sweets', 'dessert'], { item: true, label: 'snacks' }),
    C('drinks', 'water|drinking water|mineral water|juice|soda|coke|pepsi|sprite|beer|wine|sake|whisky|whiskey|highball|alcohol|liquor|gin|rum|vodka|tanduay|san miguel|red horse|energy drink|vending|vending machine|pocari|gatorade', '', ['drinks', 'water', 'beverage'], { item: true, label: 'drinks' }),
    C('coffee', 'starbucks|starbuck|doutor|tully|komeda|cafe|café|coffee|latte|espresso|cappuccino|americano|matcha|milk tea|milktea|boba|bubble tea|frappe|tea house|summit coffee|coffee fix|blue bottle|cothe', '', ['coffee', 'drinks', 'dining out'], { label: 'coffee' }),
    C('breakfast', 'breakfast|brunch|morning set|morning service', '', ['breakfast', 'office breakfast', 'dining out', 'food'], { label: 'breakfast', meal: 'breakfast' }),
    C('lunch', 'lunch|lunch set|lunch box|bento|obento|teishoku|set meal', '', ['lunch', 'dining out', 'food'], { label: 'lunch', meal: 'lunch' }),
    C('dinner', 'dinner|supper|izakaya|yakiniku|bbq|barbecue|buffet|hotpot|nabe|shabu|samgyup', '', ['dinner', 'dining out', 'food'], { label: 'dinner', meal: 'dinner' }),
    C('meal', 'sisig|lomi|mami|siomai|siopao|adobo|sinigang|tinola|tinolang|pinakbet|bicol express|pastil|lechon|kare-?kare|halo-?halo|lugaw|arroz caldo|pancit|palabok|bulalo|kaldereta|menudo|dinuguan|ginisang|pritong|ihaw|silog|tapsilog|longsilog|ramen|udon|soba|sushi|tempura|tonkatsu|katsu|curry|gyoza|donburi|gyudon|oyakodon|okonomiyaki|takoyaki|burger|pizza|fried chicken|chicken wings|fries|pasta|steak|sandwich|restaurant|resto|eatery|food court|meal|set menu|takeout|take-?out|jollibee|mcdo|mcdonald|mcdonalds|kfc|mos burger|yoshinoya|sukiya|matsuya|saizeriya|gusto|bonchon|chowking|greenwich|shakey|mang inasal|kenny rogers|ootoya|coco ichibanya|hidakaya|gyoza no ohsho|ohsho|tenya|hotto motto|sushiro|kura sushi|hamazushi|cafeteria|canteen', '', ['dining out', 'lunch', 'dinner', 'food'], { label: 'a meal out', meal: 'any' }),
    C('delivery', 'grab ?food|grabfood|foodpanda|uber ?eats|ubereats|demae-?can|wolt|delivery fee|food delivery|lalamove', '', ['delivery'], { label: 'food delivery' }),
    C('ridehail', 'grab ?car|grabcar|grab|uber|taxi|go taxi|joyride|angkas|move it|indriver|cab|didi', '', ['grab car', 'taxi', 'ride', 'transportation'], { label: 'a ride' }),
    C('ic', 'pasmo|suica|icoca|ic card|ic top-?up|ic charge|top-?up|beep card|beep', '', ['ic cards', 'ic card', 'train', 'transportation'], { label: 'transit card' }),
    C('train', 'train|jr|metro|subway|station|railway|tokyu|odakyu|keio|seibu|tobu|keikyu|shinkansen|fare|ticket machine|lrt|ltr', '', ['train', 'ic cards', 'transportation'], { label: 'train fare' }),
    C('mrt', 'mrt|mrt-?3|lrt-?1|lrt-?2|pnr', '', ['mrt-3', 'mrt', 'train', 'transportation'], { label: 'MRT / LRT' }),
    C('bus', 'bus|bus fare|p2p|coaster|shuttle', '', ['bus', 'transportation'], { label: 'bus' }),
    C('jeepney', 'jeepney|jeep|puj|uv express|fx', '', ['jeepney', 'bus', 'transportation'], { label: 'jeepney' }),
    C('tricycle', 'tricycle|trike|pedicab|habal-?habal|e-?trike', '', ['tricycle', 'jeepney', 'transportation'], { label: 'tricycle' }),
    C('fuel', 'petron|shell|caltex|phoenix|eneos|idemitsu|cosmo|gasoline|gas station|fuel|diesel|unleaded|gasolina|refuel|fill ?up', '', ['fuel'], { label: 'fuel' }),
    C('parking', 'parking|park fee|coin parking|times parking|toll|expressway|etc card', '', ['parking', 'toll'], { label: 'parking' }),
    C('vehicle', 'motor wash|car wash|oil change|tire|tyre|battery|brake|vulcanize|vulcanizing|motorcycle|motor|repair shop|mechanic|registration|lto|helmet|plate', '', ['maintenance', 'consumables', 'registration'], { label: 'vehicle upkeep' }),
    C('electric', 'meralco|electric|electricity|power bill|tepco|kepco|tokyo electric|denki', '', ['electricity'], { label: 'electricity' }),
    C('water', 'water bill|maynilad|manila water|prime water|water district|suido|water utility', '', ['water', 'utilities'], { label: 'water bill' }),
    C('gasbill', 'gas bill|propane|lpg|tokyo gas|osaka gas', '', ['gas', 'utilities'], { label: 'gas bill' }),
    C('internet', 'pldt|converge|sky fiber|wifi|wi-?fi|fiber|broadband|internet|nuro|ocn|jcom|j:com|router', '', ['internet'], { label: 'internet' }),
    C('mobile', 'globe|smart|smart load|globe load|load|sun cellular|tnt|gomo|docomo|softbank|au|kddi|rakuten mobile|ahamo|povo|linemo|y!?mobile|uq mobile|sim|data plan|prepaid|postpaid|mobile plan|roaming|esim', '', ['mobile network', 'phone', 'internet'], { label: 'mobile plan' }),
    C('rent', 'rent|house rent|apartment|condo dues|association dues|deposit|key money|renewal fee|lease|management fee', '', ['rent'], { label: 'rent' }),
    C('streaming', 'spotify|netflix|youtube premium|youtube|disney|amazon prime|prime video|apple music|apple tv|nhk|dazn|unext|u-next|hulu|crunchyroll|abema|streaming', '', ['streaming', 'music', 'subscription'], { label: 'streaming' }),
    C('software', 'chatgpt|claude|openai|adobe|notion|canva|duolingo|github|vpn|nord|app store|google play|software|license|licence|antivirus|office 365|microsoft 365|domain|hosting', '', ['software', 'apps', 'subscription'], { label: 'software' }),
    C('cloud', 'icloud|google one|dropbox|onedrive|cloud storage|storage plan', '', ['cloud storage', 'subscription'], { label: 'cloud storage' }),
    C('subscription', 'subscription|membership|member fee|annual fee|monthly fee|patreon|premium|renewal', '', ['subscription', 'memberships'], { label: 'a subscription' }),
    C('shopee', 'shopee', '', ['shopee', 'shopping'], { label: 'Shopee' }),
    C('lazada', 'lazada', '', ['lazada', 'shopping'], { label: 'Lazada' }),
    C('online', 'amazon|rakuten|mercari|zozo|aliexpress|temu|shein|yahoo shopping|ebay|online order|online shopping|shopping|mall|sm mall', '', ['shopping', 'personal items'], { label: 'shopping' }),
    C('clothing', 'uniqlo|gu|shimamura|zara|h&m|muji clothes|shirt|t-?shirt|pants|jeans|shorts|shoes|sneakers|jacket|coat|socks|underwear|dress|slippers|sandals|belt|bag|wallet|damit|sapatos|tsinelas|clothes|clothing', '', ['clothing', 'clothes', 'personal'], { item: true, label: 'clothing' }),
    C('health', 'doctor|clinic|hospital|checkup|check-?up|consultation|lab test|x-?ray|ultrasound|medical|physical therapy|therapy', '', ['doctor', 'hospital', 'health', 'medicines'], { label: 'a doctor visit' }),
    C('dental', 'dentist|dental|braces|tooth|teeth|toothpaste|toothbrush|mouthwash|floss', '', ['dental', 'personal care', 'health'], { label: 'dental' }),
    C('medicine', 'medicine|medicines|vitamins|vitamin|supplement|paracetamol|biogesic|neozep|ibuprofen|bandage|eye drops|band-?aid|first aid|mask|masks|thermometer', '', ['medicines', 'medicine', 'pharmacy', 'health'], { item: true, label: 'medicine' }),
    C('haircut', 'haircut|barber|barbershop|salon|hair salon|hair color|rebond|perm|shave|trim|hairdresser', '', ['haircut', 'personal', 'personal care'], { label: 'haircut' }),
    C('toiletry', 'shampoo|conditioner|soap|body wash|facial wash|face wash|toothpaste|deodorant|lotion|sunscreen|perfume|cologne|skincare|skin care|moisturizer|razor|toner|serum|cosmetics|makeup|lipstick|napkin|sanitary|diapers|diaper|tissue|tissues|toilet paper', '', ['personal', 'personal care', 'household supplies', 'toiletries', 'facial wash', 'perfume'], { item: true, label: 'personal care' }),
    C('cleaning', 'detergent|fabric conditioner|bleach|dishwashing|dish soap|sponge|trash bag|garbage bag|plastic wrap|foil|kitchen paper|batteries|battery pack|bulb|light bulb|broom|mop|cleaning|disinfectant|alcohol spray|baygon|insecticide|mosquito|air freshener', '', ['household supplies', 'house items', 'household', 'supplies'], { item: true, label: 'household supplies' }),
    C('laundry', 'laundry|coin laundry|dry cleaning|dry-?clean|washing machine|dryer|sentaku', '', ['laundry', 'household'], { label: 'laundry' }),
    C('vet', 'vet|veterinary|veterinarian|animal clinic|spay|neuter|vaccination', '', ['vet', 'pets'], { label: 'the vet' }),
    C('pets', 'cat food|cat foods|dog food|pet food|pet|litter|cat litter|kibble|dog|cat|grooming|treats|pet shop', '', ['pet food', 'pet supplies', 'pets'], { label: 'pets' }),
    C('remit', 'remittance|remit|send money|wise|remitly|western union|gcash to|paymaya to|sendwave|money transfer|palawan', '', ['remittance', 'allowance', 'family support'], { label: 'money sent home' }),
    C('family', 'allowance|mommy|mama|papa|daddy|sibling|parents|mother|father|brother|sister', '', ['monthly allowance', 'allowance', 'relatives', 'parents', 'family support'], { label: 'family support' }),
    C('movies', 'movie|movies|cinema|imax|film|toho|united cinemas', '', ['movies', 'entertainment'], { label: 'a movie' }),
    C('karaoke', 'karaoke|videoke|big echo|karaoke kan|joysound|singing', '', ['karaoke', 'going out', 'entertainment'], { label: 'karaoke' }),
    C('onsen', 'onsen|sauna|spa|sento|hot spring|bathhouse|massage|foot spa', '', ['onsen', 'massage', 'leisure', 'unwind'], { label: 'a bath or spa' }),
    C('concert', 'concert|gig|live show|festival|fes|ticket pia|e\+|lawson ticket|stage|musical|theater|theatre', '', ['concerts', 'events', 'entertainment'], { label: 'an event' }),
    C('gaming', 'game|games|steam|playstation|ps5|nintendo|switch|xbox|arcade|gacha|top-?up diamonds|mobile legends|genshin', '', ['games', 'hobbies', 'entertainment'], { label: 'games' }),
    C('fun', 'bowling|billiards|museum|exhibit|exhibition|theme park|disneyland|usj|zoo|aquarium|amusement|club|bar|night out|hangout|unwind|date night|park entrance', '', ['unwind', 'exhibit', 'going out', 'entertainment', 'leisure'], { label: 'a day out' }),
    C('gym', 'gym|fitness|crossfit|pilates|anytime fitness|curves|personal trainer|trainer', '', ['gym', 'sports', 'health'], { label: 'the gym' }),
    C('sports', 'badminton|basketball|volleyball|swimming|pool|jogging|marathon|running|cycling|golf|climbing|bouldering|hiking|trekking|sports|yoga|football|futsal|tennis|table tennis|ping pong', '', ['sports', 'hiking', 'gym', 'health'], { label: 'sports' }),
    C('lodging', 'hotel|hostel|airbnb|booking\\.com|agoda|accommodation|inn|ryokan|resort|lodging|tent|campsite|camping|capsule', '', ['accommodations', 'accommodation', 'hotel', 'travel'], { label: 'a place to stay' }),
    C('flight', 'flight|airline|airfare|plane ticket|cebu pacific|cebpac|peach|jetstar|airasia|ana|jal|skymark|airport|baggage|boarding|terminal fee|travel tax|visa|passport|immigration|e-?visa', '', ['plane related expenses', 'flight', 'travel'], { label: 'a flight' }),
    C('tour', 'tour|guide|day trip|excursion|ticket to|entrance fee|admission|island hopping|activity|activities', '', ['tour', 'activities', 'travel'], { label: 'a tour' }),
    C('souvenir', 'pasalubong|souvenir|souvenirs|omiyage|gift shop|keychain|fridge magnet|keepsake', '', ['pasalubong', 'souvenir', 'gifts'], { label: 'souvenirs' }),
    C('donation', 'donation|donate|charity|tithe|offering|church|fundraiser', '', ['donations', 'donation', 'gifts'], { label: 'a donation' }),
    C('condolence', 'condolence|funeral|wake|koden', '', ['condolence', 'gifts'], { label: 'condolences' }),
    C('wedding', 'wedding|bridal|shower|goshugi', '', ['weddings', 'parties', 'gifts'], { label: 'a wedding' }),
    C('gift', 'gift|gifts|present|birthday|christmas|flowers|bouquet|anniversary|valentine|mothers day|fathers day', '', ['gifts', 'gift', 'treat for friends'], { label: 'a gift' }),
    C('japanese', 'jlpt|nihongo|japanese class|japanese lesson|japanese lessons|japanese school|genki|minna no nihongo|kanji', '', ['japanese lessons', 'courses', 'education'], { label: 'Japanese study' }),
    C('books', 'manga|book|books|novel|magazine|comics|kindle|bookstore|book store|national book store|kinokuniya|tsutaya|bookoff|book off', '', ['books & manga', 'books', 'education'], { item: false, label: 'books' }),
    C('education', 'tuition|school fee|school fees|enrollment|lesson|lessons|class|course|exam|seminar|workshop|textbook|school supplies|notebook|ballpen|stationery|printing|photocopy|xerox|udemy|coursera|training', '', ['tuition', 'courses', 'school supplies', 'education'], { label: 'study' }),
    C('fees', 'atm fee|bank fee|service fee|transfer fee|handling fee|bank charge|annual fee|convenience fee|processing fee|withdrawal fee|instapay|pesonet|swift fee|exchange fee|commission|gas fee|network fee|trading fee', '', ['bank service fees', 'convenience fee', 'trading fees', 'on-chain fees', 'fees'], { label: 'a fee' }),
    C('tech', 'iphone|android|laptop|macbook|ipad|tablet|monitor|keyboard|mouse|charger|cable|usb|earphones|earbuds|headphones|airpods|power bank|ssd|hard drive|memory card|camera|gadget|yodobashi|bic camera|bic|nojima|edion|ヨドバシ|ビックカメラ|ノジマ|エディオン', '', ['gadgets', 'accessories', 'shopping', 'personal items'], { label: 'gadgets' }),
  ],
  income: [
    C('salary', 'salary|payroll|paycheck|wage|wages|pay slip|payslip', '', ['salary', 'wage', 'income'], { label: 'salary' }),
    C('bonus', 'bonus|13th month|incentive|allowance received|thirteenth', '', ['bonus', 'salary', 'income'], { label: 'a bonus' }),
    C('interest', 'interest|dividend|dividends|yield|staking|coupon|cashback|cash back|rewards|reward', '', ['interest', 'dividend', 'investment', 'income'], { label: 'interest or dividends' }),
    C('refund', 'refund|reimbursement|reimburse|rebate|returned|tax refund|insurance claim', '', ['refund', 'reimbursement', 'other', 'income'], { label: 'a refund' }),
    C('side', 'freelance|commission|sold|sale|selling|mercari|side job|gig|tips|prize|raffle|winnings|rental income|royalty', '', ['freelance', 'side', 'sales', 'other', 'income'], { label: 'side income' }),
  ],
};

// ---- matching ----
const reCache = new Map();
function compile(c) {
  let r = reCache.get(c.id + c.en); if (r) return r;
  const lat = c.en ? new RegExp(`(?<![a-z0-9])(?:${c.en})(?:es|s)?(?![a-z0-9])`, 'i') : null;
  const ja = c.ja ? new RegExp(c.ja) : null;
  r = { lat, ja }; reCache.set(c.id + c.en, r); return r;
}
const clean = (t) => norm(t).replace(/[_/]+/g, ' ');
function hits(text, kind = 'expense') {
  const t = clean(text), out = [];
  if (!t) return out;
  for (const c of LEX[kind] || []) {
    const r = compile(c); let m = null;
    if (r.lat) { m = t.match(r.lat); }
    if (!m && r.ja) m = t.match(r.ja);
    if (m) out.push({ c, word: m[0], at: m.index });
  }
  return out.filter((h) => !out.some((o) => o !== h && o.word.length > h.word.length && o.at <= h.at && o.at + o.word.length >= h.at + h.word.length));   // "milk tea" is tea, not milk
}
export const conceptsOf = (text, kind = 'expense') => hits(text, kind).map((h) => ({ id: h.c.id, label: h.c.label, word: h.word, shop: !!h.c.shop, item: !!h.c.item }));

// which of YOUR categories does a concept mean? names first, then the group; the most used of the equal matches wins
function catFor(cats, pats, use, kind) {
  const live = cats.filter((x) => !x.deleted && (x.kind === kind || x.kind === 'both') && x.group !== 'Adjustments');
  for (const p of pats) {
    const eq = live.filter((x) => x.name.toLowerCase() === p);
    const part = eq.length ? eq : live.filter((x) => x.name.toLowerCase().includes(p));
    if (part.length) return part.sort((a, b) => (use.get(b.id) || 0) - (use.get(a.id) || 0))[0];
  }
  for (const p of pats) if (p.length >= 5) { const g = live.filter((x) => x.group.toLowerCase() === p || x.group.toLowerCase().includes(p)); if (g.length) return g.sort((a, b) => (use.get(b.id) || 0) - (use.get(a.id) || 0))[0]; }
  return null;
}
const mealOrder = (c, hour) => {
  if (c.meal !== 'any' || hour == null) return c.cats;
  const first = hour >= 5 && hour < 10 ? 'breakfast' : hour >= 10 && hour < 15 ? 'lunch' : hour >= 17 || hour < 2 ? 'dinner' : null;
  return first ? [first, ...c.cats.filter((p) => p !== first)] : c.cats;
};
// weekday and hour nudge a generic meal (lunch on a weekday noon, dinner at 8 pm). Only when the meal is not named.
export function knowledge(text, cats, kind = 'expense', ctx = {}) {
  const hs = hits(text, kind); if (!hs.length) return [];
  const use = ctx.use || new Map(), acc = new Map();
  const first = Math.min(...hs.map((h) => h.at));
  for (const h of hs) {
    const c = h.c, pats = c.meal ? mealOrder(c, ctx.hour) : c.cats, cat = catFor(cats, pats, use, kind); if (!cat) continue;
    const w = (c.shop ? 0.8 : 1) * (h.at === first ? 1.15 : 1) * (c.meal === 'any' ? 0.9 : 1);   // a shop name says less than a thing; the first word usually names the thing
    const o = acc.get(cat.id) || { id: cat.id, s: 0, why: '' };
    o.s += w; if (!o.why) o.why = `“${h.word.trim()}” means ${c.label}`; acc.set(cat.id, o);
  }
  const z = [...acc.values()].reduce((a, b) => a + b.s, 0) || 1;
  return [...acc.values()].sort((a, b) => b.s - a.s).map((o) => ({ id: o.id, p: Math.min(0.92, 0.55 + 0.4 * (o.s / z) * Math.min(1, o.s)), share: o.s / z, why: o.why }));
}

// history says what YOU did; knowledge says what the words mean. History wins when it has seen the name (and more so when you
// corrected it), knowledge leads for names it has never seen, and they share the vote when they disagree.
export function predictSmart(model, cats, name, amount = 0, ctx = {}, kind = 'expense') {
  const h = predict(model, name, amount, ctx);
  if (!model || !String(name || '').trim()) return h;
  const use = new Map(); if (model.classes) for (const [id, v] of model.classes) use.set(id, v.n);
  const k = knowledge(name, cats, kind, { ...ctx, use }).slice(0, 3);
  if (!k.length) return h;
  const seen = h.exact && h.conf >= 0.5, fuzzy = h.fuzzy && h.conf >= 0.5;
  const w = seen ? 0.08 : fuzzy ? 0.3 : h.conf >= 0.6 ? 0.4 : 0.65;       // how much the word list counts
  const mix = new Map(h.cats.map((x) => [x.id, x.p * (1 - w)]));
  const share = k.reduce((a, x) => a + x.share, 0) || 1;
  for (const x of k) mix.set(x.id, (mix.get(x.id) || 0) + w * (x.share / share) * (0.7 + 0.3 * x.p));
  const cs = [...mix.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, p]) => ({ id, p }));
  const lead = cs[0] && k.find((x) => x.id === cs[0].id);
  return { ...h, cats: cs, conf: cs[0] ? cs[0].p : 0, knowledge: !!lead, why: lead && !seen ? lead.why : '' };
}

// ---- "What is it?" holding several things ----
const SPLIT = /\s*(?:[,、，;；\n+＋&＆]|\s\/\s|\sand\s)\s*/i;
// "milk, eggs, bread" -> { kind: 'basket', items: ['Milk','Eggs','Bread'] }   "Life" with an amount -> { kind: 'shop', shop: 'Life' }
export function basketOf(text, amount = 0, kind = 'expense') {
  const t = String(text || '').trim(); if (kind !== 'expense' || t.length < 2) return null;
  const parts = t.split(SPLIT).map((x) => x.trim()).filter((x) => x && x.length <= 40);
  if (parts.length >= 2) {
    const known = parts.filter((p) => hits(p, kind).some((h) => h.c.item));
    if (known.length >= 2 || (known.length >= 1 && parts.length >= 3)) return { kind: 'basket', items: parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)), known: known.length };
  }
  const h = hits(t, kind).find((x) => x.c.shop);
  if (h && (amount > 0 || parts.length === 1)) return { kind: 'shop', shop: t, label: h.c.label };
  return null;
}

// ---- completions for the "What is it?" field when history gives few ----
export function nameHints(text, kind = 'expense', have = [], n = 4) {
  const q = norm(text); if (q.length < 2) return [];
  const taken = new Set(have.map((x) => norm(x))), out = [];
  for (const c of LEX[kind] || []) for (const nm of c.names || []) {
    const k = norm(nm); if (taken.has(k) || out.some((o) => norm(o.name) === k)) continue;
    if (k.startsWith(q) || k.split(/[\s-]+/).some((w) => w.length > 1 && w.startsWith(q))) out.push({ name: nm, n: 0, kn: true });
  }
  return out.slice(0, n);
}
