// Smart Add Item: Gemini vision suggests the item NAME and CATEGORY only.
// Age and value are never estimated by AI — the owner types them.
// Needs a Gemini API key (Settings → Smart Add). Without a key the feature is switched off
// and the user fills the form by hand; nothing is faked.
import { getSetting, setSetting } from '../db.js';
import { CATEGORY_KEYS } from '../logic/search.js';

export const GEMINI_MODEL = 'gemini-2.5-flash';

export async function getGeminiKey() { return getSetting('geminiKey', ''); }
export async function setGeminiKey(k) { await setSetting('geminiKey', String(k || '').trim()); }

export async function recognizeItem(dataUrl, apiKey) {
  if (!apiKey) throw Object.assign(new Error('noKey'), { key: 'errGeminiKey' });
  const [meta, b64] = String(dataUrl).split(',');
  const mime = (meta.match(/data:(.*?);/) || [])[1] || 'image/jpeg';
  const prompt =
    'You help people list household items for lending. Look at the photo and identify the single main object. ' +
    `Reply with JSON only: {"name": short item name in English (2-4 words), "category": one of ${JSON.stringify(CATEGORY_KEYS)}, "confidence": 0-1}. ` +
    'Do not guess the age, price or condition.';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    }),
  });
  if (!res.ok) throw Object.assign(new Error('gemini ' + res.status), { key: res.status === 400 || res.status === 403 ? 'errGeminiKeyBad' : 'errGemini' });
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '{}';
  let out;
  try { out = JSON.parse(text.replace(/```json|```/g, '')); } catch { throw Object.assign(new Error('parse'), { key: 'errGemini' }); }
  const category = CATEGORY_KEYS.includes(out.category) ? out.category : 'others';
  return { name: String(out.name || '').slice(0, 40), category, confidence: Number(out.confidence) || 0 };
}
