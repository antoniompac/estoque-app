const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';

export async function recognizeText(dataUrl) {
  const { default: Tesseract } = await import(/* @vite-ignore */ TESSERACT_URL);
  const { data } = await Tesseract.recognize(dataUrl, 'por');
  return data.text;
}

export function moneyCandidates(text) {
  const matches = text.match(/\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2}/g) || [];
  const values = matches
    .map((m) => Number(m.replace(/\.(?=\d{3},)/g, '').replace(',', '.')))
    .filter((n) => n > 0 && n < 100000);
  return [...new Set(values)].sort((a, b) => b - a);
}
