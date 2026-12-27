// Saf hesaplar: ekran ve ağ yok, bu yüzden Node ile test edilebilir.
const RAD = Math.PI / 180;

// Rota noktaları [boylam, enlem]. Her noktaya baştan itibaren km ekler.
export function buildRoute(coords) {
  const cos = Math.cos(coords[Math.floor(coords.length / 2)][1] * RAD);
  const pts = coords.map(([lon, lat]) => ({ lat, lon, x: lon * 111.32 * cos, y: lat * 110.57, km: 0 }));
  for (let i = 1; i < pts.length; i++) {
    pts[i].km = pts[i - 1].km + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return { pts, cos, km: pts[pts.length - 1].km };
}

// Noktanın rotadaki izdüşümü. off: rotaya uzaklık (km), side: +1 gidiş yönünün sağı.
export function project(route, lat, lon, from = 0, to = Infinity) {
  const x = lon * 111.32 * route.cos, y = lat * 110.57, { pts } = route;
  let best = { off: Infinity, km: 0, side: 0 };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (b.km < from || a.km > to) continue;
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    if (!len) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len));
    const ex = x - a.x - t * dx, ey = y - a.y - t * dy, off = Math.hypot(ex, ey);
    if (off < best.off) best = { off, km: a.km + t * (b.km - a.km), side: dx * ey - dy * ex > 0 ? -1 : 1 };
  }
  return best;
}

// Araç konumu: önce son bilinen km çevresinde arar, dönüşlü yolda sıçramayı önler.
export function locate(route, lat, lon, last) {
  if (last != null) {
    const near = project(route, lat, lon, last - 1, last + 5);
    if (near.off < 0.15) return near;
  }
  return project(route, lat, lon);
}

export const MAX_OFF = 0.35; // km. Bundan uzağı yol üstü sayılmaz.

export function kindOf(t = {}) {
  if (t.highway === 'speed_camera') return 'radar';
  if (t.amenity === 'fuel') return 'fuel';
  if (/starbucks/i.test(`${t.brand || ''} ${t.name || ''}`)) return 'coffee';
  if (t.highway === 'services' || t.highway === 'rest_area') return 'rest';
  return null;
}

// OpenStreetMap kayıtlarından yalnızca yol üstünde ve gidiş yönünde olanlar.
export function onRoute(route, elements) {
  const out = [];
  for (const e of elements) {
    const kind = kindOf(e.tags), lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!kind || lat == null) continue;
    const p = project(route, lat, lon);
    if (kind === 'radar' ? p.off > 0.05 : p.off > MAX_OFF || p.side < 0) continue;
    const twin = out.find((o) => o.kind === kind && Math.abs(o.km - p.km) < 0.15);
    if (twin) continue;
    out.push({ id: `${e.type}${e.id}`, kind, lat, lon, km: p.km, name: e.tags.name || e.tags.brand || NAMES[kind] });
  }
  return out.sort((a, b) => a.km - b.km);
}
export const NAMES = { fuel: 'Benzinlik', coffee: 'Starbucks', rest: 'Dinlenme tesisi', radar: 'Sabit hız kamerası' };

// Sorgu için rotayı seyreltir.
export function thin(route, maxPts = 180) {
  const step = Math.max(0.3, route.km / maxPts), out = [];
  let next = 0;
  for (const p of route.pts) if (p.km >= next) { out.push(p); next = p.km + step; }
  out.push(route.pts[route.pts.length - 1]);
  return out;
}

export const nextOf = (places, kind, km) => places.find((p) => p.kind === kind && p.km > km + 0.2);

export function spoken(km) {
  if (km < 1) return `${Math.max(100, Math.round(km * 10) * 100)} metre`;
  return `${km < 10 ? String(Math.round(km * 10) / 10).replace('.', ',') : Math.round(km)} kilometre`;
}

// Söylenecek sıradaki uyarı. said: daha önce söylenenler (Set).
// Gece mola sıklaşır. hour: yerel saat.
export const breakAfter = (hour = 12) => (hour >= 22 || hour < 6 ? 90 : 120);
export const nextStop = (places, km) => places.find((p) => (p.kind === 'rest' || p.kind === 'fuel') && p.km > km + 0.2);
export function restAdvice(places, km) {
  const p = nextStop(places, km);
  return p ? `${spoken(p.km - km)} ileride, yolunun üstünde ${p.name} var. Orada mola verelim.` : 'İlk dinlenme tesisi tabelasında mola verelim.';
}
export const sleepyText = (places, km) => `Uykun varsa sürmeye devam etme. ${restAdvice(places, km)} Yirmi dakika kestir. Gözlerin kapanıyorsa bekleme, ilk güvenli çıkışta dur.`;

export function alertFor({ places, steps, km, speed, range, driveMin, said, hour }) {
  const once = (id, text) => (said.has(id) ? null : (said.add(id), text));
  const lead = speed > 80 ? 2 : 0.6;
  for (const s of steps) if (s.km > km && s.km - km < lead) { const r = once(`s${s.km}`, `${spoken(s.km - km)} sonra ${s.text}.`); if (r) return r; }
  for (const p of places) {
    const d = p.km - km;
    if (d <= 0) continue;
    if (p.kind === 'radar' && d < 1.5) { const r = once(p.id, `${spoken(d)} ileride sabit hız kamerası var.`); if (r) return r; }
    if (p.kind === 'coffee' && d < 10) { const r = once(p.id, `${spoken(d)} ileride, yolunun üstünde Starbucks var.`); if (r) return r; }
  }
  if (range != null && range < 80) {
    const f = nextOf(places, 'fuel', km);
    const r = once('range', `Menzilin ${Math.round(range)} kilometreye düştü. ${f ? `Yolunun üstündeki ilk benzinlik ${spoken(f.km - km)} ileride.` : 'Önünde kayıtlı benzinlik göremiyorum, ilk tabelada dur.'}`);
    if (r) return r;
  }
  const limit = breakAfter(hour);
  if (driveMin >= limit) return once('rest', `${limit === 120 ? 'İki saattir' : 'Bir buçuk saattir'} yoldasın${limit < 120 ? ' ve gece sürüyorsun' : ''}. ${restAdvice(places, km)}`);
  return null;
}

// OSRM adımlarından yalnızca söylenmeye değer olanlar.
export function stepsOf(route, legs) {
  const dir = { left: 'sola dön', right: 'sağa dön', 'slight left': 'hafif sola', 'slight right': 'hafif sağa', 'sharp left': 'keskin sola dön', 'sharp right': 'keskin sağa dön', uturn: 'U dönüşü yap', straight: 'düz devam et' };
  let m = 0; const total = legs.reduce((a, l) => a + l.distance, 0) || 1, out = [];
  for (const l of legs) for (const s of l.steps) {
    const { type, modifier } = s.maneuver, km = (m / total) * route.km, to = s.destinations ? `, ${s.destinations.split(/[,:]/).slice(0, 2).join(' ').trim()} yönü` : '';
    m += s.distance;
    const right = !/left/.test(modifier || '');
    if (type === 'arrive') out.push({ km: route.km - 0.01, text: 'varış noktan' });
    else if (type === 'fork') out.push({ km, text: `yol ayrımında ${right ? 'sağdan' : 'soldan'} devam et${to}` });
    else if (type === 'off ramp') out.push({ km, text: `${right ? 'sağdaki' : 'soldaki'} çıkıştan çık${to}` });
    else if (type === 'roundabout' || type === 'rotary') out.push({ km, text: `göbekten ${s.maneuver.exit || 1}. çıkıştan çık` });
    else if ((type === 'turn' || type === 'end of road') && modifier !== 'straight') out.push({ km, text: (dir[modifier] || 'dön') + to });
  }
  return out;
}
