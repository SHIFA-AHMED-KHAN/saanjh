// Multilingual search: English, Urdu script and Roman Urdu, with spelling tolerance.
// Each concept lists the words people actually type for it. "istri" finds "iron".

export const CONCEPTS = [
  ['iron', 'press', 'istri', 'isteri', 'istari', 'estri', 'استری', 'استري', 'پریس'],
  ['calculator', 'calc', 'calculater', 'calculator', 'hisab machine', 'کیلکولیٹر', 'کیلکولیٹر', 'حساب'],
  ['charger', 'adapter', 'chargr', 'charjer', 'چارجر', 'اڈاپٹر'],
  ['laptop', 'notebook computer', 'laptap', 'لیپ ٹاپ', 'لیپٹاپ'],
  ['kettle', 'ketli', 'kettli', 'chaye ki ketli', 'کیتلی', 'کیٹل'],
  ['pan', 'frying pan', 'fry pan', 'karahi', 'kadhai', 'tawa', 'کڑاہی', 'توا', 'فرائی پین'],
  ['spatula', 'kafgir', 'kaf gir', 'chamcha', 'کفگیر', 'چمچہ'],
  ['pot', 'patila', 'pateela', 'handi', 'degchi', 'پتیلا', 'ہانڈی', 'دیگچی'],
  ['drill', 'drill machine', 'barma', 'ڈرل', 'برما'],
  ['hammer', 'hathora', 'hathoda', 'ہتھوڑا'],
  ['screwdriver', 'pechkas', 'paichkas', 'peshkas', 'پیچ کس'],
  ['umbrella', 'chatri', 'chhatri', 'chattri', 'چھتری'],
  ['ladder', 'seerhi', 'sirhi', 'seedhi', 'سیڑھی'],
  ['bucket', 'balti', 'بالٹی'],
  ['fan', 'pankha', 'pankhaa', 'پنکھا'],
  ['heater', 'heatar', 'ہیٹر'],
  ['book', 'kitab', 'kitaab', 'textbook', 'کتاب'],
  ['notes', 'nots', 'نوٹس'],
  ['extension', 'extension board', 'extension cord', 'board', 'ایکسٹینشن'],
  ['cable', 'wire', 'taar', 'تار', 'کیبل'],
  ['headphones', 'earphones', 'handsfree', 'hands free', 'ہیڈفون', 'ہینڈز فری'],
  ['bicycle', 'cycle', 'saikal', 'saykal', 'سائیکل'],
  ['racket', 'racquet', 'raket', 'ریکٹ', 'بیڈمنٹن'],
  ['ball', 'gaind', 'گیند'],
  ['bat', 'balla', 'بلا', 'بیٹ'],
  ['mattress', 'gadda', 'گدا'],
  ['blanket', 'kambal', 'razai', 'کمبل', 'رضائی'],
  ['shawl', 'chadar', 'chaadar', 'شال', 'چادر'],
  ['dress', 'kapre', 'kapray', 'suit', 'کپڑے', 'جوڑا'],
  ['hair dryer', 'dryer', 'drier', 'ڈرائیر'],
  ['straightener', 'hair straightener', 'سٹریٹنر'],
  ['mirror', 'aaina', 'aina', 'آئینہ'],
  ['scissors', 'qainchi', 'kainchi', 'قینچی'],
  ['knife', 'chhuri', 'churi', 'چھری'],
  ['plate', 'plaet', 'thali', 'پلیٹ', 'تھالی'],
  ['glass', 'gilas', 'گلاس'],
  ['torch', 'flashlight', 'tarch', 'ٹارچ'],
  ['lamp', 'table lamp', 'lamp', 'لیمپ'],
  ['power bank', 'powerbank', 'پاور بینک'],
  ['speaker', 'spekar', 'اسپیکر', 'سپیکر'],
  ['mouse', 'maus', 'ماؤس'],
  ['keyboard', 'kibord', 'کی بورڈ'],
  ['usb', 'flash drive', 'lcd', 'yuesbi', 'یو ایس بی'],
  ['camera', 'kamra', 'کیمرہ'],
  ['tripod', 'stand', 'ٹرائی پوڈ'],
  ['sprayer', 'spray', 'spre', 'اسپرے'],
  ['geometry box', 'compass', 'parkaar', 'جیومیٹری'],
  ['lab coat', 'coat', 'apron', 'لیب کوٹ', 'کوٹ'],
  ['broom', 'jharu', 'jhaadu', 'جھاڑو'],
  ['vacuum', 'vacuum cleaner', 'ویکیوم'],
  ['suitcase', 'bag', 'attachi', 'atachi', 'بیگ', 'اٹیچی'],
];

// Categories with their names in all three languages (also searchable).
export const CATEGORY_KEYS = ['electronics', 'kitchen', 'tools', 'study', 'laundry', 'sports', 'events', 'others'];
export const CATEGORY_WORDS = {
  electronics: ['electronics', 'electronic', 'bijli', 'الیکٹرانکس', 'بجلی'],
  kitchen: ['kitchen', 'cooking', 'bawarchi khana', 'kichan', 'باورچی خانہ', 'کچن'],
  tools: ['tools', 'tool', 'auzaar', 'awzar', 'اوزار'],
  study: ['study', 'books', 'parhai', 'parhayi', 'پڑھائی', 'تعلیم'],
  laundry: ['laundry', 'clothing', 'kapre', 'dhulai', 'کپڑے', 'دھلائی'],
  sports: ['sports', 'khel', 'کھیل'],
  events: ['events', 'party', 'taqreeb', 'تقریب'],
  others: ['others', 'other', 'deegar', 'دیگر'],
};

// Normalise text: lower case, strip Urdu diacritics and punctuation, unify Arabic/Urdu letter forms,
// and squash Roman-Urdu spelling habits (double vowels, h after consonants, w/v).
export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[ً-ٰٟ۪-ۭ]/g, '') // Urdu/Arabic diacritics
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ہ').replace(/ه/g, 'ہ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function romanKey(s) {
  return norm(s)
    .replace(/ee|ii/g, 'i').replace(/oo|uu/g, 'u').replace(/aa/g, 'a')
    .replace(/([bcdgjkpt])h/g, '$1').replace(/w/g, 'v').replace(/q/g, 'k').replace(/z/g, 'j')
    .replace(/(.)\1+/g, '$1');
}

export function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

function close(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const ra = romanKey(a), rb = romanKey(b);
  if (ra === rb) return true;
  if (ra.length >= 4 && rb.startsWith(ra)) return true; // typing prefix: "calc"
  const tol = ra.length >= 7 ? 2 : ra.length >= 4 ? 1 : 0;
  return tol > 0 && Math.abs(ra.length - rb.length) <= tol && lev(ra, rb) <= tol;
}

// Expand a query into the set of words to look for.
export function expandQuery(q) {
  const nq = norm(q);
  if (!nq) return [];
  const words = new Set([nq, ...nq.split(' ').filter(Boolean)]);
  const out = new Set(words);
  for (const terms of [...CONCEPTS, ...Object.values(CATEGORY_WORDS)]) {
    const normed = terms.map(norm);
    if (normed.some((t) => [...words].some((w) => close(w, t) || (t.includes(' ') && t === nq)))) normed.forEach((t) => out.add(t));
  }
  return [...out];
}

// Score an item for a query (0 = no match).
export function scoreItem(item, terms, categoryNames = []) {
  if (!terms.length) return 1;
  const hay = norm([item.name, item.description, item.category, ...(categoryNames || [])].join(' '));
  const hayWords = hay.split(' ');
  const nameN = norm(item.name);
  let score = 0;
  for (const t of terms) {
    if (nameN.includes(t)) score += 5;
    else if (hay.includes(t)) score += 2;
    else if (hayWords.some((w) => close(t, w))) score += 1;
  }
  return score;
}

export function searchItems(items, q, catNameFn = () => []) {
  const terms = expandQuery(q);
  if (!terms.length) return items;
  return items
    .map((it) => ({ it, s: scoreItem(it, terms, [...catNameFn(it.category), ...(CATEGORY_WORDS[it.category] || [])]) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.it);
}
