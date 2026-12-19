/**
 * Multilingual Speech & Voice Selection Engine (ai-speech.js)
 *
 * Uses the browser Web Speech API (window.speechSynthesis) with:
 * - Installed voice inspection & quality-ranked selection (en-IN, hi-IN, en-US/GB)
 * - Automatic English / Devanagari Hindi / Roman Hinglish detection
 * - Phonetic normalization for Roman Hinglish & technical Java/DSA terms
 * - Punctuation-aware sentence grouping & chunking to avoid gaps and abrupt voice switches
 * - Safe handling when voices are unavailable or when browser voices use external services
 */

const DEVANAGARI_RE = /[\u0900-\u097F]/;

// Strong, unambiguous Roman Hindi / Hinglish markers (lowercase)
const HINGLISH_MARKERS = new Set([
  'hai', 'hain', 'nahi', 'naheen', 'nhi', 'kya', 'kaise', 'kaisa', 'kaisi',
  'kyunki', 'kyuki', 'kyon', 'kyu', 'bhai', 'yaar', 'acha', 'accha',
  'theek', 'thik', 'karo', 'karna', 'karta', 'karti', 'karte', 'karunga',
  'hota', 'hoti', 'hote', 'raha', 'rahi', 'rahe', 'chahiye', 'bohot',
  'bahut', 'bilkul', 'matlab', 'agar', 'lekin', 'phir', 'fir', 'pehle',
  'baad', 'zyada', 'thoda', 'abhi', 'yahan', 'wahan', 'kuch', 'kuchh',
  'sab', 'dekho', 'batao', 'suno', 'samjho', 'samajh', 'samjha', 'chalo',
  'aap', 'hum', 'tum', 'mera', 'meri', 'mere', 'apna', 'apne', 'apni',
  'iska', 'uska', 'wala', 'wali', 'wale', 'liye', 'saath', 'bina',
  'mein', 'aur', 'hoga', 'hogi', 'honge', 'sakta', 'sakti', 'sakte',
  'padega', 'padta', 'milta', 'milti', 'bana', 'banaya', 'diya', 'liya',
  'gaya', 'gayi', 'aaya', 'aayi', 'namaste', 'dhanyavaad', 'shukriya',
  'zaroor', 'zaruri', 'aasaan', 'mushkil', 'jaise', 'waise', 'kitna', 'kitni'
]);

// Phonetic respellings so English / Indian-English TTS phonemes pronounce Roman Hinglish naturally
const HINGLISH_PRONUNCIATION_MAP = {
  hai: 'hay',
  hain: 'hain',
  nahi: 'naheen',
  nhi: 'naheen',
  kya: 'kyaa',
  kaise: 'kaisay',
  kaisa: 'kaisaa',
  kaisi: 'kaisee',
  kyunki: 'kyoonki',
  kyuki: 'kyoonki',
  kyon: 'kyon',
  kyu: 'kyoon',
  bhai: 'bhaai',
  acha: 'achchha',
  accha: 'achchha',
  thik: 'theek',
  liye: 'liyay',
  pehle: 'pehlay',
  dekho: 'daykho',
  lekin: 'laykin',
  chahiye: 'chaahiyay',
  bohot: 'bahut',
  mein: 'main',
  batao: 'bataao',
  zyada: 'zyaada',
  thoda: 'thodaa',
  abhi: 'abhee',
  yahan: 'yahaan',
  wahan: 'wahaan',
  kuch: 'kuchh',
  raha: 'rahaa',
  rahi: 'rahee',
  rahe: 'rahay',
  hota: 'hotaa',
  hoti: 'hotee',
  hote: 'hotay',
  hoga: 'hogaa',
  hogi: 'hogee',
  sakta: 'saktaa',
  sakti: 'saktee',
  sakte: 'saktay',
  samjho: 'samjho',
  karna: 'karnaa',
  karta: 'kartaa',
  karti: 'kartee',
  namaste: 'namastay',
  phir: 'phir',
  fir: 'phir',
  apne: 'apnay',
  wale: 'waalay',
  waise: 'waisay',
  jaise: 'jaisay'
};

// Technical terms & Java/DSA identifiers normalized for clear pronunciation
const TECH_TERM_REPLACEMENTS = [
  [/\bO\(\s*1\s*\)/g, 'O of 1'],
  [/\bO\(\s*n\s*\)/gi, 'O of n'],
  [/\bO\(\s*log\s*n\s*\)/gi, 'O of log n'],
  [/\bO\(\s*n\s*log\s*n\s*\)/gi, 'O of n log n'],
  [/\bO\(\s*n\s*(?:\^2|²)\s*\)/gi, 'O of n squared'],
  [/\bO\(\s*V\s*\+\s*E\s*\)/g, 'O of V plus E'],
  [/\bArrayList\b/g, 'Array List'],
  [/\bLinkedList\b/g, 'Linked List'],
  [/\bHashMap\b/g, 'Hash Map'],
  [/\bTreeMap\b/g, 'Tree Map'],
  [/\bHashSet\b/g, 'Hash Set'],
  [/\bPriorityQueue\b/g, 'Priority Queue'],
  [/\bStringBuilder\b/g, 'String Builder'],
  [/\bNullPointerException\b/g, 'Null Pointer Exception'],
  [/\bStackOverflowError\b/g, 'Stack Overflow Error'],
  [/\bDSA\b/g, 'D S A'],
  [/\bAPIs\b/g, 'A P Is'],
  [/\bAPI\b/g, 'A P I'],
  [/\bSQL\b/g, 'S Q L'],
  [/\bJVM\b/g, 'J V M'],
  [/\bJDK\b/g, 'J D K'],
  [/\bJRE\b/g, 'J R E'],
  [/\bOOP\b/g, 'O O P'],
  [/\bDBMS\b/g, 'D B M S'],
  [/\bBFS\b/g, 'B F S'],
  [/\bDFS\b/g, 'D F S'],
  [/\bDP\b/g, 'D P'],
  [/\bSSE\b/g, 'S S E'],
  [/\bURL\b/g, 'U R L'],
  [/\bUI\b/g, 'U I'],
  [/\bCGPA\b/g, 'C G P A'],
  [/\bB\.Tech\b/gi, 'B Tech'],
  [/\s*->\s*/g, ', leads to, '],
  [/\s*=>\s*/g, ', returns, '],
  [/\s*!=\s*/g, ' not equal to '],
  [/\s*===\s*/g, ' strictly equals '],
  [/\s*==\s*/g, ' equals '],
  [/\s*>=\s*/g, ' greater than or equal to '],
  [/\s*<=\s*/g, ' less than or equal to ']
];

/**
 * Strips markdown, code blocks, URLs, and citation badges for clean speech.
 */
export function stripMarkdownForSpeech(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText
    .replace(/```[\s\S]*?```/g, ' code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[\d+\]/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/\|/g, ' ')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detects whether text is Devanagari Hindi ('hi'), Roman Hinglish ('hinglish'), or English ('en').
 */
export function detectSpeechLanguage(text) {
  if (!text || typeof text !== 'string') return 'en';
  const devanagariMatches = text.match(/[\u0900-\u097F]/g);
  if (devanagariMatches && devanagariMatches.length >= 3) {
    return 'hi';
  }

  const words = text
    .toLowerCase()
    .replace(/[^a-z\s']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return 'en';

  let markerCount = 0;
  for (const w of words) {
    if (HINGLISH_MARKERS.has(w)) markerCount++;
  }

  if (markerCount >= 2 || (words.length <= 8 && markerCount >= 1) || (markerCount / words.length) >= 0.14) {
    return 'hinglish';
  }
  return 'en';
}

/**
 * Normalizes technical terms, punctuation rhythm, and Roman Hinglish words for natural TTS.
 */
export function normalizeSpeechText(rawText, detectedLang = null) {
  const cleaned = stripMarkdownForSpeech(rawText);
  if (!cleaned) return '';

  const lang = detectedLang || detectSpeechLanguage(cleaned);
  let out = cleaned;

  for (const [pattern, replacement] of TECH_TERM_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }

  if (lang === 'hinglish') {
    out = out.replace(/\b([A-Za-z]+)\b/g, (word) => {
      const lower = word.toLowerCase();
      return HINGLISH_PRONUNCIATION_MAP[lower] || word;
    });
  }

  // Improve punctuation rhythm and breathing pauses
  out = out
    .replace(/\s*[;—–]+\s*/g, ', ')
    .replace(/\s*:\s*/g, ': ')
    .replace(/([.!?।])([^\s"'\d])/g, '$1 $2')
    .replace(/,([^\s\d])/g, ', $1')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
}

/**
 * Scores an installed SpeechSynthesisVoice for a target language ('en' | 'hinglish' | 'hi').
 */
export function scoreVoice(voice, targetLang = 'en') {
  if (!voice || typeof voice !== 'object') return -1;
  const lang = String(voice.lang || '').toLowerCase();
  const name = String(voice.name || '').toLowerCase();
  let score = 0;

  // Language suitability
  if (targetLang === 'hi') {
    if (lang === 'hi-in') score += 100;
    else if (lang.startsWith('hi')) score += 90;
    else if (lang === 'en-in') score += 45;
    else if (lang.startsWith('en')) score += 20;
    else return -1;
  } else if (targetLang === 'hinglish') {
    // Indian English voices handle mixed Hindi + English technical terms most smoothly
    if (lang === 'en-in') score += 100;
    else if (lang === 'hi-in') score += 80;
    else if (lang === 'en-gb' || lang === 'en-us') score += 55;
    else if (lang.startsWith('en')) score += 45;
    else return -1;
  } else {
    if (lang === 'en-in') score += 85;
    else if (lang === 'en-us' || lang === 'en-gb') score += 80;
    else if (lang.startsWith('en')) score += 65;
    else return -1;
  }

  // Voice quality tier
  if (/\b(natural|neural|online)\b/.test(name)) score += 35;
  if (/\bgoogle\b/.test(name)) score += 30;
  if (/\b(heera|ravi|neerja|swara|madhur|aria|jenny|zira|samantha|daniel)\b/.test(name)) score += 18;
  if (/\bmicrosoft\b/.test(name)) score += 8;
  if (/\bespeak\b/.test(name)) score -= 30;
  if (voice.default) score += 3;

  return score;
}

/**
 * Selects the highest-quality voice from available voices for the target language.
 */
export function selectBestVoice(voices, targetLang = 'en') {
  const list = Array.isArray(voices) ? voices : [];
  let best = null;
  let bestScore = -1;

  for (const voice of list) {
    const s = scoreVoice(voice, targetLang);
    if (s > bestScore) {
      bestScore = s;
      best = voice;
    }
  }

  const fallbackLangTag = targetLang === 'hi' ? 'hi-IN' : targetLang === 'hinglish' ? 'en-IN' : 'en-US';
  return {
    voice: best,
    langTag: best?.lang || fallbackLangTag,
    usesExternalService: best ? best.localService === false : false,
    score: bestScore
  };
}

/**
 * Splits normalized speech text into punctuation-aware chunks grouped by compatible voice
 * to avoid long-utterance stalls and abrupt mid-sentence voice switches.
 */
export function chunkSpeechText(text, defaultLang = null, maxChars = 190) {
  const cleaned = stripMarkdownForSpeech(text);
  if (!cleaned) return [];

  const docLang = defaultLang || detectSpeechLanguage(cleaned);
  // Split at sentence boundaries while keeping punctuation
  const rawSentences = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map(s => s.trim())
    .filter(Boolean);

  const chunks = [];

  for (const sentence of rawSentences) {
    const sentLang = DEVANAGARI_RE.test(sentence) ? 'hi' : docLang;
    const normalized = normalizeSpeechText(sentence, sentLang);
    if (!normalized) continue;

    // Split overly long sentences at clause boundaries
    const subParts = [];
    if (normalized.length <= maxChars) {
      subParts.push(normalized);
    } else {
      const clauses = normalized.split(/(?<=[,;:])\s+/);
      let current = '';
      for (const clause of clauses) {
        if (!current) {
          current = clause;
        } else if (current.length + 1 + clause.length <= maxChars) {
          current += ` ${clause}`;
        } else {
          subParts.push(current);
          current = clause;
        }
      }
      if (current) subParts.push(current);
    }

    for (const part of subParts) {
      const prev = chunks[chunks.length - 1];
      if (prev && prev.lang === sentLang && prev.text.length + 1 + part.length <= maxChars) {
        prev.text += ` ${part}`;
      } else {
        chunks.push({ text: part, lang: sentLang });
      }
    }
  }

  return chunks;
}

/**
 * Safely retrieves installed browser/system speechSynthesis voices.
 */
export function getAvailableVoices() {
  try {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth || typeof synth.getVoices !== 'function') return [];
    const voices = synth.getVoices();
    return Array.isArray(voices) ? voices : [];
  } catch {
    return [];
  }
}

/**
 * Registers a listener for asynchronous browser voice loading (voiceschanged).
 */
export function onVoicesReady(callback) {
  try {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth || typeof callback !== 'function') return;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', () => callback(getAvailableVoices()), { once: false });
    }
  } catch {}
}

/**
 * Returns natural speech rate/pitch parameters per detected language.
 */
export function getSpeechProsody(lang) {
  if (lang === 'hi') return { rate: 0.95, pitch: 1.0, volume: 1.0 };
  if (lang === 'hinglish') return { rate: 0.94, pitch: 1.0, volume: 1.0 };
  return { rate: 0.98, pitch: 1.0, volume: 1.0 };
}
