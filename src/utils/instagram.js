export function formatInstagramHandle(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^@+/, '')
    .replace(/[/?#].*$/, '')
    .trim();
}

export function getInstagramUrl(raw) {
  const handle = formatInstagramHandle(raw);
  return handle ? `https://instagram.com/${handle}` : '';
}
