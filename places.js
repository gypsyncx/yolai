// Bulunan yerleri sıralar. Saf fonksiyonlar, Node ile test edilir.
const n = (s = '') => s.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9]+/g, ' ').trim();
export const dist = (a, b) => { const c = Math.cos(a.lat * Math.PI / 180); return Math.hypot((a.lat - b.lat) * 110.57, (a.lon - b.lon) * 111.32 * c); };
export const fromNominatim = (r) => { const a = r.address || {}; return { lat: +r.lat, lon: +r.lon, name: r.name || r.display_name.split(',')[0], full: r.display_name, area: area([a.neighbourhood || a.suburb || a.quarter || a.village, a.town || a.city_district || a.county, a.province || a.state || a.city]), imp: +r.importance || 0, big: /^(place|boundary)$/.test(r.category || r.class || '') }; };
export const fromPhoton = (f) => { const p = f.properties, [lon, lat] = f.geometry.coordinates; return { lat, lon, name: p.name || [p.street, p.housenumber].filter(Boolean).join(' '), full: [p.name, p.street, p.district, p.city, p.county, p.state].filter(Boolean).join(', '), area: area([p.district || p.locality, p.city || p.county, p.state]), imp: 0.2, big: p.osm_key === 'place' || p.osm_key === 'boundary', tr: !p.countrycode || p.countrycode === 'TR' }; };
const area = (l) => l.filter((x, i) => x && l.indexOf(x) === i);
export function rank(list, words, from) {
  const seen = [];
  return list.filter((p) => p.name && p.tr !== false).map((p) => {
    const km = dist(from, p), name = n(p.name), full = n(p.full); let score = -9;
    for (const w of words) { const q = n(w), t = q.split(' '), hit = t.filter((x) => full.includes(x)).length / t.length; score = Math.max(score, (name === q ? 3 : name.startsWith(q + ' ') ? 1.5 : 0) + hit * 2 - (hit < 1 ? 2 : 0) + p.imp * 3 + (t.length === 1 && p.big ? 1 : 0) - Math.min(1.5, km / 400)); }
    return { ...p, km, score, exact: words.some((w) => n(w) === name) };
  }).sort((a, b) => b.score - a.score).filter((p) => { if (seen.some((o) => n(o.name) === n(p.name) && dist(o, p) < 3)) return false; seen.push(p); return true; }).slice(0, 4);
}
export const title = (p) => [p.name, ...p.area.filter((x) => n(x) !== n(p.name)).slice(-2)].join(', ');
