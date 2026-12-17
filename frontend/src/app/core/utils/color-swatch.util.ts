const FALLBACK_GRAY_HEXES = new Set([
  '#cfcfcf',
  '#cccccc',
  '#9e9e9e',
  '#999999',
  '#9ca3af',
  '#a3a3a3',
  '#a8a8a8',
  '#b0b0b0',
  '#cbd5e1',
  '#808080',
]);

const EXACT_COLOR_MAP: Record<string, string> = {
  // 12 màu chuẩn từ FashionShop Java gốc
  be: '#d8c3a5',
  'trắng': '#ffffff',
  'xanh nhạt': '#bcd4e6',
  'đen': '#111111',
  camel: '#c19a6b',
  'xám tro': '#8d9096',
  kem: '#f3ead3',
  'xanh denim': '#4a6fa5',
  'nâu': '#6f4e37',
  'xanh rêu': '#6b7a3d',
  'hồng phấn': '#f4c2c2',
  'xanh navy': '#1f2a44',

  // Các màu thời trang phổ biến khác trong DB
  'xanh bơ': '#9ab973',
  'bơ': '#9ab973',
  'xanh mint': '#98e2c6',
  'xanh bạc hà': '#98e2c6',
  'xanh ngọc': '#48b5a3',
  'xanh lá': '#2e7d32',
  'xanh lá cây': '#2e7d32',
  'xanh cốm': '#a8c66c',
  'xanh dương': '#2563eb',
  'xanh lam': '#2563eb',
  'xanh da trời': '#7dd3fc',
  'xanh biển': '#0284c7',
  'xanh coban': '#1d4ed8',
  'xanh than': '#1e293b',
  'xanh đen': '#172554',
  'xanh pastel': '#bfdbfe',

  'trắng kem': '#faf6ee',
  'trắng ngà': '#f8f5ec',
  'trắng sữa': '#fdfbf7',
  'be đậm': '#c5ae8d',
  'be nhạt': '#e6d7c3',
  'be sáng': '#ebe0d0',
  'vàng kem': '#f5e6b3',
  'vàng bơ': '#f3e5ab',
  'vàng nhạt': '#fef08a',
  'vàng pastel': '#fef3c7',
  'vàng mù tạt': '#d4a017',
  'vàng': '#eab308',

  'hồng': '#f472b6',
  'hồng nhạt': '#fbcfe8',
  'hồng pastel': '#fadadd',
  'hồng đất': '#c48189',
  'hồng ruốc': '#d48c94',
  'hồng sen': '#ec4899',
  'hồng đậm': '#db2777',
  'hồng hoa nhí': '#f4b6c2',

  'đỏ': '#dc2626',
  'đỏ đô': '#800020',
  'đỏ rượu': '#722f37',
  'đỏ rượu vang': '#722f37',
  'đỏ gạch': '#b94a3e',
  'đỏ tươi': '#ef4444',
  'đỏ mận': '#7f1d1d',

  'cam': '#f97316',
  'cam đất': '#c86442',
  'cam cháy': '#c2410c',
  'cam pastel': '#fed7aa',
  'cam đào': '#fdbcb4',

  'tím': '#9333ea',
  'tím pastel': '#d8b4fe',
  'tím nhạt': '#e9d5ff',
  'tím oải hương': '#c4b5fd',
  'tím than': '#312e81',
  'tím đậm': '#581c87',

  'nâu đất': '#7c4d32',
  'nâu tây': '#8b5e3c',
  'nâu đậm': '#4a2c1d',
  'nâu nhạt': '#a67b5b',
  'nâu cafe': '#5c4033',
  'nâu socola': '#3d2314',

  'xám': '#80848c',
  'xám nhạt': '#cbd5e1',
  'xám đậm': '#475569',
  'xám chì': '#4b5563',
  'xám tiêu': '#94a3b8',
  ghi: '#9ca3af',
  'ghi sáng': '#cbd5e1',
  'ghi đậm': '#64748b',

  // English fallbacks
  black: '#111111',
  white: '#ffffff',
  beige: '#d8c3a5',
  cream: '#f3ead3',
  navy: '#1f2a44',
  blue: '#2563eb',
  'light blue': '#bcd4e6',
  denim: '#4a6fa5',
  green: '#2e7d32',
  olive: '#6b7a3d',
  avocado: '#9ab973',
  mint: '#98e2c6',
  pink: '#f4c2c2',
  red: '#dc2626',
  burgundy: '#800020',
  yellow: '#eab308',
  orange: '#f97316',
  purple: '#9333ea',
  lavender: '#c4b5fd',
  brown: '#6f4e37',
  gray: '#8d9096',
  grey: '#8d9096',
};

const KEYWORD_RULES: [RegExp, string][] = [
  [/bơ|avocado/, '#9ab973'],
  [/rêu|olive/, '#6b7a3d'],
  [/mint|bạc hà/, '#98e2c6'],
  [/ngọc|teal|turquoise/, '#48b5a3'],
  [/denim|jean/, '#4a6fa5'],
  [/navy|than/, '#1f2a44'],
  [/xanh lá|cốm|green/, '#2e7d32'],
  [/xanh nhạt|pastel|da trời/, '#bcd4e6'],
  [/xanh|blue/, '#3b82f6'],
  [/hồng đất|ruốc/, '#c48189'],
  [/hồng|pink|rose/, '#f4c2c2'],
  [/đỏ đô|rượu|mận|burgundy|wine/, '#800020'],
  [/đỏ gạch/, '#b94a3e'],
  [/đỏ|red/, '#dc2626'],
  [/cam đất|cháy/, '#c86442'],
  [/cam|đào|orange|peach/, '#f97316'],
  [/vàng kem|vàng bơ|vàng nhạt/, '#f5e6b3'],
  [/vàng|yellow|gold/, '#eab308'],
  [/tím nhạt|oải hương|pastel|lavender/, '#d8b4fe'],
  [/tím|purple|violet/, '#9333ea'],
  [/camel|da bò/, '#c19a6b'],
  [/nâu|cafe|socola|brown/, '#6f4e37'],
  [/kem|cream|ivory|ngà/, '#f3ead3'],
  [/be|beige|khaki|kaki/, '#d8c3a5'],
  [/trắng|white/, '#ffffff'],
  [/đen|black/, '#111111'],
  [/xám|ghi|gray|grey/, '#8d9096'],
];

/**
 * Resolve a reliable CSS hex color from Vietnamese/English color name + optional API hex.
 * Overrides generic fallback grays returned by backend when a named color can be matched.
 */
export function resolveColorHex(name: string | null | undefined, apiHex?: string | null): string {
  const normalizedApi = (apiHex || '').trim().toLowerCase();
  const key = (name || '').trim().toLowerCase().replace(/\s+/g, ' ');

  if (key && EXACT_COLOR_MAP[key]) {
    return EXACT_COLOR_MAP[key];
  }

  if (normalizedApi && /^#[0-9a-f]{3,8}$/i.test(normalizedApi) && !FALLBACK_GRAY_HEXES.has(normalizedApi)) {
    return normalizedApi;
  }

  if (key) {
    for (const [pattern, hex] of KEYWORD_RULES) {
      if (pattern.test(key)) {
        return hex;
      }
    }
  }

  return normalizedApi && /^#[0-9a-f]{3,8}$/i.test(normalizedApi) ? normalizedApi : '#cfcfcf';
}
