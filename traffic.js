// Rota seçenekleri. TomTom anahtarı varsa canlı trafikli, yoksa OSRM ile trafiksiz.
import { buildRoute, stepsOf } from './route.js';
export const tomtomUrl = (a, b, key) => `https://api.tomtom.com/routing/1/calculateRoute/${a.lat},${a.lon}:${b.lat},${b.lon}/json?key=${encodeURIComponent(key)}&traffic=true&travelMode=car&routeType=fastest&maxAlternatives=2&computeTravelTimeFor=all&instructionsType=coded`;
export const osrmUrl = (a, b) => `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson&steps=true&alternatives=true`;

const DO = { TURN_LEFT: 'sola dön', TURN_RIGHT: 'sağa dön', SHARP_LEFT: 'keskin sola dön', SHARP_RIGHT: 'keskin sağa dön', BEAR_LEFT: 'hafif sola', BEAR_RIGHT: 'hafif sağa', KEEP_LEFT: 'soldan devam et', KEEP_RIGHT: 'sağdan devam et', MAKE_UTURN: 'U dönüşü yap', TRY_MAKE_UTURN: 'uygun yerde U dönüşü yap', TAKE_EXIT: 'çıkıştan çık', MOTORWAY_EXIT_LEFT: 'soldaki çıkıştan çık', MOTORWAY_EXIT_RIGHT: 'sağdaki çıkıştan çık', ENTER_MOTORWAY: 'otoyola gir', ENTER_FREEWAY: 'otoyola gir', ENTER_HIGHWAY: 'ana yola gir', ENTRANCE_RAMP: 'bağlantı yoluna gir', SWITCH_PARALLEL_ROAD: 'yan yola geç', SWITCH_MAIN_ROAD: 'ana yola geç', TAKE_FERRY: 'feribota bin' };
export function fromTomTom(j) {
  return (j.routes || []).map((r) => {
    const m = r.summary, b = buildRoute(r.legs.flatMap((l) => l.points.map((p) => [p.longitude, p.latitude]))), ins = r.guidance?.instructions || [], at = (i) => (i.routeOffsetInMeters / (m.lengthInMeters || 1)) * b.km, use = {}, steps = [];
    ins.forEach((i, k) => {
      const road = i.roadNumbers?.[0] || i.street, len = (ins[k + 1]?.routeOffsetInMeters ?? m.lengthInMeters) - i.routeOffsetInMeters; if (road) use[road] = (use[road] || 0) + len;
      const to = i.signpostText ? `, ${i.signpostText.split(/[/,;]/).slice(0, 2).join(' ').trim()} yönü` : /TURN|BEAR/.test(i.maneuver) && i.street ? `, ${i.street}` : '';
      if (/^ARRIVE/.test(i.maneuver)) steps.push({ km: b.km - 0.01, text: 'varış noktan' });
      else if (/^ROUNDABOUT/.test(i.maneuver)) steps.push({ km: at(i), text: `göbekten ${i.roundaboutExitNumber || 1}. çıkıştan çık` });
      else if (DO[i.maneuver]) steps.push({ km: at(i), text: DO[i.maneuver] + to });
    });
    return { ...b, steps, minutes: m.travelTimeInSeconds / 60, delay: (m.noTrafficTravelTimeInSeconds ? m.travelTimeInSeconds - m.noTrafficTravelTimeInSeconds : m.trafficDelayInSeconds || 0) / 60, roads: Object.entries(use).sort((x, y) => y[1] - x[1]).map((x) => x[0]), live: true };
  }).sort((a, b) => a.minutes - b.minutes);
}
export function fromOsrm(j) {
  return (j.routes || []).map((r) => { const b = buildRoute(r.geometry.coordinates), use = {}; r.legs.forEach((l) => l.steps.forEach((s) => { const n = s.ref?.split(';')[0].trim() || s.name; if (n) use[n] = (use[n] || 0) + s.distance; })); return { ...b, steps: stepsOf(b, r.legs), minutes: r.duration / 60, delay: 0, roads: Object.entries(use).sort((x, y) => y[1] - x[1]).map((x) => x[0]), live: false }; }).sort((a, b) => a.minutes - b.minutes);
}
// Her rotaya onu ötekilerden ayıran yolun adını verir.
export function label(list) {
  return list.map((r, i) => { const own = r.roads.find((x) => list.every((o, k) => k === i || !o.roads.slice(0, 3).includes(x))); return own || r.roads[0] || `${i + 1}. yol`; });
}
// Rota seçimi: "ikinci", "en hızlı", "en kısa", "O-4'ten gidelim". Bulamazsa -1.
export function choose(text, list, names) {
  const t = text.toLocaleLowerCase('tr'), sq = (x) => x.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9]/g, '');
  const low = (f) => list.reduce((b, r, i) => (f(r) < f(list[b]) ? i : b), 0);
  if (/hızlı|çabuk|trafiksiz|fark etmez/.test(t)) return low((r) => r.minutes); if (/kısa|yakın/.test(t)) return low((r) => r.km);
  const n = names.findIndex((x) => sq(x).length > 1 && sq(t).includes(sq(x))); if (n >= 0) return n;
  const o = [/birinci|\bilk|^(bir|1)([ .,]|$)/, /ikinci|^(iki|2)([ .,]|$)/, /üçüncü|^(üç|3)([ .,]|$)/].findIndex((r) => r.test(t)); return o < list.length ? o : -1;
}
// İki rota pratikte aynı yol mu? b'nin noktalarının çoğu a'ya yakınsa aynıdır.
export function same(a, b, from = 0) {
  const A = a.pts.filter((p) => p.km >= from), step = Math.max(1, Math.floor(b.pts.length / 60)); let hit = 0, all = 0;
  for (let i = 0; i < b.pts.length; i += step) { all++; const p = b.pts[i], x = p.lon * 111.32 * a.cos, y = p.lat * 110.57; for (let k = 1; k < A.length; k++) { const u = A[k - 1], v = A[k], dx = v.x - u.x, dy = v.y - u.y, q = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - u.x) * dx + (y - u.y) * dy) / q)); if (Math.hypot(x - u.x - t * dx, y - u.y - t * dy) < 0.12) { hit++; break; } } }
  return hit / all > 0.9;
}
