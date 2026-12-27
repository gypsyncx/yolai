import { alertFor, locate, nextOf, nextStop, onRoute, sleepyText, spoken, thin } from './route.js';
import { faceSvg } from './drawing.js';
import { isNo, isYes, parse, variants } from './intent.js?v=7';
import { mount, zoneOf } from './scene.js?v=7';
import { choose, fromOsrm, fromTomTom, label, osrmUrl, same, tomtomUrl } from './traffic.js?v=4';
import { fromNominatim, fromPhoton, rank, title } from './places.js?v=3';
const $ = (i) => document.getElementById(i), store = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const s = { here: null, trip: null, places: [], placesOk: false, km: 0, speed: 0, said: new Set(), off: 0, used: 0, range: null, driveMs: 0, last: 0, idle: 0, sleepy: 0, talking: false, awaiting: true, started: false, token: 0 };

/* ---------- ses ---------- */
let voice = null; const synth = window.speechSynthesis;
const pickVoice = () => { const a = (synth?.getVoices() || []).filter((v) => /^tr/i.test(v.lang) && !/cem/i.test(v.name)); voice = a.find((v) => /yelda/i.test(v.name)) || a[0] || null; };
if (synth) { pickVoice(); synth.onvoiceschanged = pickVoice; }
// iPhone, mikrofon açıkken sesi kısabiliyor. Konuşurken oynatma kipine geç.
const session = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };
const diag = { gps: 'bekleniyor', mic: SR0() ? 'hazır' : 'bu tarayıcıda yok', net: '' };
function SR0() { return window.SpeechRecognition || window.webkitSpeechRecognition; }
const showDiag = () => { $('diag').textContent = `Konum: ${diag.gps}. Mikrofon: ${diag.mic}.${diag.net ? ` Son hata: ${diag.net}.` : ''}`; };
// YolAI navigasyon değildir: dönüş tarifi vermez. Rota yalnızca öndeki yerleri ve trafiği bilmek içindir.
const note = (text) => { $('txt').textContent = text; };
function say(text) {
  $('txt').textContent = text; if (!synth || !s.started || s.mute) return;
  try { rec?.abort(); } catch {}
  session('playback'); synth.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'tr-TR'; if (voice) u.voice = voice;
  s.talking = true; mic(); const id = ++s.token; let guard;
  const end = () => { if (id !== s.token) return; clearTimeout(guard); s.talking = false; listen(); };
  guard = setTimeout(end, 4000 + text.length * 110); u.onend = end; u.onerror = end; synth.speak(u);
}
const SR = SR0(); let rec = null, on = false, want = true, fails = 0;
if (SR) {
  rec = new SR(); rec.lang = 'tr-TR'; rec.interimResults = true;
  // Bazı iPhone'lar "bitti" bilgisini göndermiyor: 1,6 saniye sessizlikte cümleyi biz bitiririz.
  let quiet = 0, done = false, last = '';
  const finish = () => { clearTimeout(quiet); if (done || !last.trim()) return; done = true; fails = 0; const t = last.trim(); try { rec.stop(); } catch {} handle(t); };
  rec.onstart = () => { on = true; done = false; last = ''; diag.mic = 'dinliyor'; showDiag(); mic(); };
  rec.onspeechstart = () => { energy = 1; };
  rec.onresult = (e) => { if (done) return; last = Array.from(e.results, (r) => r[0].transcript).join(' '); energy = 1; $('heard').textContent = last; clearTimeout(quiet); if (e.results[e.results.length - 1].isFinal) finish(); else quiet = setTimeout(finish, 1600); };
  rec.onend = () => { if (!done && last.trim()) finish(); on = false; stopMeter(); mic(); if (want && !s.talking && s.started && !document.hidden) setTimeout(listen, Math.min(8000, 400 * 2 ** fails)); };
  rec.onerror = (e) => { diag.mic = e.error; showDiag(); if (/not-allowed|service/.test(e.error)) { want = false; $('txt').textContent = 'Mikrofona izin verilmedi. Ayarlardan Safari için mikrofonu ve dikteyi aç ya da aşağıya yaz.'; } else if (!/aborted|no-speech/.test(e.error)) fails = Math.min(5, fails + 1); };
}
function listen() { if (!rec || on || !want || s.talking || !s.started || document.hidden) return; session('auto'); try { rec.start(); on = true; meter(); } catch (e) { diag.mic = e.name; showDiag(); setTimeout(listen, 1500); } mic(); }
const mic = () => { $('mic').classList.toggle('on', on); $('mic').textContent = !s.started ? 'Başla' : s.talking ? 'Konuşuyorum' : on ? 'Dinliyorum' : !rec ? 'Mikrofon bu tarayıcıda yok' : want ? 'Konuşmak için dokun' : 'Mikrofon kapalı, aç'; };
$('mic').onclick = () => {
  if (!s.started) { s.started = true; beep(); startGps(); wake(); say('Merhaba! Nereye gidiyoruz?'); $('q').hidden = false; $('wave').hidden = false; mic(); return; }
  if (on) { want = false; rec.abort(); mic(); } else { want = true; fails = 0; synth?.cancel(); s.token++; s.talking = false; listen(); }
};
// Duyduğunu belli eden kısa ses.
function beep() { if (s.mute) return; try { ac ||= new AudioContext(); if (ac.state !== 'running') { ac.resume(); } const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.08, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.16); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.17); } catch {} }
/* ---------- ses dalgası ---------- */
// iPhone'da ses tanıma ile ayrı bir mikrofon ölçümü birbirini susturuyor. Orada dalga, tanınan konuşmaya göre hareket eder.
var energy = 0, level = 0, stream = null, an = null, buf = null, ac = null;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function meter() { if (IOS || stream || !navigator.mediaDevices) return; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); if (!on) return stopMeter(); ac ||= new AudioContext(); await ac.resume(); an = ac.createAnalyser(); an.fftSize = 512; buf = new Uint8Array(512); ac.createMediaStreamSource(stream).connect(an); } catch { stream = null; } }
function stopMeter() { stream?.getTracks().forEach((t) => t.stop()); stream = null; an = null; }
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function wave(t) {
  requestAnimationFrame(wave); const c = $('wave'); if (c.hidden) return;
  const d = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight; if (c.width !== Math.round(W * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
  let goal; if (an) { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m += (v - 128) ** 2; goal = Math.min(1, Math.sqrt(m / buf.length) / 22); } else goal = s.talking ? 0.55 : on ? energy : 0;
  energy *= 0.975; level += (goal - level) * 0.18;
  const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); const n = 41, w = W / n, tt = still ? 0 : t;
  g.fillStyle = s.talking ? '#ffc531' : on ? '#ff7a59' : '#6f9a9c';
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) / (n / 2), env = 1 - x * x, h = 4 + env * level * (H - 6) * (0.35 + 0.65 * Math.abs(Math.sin(tt / 170 + i * 0.7) * Math.cos(tt / 310 + i * 0.37))); g.beginPath(); g.roundRect(i * w + w * 0.22, (H - h) / 2, w * 0.56, h, w * 0.28); g.fill(); }
}
requestAnimationFrame(wave);
let lock = null; const wake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', () => { if (!document.hidden && s.started) { wake(); listen(); } });
let mouth = 0, blink = 0, face = ''; setInterval(() => { mouth = s.talking ? (mouth ? 0 : 8 + Math.random() * 14) : 0; const now = Date.now(); if (now > blink + 130) blink = now + 2200 + Math.random() * 3000; const b = !s.talking && now > blink, h = `${Math.round(mouth)}${b}`; if (h !== face) { face = h; $('face').innerHTML = faceSvg('kadin', mouth, b); } }, 120);

/* ---------- GPS ---------- */
let waiting = [];
function startGps() {
  if (!navigator.geolocation) return say('Bu tarayıcı konum vermiyor. Safari’de aç.');
  navigator.geolocation.watchPosition(fix, (e) => { diag.gps = ['', 'izin yok', 'bulunamadı', 'zaman aşımı'][e.code] || 'hata'; showDiag(); waiting.forEach((w) => w.no()); waiting = []; if (e.code === 1) say('Konum izni kapalı. Ayarlardan Safari için konuma izin ver, sonra sayfayı yenile.'); }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
}
const position = () => (s.here ? Promise.resolve(s.here) : new Promise((ok, no) => { waiting.push({ ok, no: () => no(new Error('gps')) }); setTimeout(() => no(new Error('gps')), 25000); }));
function fix({ coords: c, timestamp }) {
  diag.gps = `${Math.round(c.accuracy)} metre hassasiyet`; showDiag();
  if (c.accuracy > 2000) return;
  const prev = s.here; s.here = { lat: c.latitude, lon: c.longitude, t: timestamp, acc: c.accuracy }; waiting.forEach((w) => w.ok(s.here)); waiting = [];
  let v = c.speed; if (v == null && prev && timestamp > prev.t) v = Math.hypot((c.latitude - prev.lat) * 110570, (c.longitude - prev.lon) * 111320 * Math.cos(c.latitude * Math.PI / 180)) / ((timestamp - prev.t) / 1000);
  s.speed = Math.max(0, (v || 0) * 3.6); if (s.speed > 250) s.speed = 0;
  if (s.speed > 5) { if (s.last) s.driveMs += Math.min(10000, timestamp - s.last); s.idle = 0; s.last = timestamp; } else { s.idle ||= timestamp; s.last = 0; if (timestamp - s.idle > 900000) { s.driveMs = 0; s.said.delete('rest'); } if (timestamp - s.idle > 300000) s.sleepy = 0; }
  if (s.speed > 12) document.body.classList.add('moving'); else if (s.speed < 4) document.body.classList.remove('moving');
  if (map) { me.setLatLng([s.here.lat, s.here.lon]); if (follow && !$('map').hidden) map.panTo([s.here.lat, s.here.lon], { animate: true }); }
  if (!s.trip || c.accuracy > 150) return;
  const at = locate(s.trip, s.here.lat, s.here.lon, s.km);
  if (at.off > 0.12) { if (++s.off >= 4 && !s.routes && !s.busy && Date.now() - (s.reAt || 0) > 30000) { s.reAt = Date.now(); const u = s.used + s.km; route(s.trip.to, true).then(() => { s.used = u; }).catch(() => {}); } return hud(); }
  s.off = 0; s.km = at.km; hud();
  if (s.trip.km - s.km < 0.08) { say('Geldik. Geçmiş olsun.'); return stop(); }
  if (s.talking || s.routes) return;
  if (s.sleepy && s.speed > 5 && Date.now() - s.sleepy > 180000) { s.sleepy = Date.now(); return say(sleepyText(s.places, s.km)); }
  const text = alertFor({ places: s.places, steps: [], km: s.km, speed: s.speed, range: s.range == null ? null : s.range - s.used - s.km, driveMin: s.driveMs / 60000, said: s.said, hour: new Date().getHours() });
  if (text) say(text);
}

/* ---------- harita ---------- */
let map = null, me, line, marks, opts = null, flow = null, flowAt = 0, follow = true; const COLOR = { fuel: '#ffc531', coffee: '#1f7a55', rest: '#2f9297', radar: '#e8492f' };
function openMap() {
  if (!window.L) return false; $('map').hidden = false;
  if (!map) { map = L.map('map', { zoomControl: false, touchZoom: 'center', doubleClickZoom: 'center' }).setView([s.here.lat, s.here.lon], 15); map.attributionControl.setPosition('topright'); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map); me = L.circleMarker([s.here.lat, s.here.lon], { radius: 11, color: '#fff', weight: 4, fillColor: '#1668d6', fillOpacity: 1 }).addTo(map); marks = L.layerGroup().addTo(map); map.on('dragstart', () => { follow = false; $('back').hidden = false; }); }
  // Trafik renkleri: yeşil açık, kırmızı yoğun. Beş dakikada bir yenilenir.
  const k = store.get('yolai-tomtom'); if (k && (!flow || Date.now() - flowAt > 300000)) { flow?.remove(); flowAt = Date.now(); flow = L.tileLayer(`https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(k)}`, { maxZoom: 19, opacity: 0.75, attribution: '© TomTom' }).addTo(map); }
  map.invalidateSize(); return true;
}
function showMap() {
  if (!openMap()) return; opts?.remove(); opts = null; line?.remove(); line = L.polyline(s.trip.pts.map((p) => [p.lat, p.lon]), { color: '#e8492f', weight: 7 }).addTo(map); me.bringToFront(); pins();
}
/* Rota seçilince karakterli yol görünümü, istenirse harita. */
function view(v) {
  const ride = !!s.trip && !s.routes && v !== 'map'; document.body.classList.toggle('ride', ride); $('scene').hidden = !ride; $('map').hidden = ride || (!s.trip && !s.routes); $('mapB').textContent = ride ? 'Harita' : 'Yola dön'; $('back').hidden = true;
  if (!ride && s.trip && !s.routes && map) { map.invalidateSize(); follow = true; map.setView([s.here.lat, s.here.lon], map.getZoom()); }
}
mount($('scene'), () => (s.trip ? { t: Math.min(1, s.km / s.trip.km), speed: s.speed, zone: zoneOf(s.here, s.km, s.trip.km - s.km) } : { t: 0, speed: 0, zone: 'field' }));
$('mapB').onclick = (e) => { e.stopPropagation(); view(document.body.classList.contains('ride') ? 'map' : 'scene'); };
$('back').onclick = () => { follow = true; $('back').hidden = true; if (map && s.here) map.panTo([s.here.lat, s.here.lon]); };
const pins = () => { if (!map) return; marks.clearLayers(); s.places.forEach((p) => { const n = document.createElement('b'); n.textContent = p.name; L.circleMarker([p.lat, p.lon], { radius: 8, color: '#14282a', weight: 2, fillColor: COLOR[p.kind], fillOpacity: 1 }).bindPopup(n).addTo(marks); }); };
function hud() { const left = Math.max(0, s.trip.km - s.km), m = left / s.trip.km * s.trip.minutes; $('v').textContent = Math.round(s.speed); const nx = s.places.find((p) => p.kind !== 'radar' && p.km > s.km + 0.2); $('nV').textContent = nx ? (nx.km - s.km < 10 ? (nx.km - s.km).toFixed(1).replace('.', ',') : Math.round(nx.km - s.km)) : '–'; $('nT').textContent = nx ? `km, ${nx.name}` : 'mola'; $('l').textContent = left < 10 ? left.toFixed(1).replace('.', ',') : Math.round(left); $('e').textContent = new Date(Date.now() + m * 60000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }

/* ---------- rota ve yerler ---------- */
async function get(url, opt = {}, ms = 30000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url, { ...opt, signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
async function options(from, to) {
  const key = store.get('yolai-tomtom');
  if (key) try { const l = fromTomTom(await get(tomtomUrl(from, to, key))); if (l.length) return l; } catch (e) { diag.net = `TomTom ${e.message}`; showDiag(); if (/HTTP 40[13]/.test(e.message)) s.badKey = true; }
  return fromOsrm(await get(osrmUrl(from, to)));
}
async function route(to, again) {
  s.busy = true; const id = (s.rid = (s.rid || 0) + 1);
  try {
    const from = await position(), list = await options(from, to); if (id !== s.rid) return; if (!list.length) throw new Error('rota');
    if (again || list.length === 1) return activate(list[0], to, null, again);
    offerRoutes(list, to);
  } finally { if (id === s.rid) s.busy = false; }
}
function activate(r, to, text, again) {
  const id = (s.rid = (s.rid || 0) + 1); s.routes = null; clearTimeout(s.wait); picks(); s.used = s.trip?.to === to ? s.used + s.km : 0; s.trip = { ...r, to }; s.km = 0; s.off = 0; s.busy = false; s.checked = Date.now(); s.said = new Set([...s.said].filter((x) => x === 'rest' || x === 'range')); s.places = []; s.placesOk = false;
  document.body.classList.add('drive'); $('st').hidden = false; $('set').hidden = true; $('f').hidden = true; $('q').hidden = false; $('eT').textContent = r.live ? 'varış' : 'trafiksiz varış'; showMap(); hud(); follow = true; $('back').hidden = true; if (map) map.setView([s.here.lat, s.here.lon], 15); view('scene');
  if (!again) say(text || `${to.name} için rota hazır. ${spoken(r.km)}, ${r.live ? 'trafikle' : 'trafiksiz'} yaklaşık ${mins(r.minutes)}. Mola yerlerine bakıyorum.`);
  loadPlaces(id, !!text || again);
}
/* rota seçimi */
const jam = (r) => (!r.live ? '' : r.delay >= 2 ? `, ${mins(r.delay)} trafik` : ', trafik açık');
function offerRoutes(list, to, intro) {
  s.routes = { list, to, names: label(list), i: 0, keep: !!s.trip }; view('map'); document.body.classList.add('drive'); $('set').hidden = true; $('f').hidden = true; $('q').hidden = true; picks(); preview();
  const N = ['Birinci', 'İkinci', 'Üçüncü'], tail = list[0].live ? '' : ' Bunlar trafiksiz süreler.';
  say(`${intro || `${N.length >= list.length ? ['', '', 'İki', 'Üç'][list.length] : list.length} rota var.`} ${list.map((r, i) => `${N[i]}, ${s.routes.names[i]} üzerinden ${mins(r.minutes)}${jam(r)}.`).join(' ')}${tail} Hangisi?`);
  // Araç hareket halindeyken cevap gelmezse ekrana bakmak gerekmesin.
  clearTimeout(s.wait); s.wait = setTimeout(function again() { if (!s.routes) return; if (s.speed < 10) { s.wait = setTimeout(again, 15000); return; } if (s.routes.keep) { cancelRoutes(); say('Aynı rotadan devam ediyoruz.'); } else activate(s.routes.list[0], s.routes.to, 'Cevap gelmedi, en hızlı rotayla başlıyorum.'); }, 40000);
}
function cancelRoutes() { clearTimeout(s.wait); s.routes = null; picks(); opts?.remove(); opts = null; if (s.trip) { $('q').hidden = false; follow = true; showMap(); map?.setView([s.here.lat, s.here.lon], 15); view('scene'); } else stop(); }
function preview() {
  if (!openMap()) return; line?.remove(); opts?.remove(); opts = L.layerGroup().addTo(map); follow = false; const all = [];
  s.routes.list.map((r, i) => [r, i]).sort((a, b) => (a[1] === s.routes.i) - (b[1] === s.routes.i)).forEach(([r, i]) => { const p = r.pts.map((x) => [x.lat, x.lon]), on = i === s.routes.i; all.push(...p); L.polyline(p, { color: '#fff', weight: on ? 12 : 9 }).addTo(opts); L.polyline(p, { color: on ? '#e8492f' : '#5f7f86', weight: on ? 8 : 6 }).on('click', () => { s.routes.i = i; picks(); preview(); }).addTo(opts); });
  map.fitBounds(all, { paddingTopLeft: [24, 130], paddingBottomRight: [24, Math.min(innerHeight * 0.6, document.querySelector('.panel').offsetHeight + 20)] });
}
/* yolda trafik denetimi: 5 dakikada bir */
async function watchTraffic() {
  if (s.trip && !$('map').hidden && !document.hidden) openMap();
  if (!s.trip?.live || s.busy || s.routes || s.ask || s.speed < 5 || s.trip.km - s.km < 5 || Date.now() - s.checked < 300000) return; s.checked = Date.now(); const id = s.rid, to = s.trip.to;
  try {
    const list = await options(s.here, to); if (id !== s.rid || !s.trip || s.routes || !list[0]?.live) return;
    const cur = list.find((r) => same(s.trip, r, s.km)); if (!cur) return;
    s.trip.minutes = cur.minutes * s.trip.km / (s.trip.km - s.km); s.trip.delay = cur.delay; hud(); const best = list[0], gain = cur.minutes - best.minutes;
    if (best !== cur && gain >= 5) offerRoutes([best, cur], to, `Önümüzde trafik var, ${mins(gain)} kazandıran bir yol buldum.`);
  } catch {}
}
setInterval(watchTraffic, 30000);
async function loadPlaces(id, quiet) {
  const end = work('Yol üstündeki yerler aranıyor');
  const trip = s.trip, ln = thin(trip).map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(','), a = (r) => `(around:${r},${ln})`;
  const q = `[out:json][timeout:40];(nwr[amenity=fuel]${a(600)};nwr[amenity=cafe][brand=Starbucks]${a(600)};nwr[highway~"^(services|rest_area)$"]${a(600)};node[highway=speed_camera]${a(200)};);out center tags;`;
  try {
    const j = await get('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) }, 60000);
    if (id !== s.rid || !s.trip) return; s.places = onRoute(trip, j.elements || []); s.placesOk = true; pins(); hud();
    if (!quiet) { const f = nextOf(s.places, 'fuel', s.km), c = nextOf(s.places, 'coffee', s.km); say(`${f ? `İlk benzinlik ${spoken(f.km - s.km)} ileride.` : 'Yolunun üstünde kayıtlı benzinlik bulamadım.'} ${c ? `Starbucks ${spoken(c.km - s.km)} ileride.` : 'Yolunun üstünde Starbucks yok.'}`); }
  } catch { if (id === s.rid && s.trip) { if (!quiet) say('Mola yerlerini alamadım, birazdan yeniden deneyeceğim.'); setTimeout(() => id === s.rid && s.trip && loadPlaces(id, true), 60000); } } finally { end(); }
}
const mins = (m) => { m = Math.max(1, Math.round(m)); return m < 60 ? `${m} dakika` : `${Math.floor(m / 60)} saat${m % 60 ? ` ${m % 60} dakika` : ''}`; };
// İşin sürdüğünü ekranda gösterir. Her iş kendi yazısını kapatır.
let job = 0; const work = (text) => { const id = ++job; $('workT').textContent = text; $('work').hidden = false; return () => { if (id === job) $('work').hidden = true; }; };
const cap = (x) => x[0].toLocaleUpperCase('tr') + x.slice(1);
async function find(words, from) {
  let all = [];
  for (const w of words.slice(0, 3)) {
    try { const r = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&countrycodes=tr&accept-language=tr&viewbox=${from.lon - 1},${from.lat + 1},${from.lon + 1},${from.lat - 1}&q=${encodeURIComponent(w)}`); all.push(...r.map(fromNominatim)); } catch (e) { diag.net = e.message; showDiag(); }
    if (rank(all, words, from)[0]?.exact) break;
  }
  if (!rank(all, words, from)[0]?.exact) try { const r = await get(`https://photon.komoot.io/api/?limit=6&lat=${from.lat}&lon=${from.lon}&q=${encodeURIComponent(words[0])}`); all.push(...(r.features || []).map(fromPhoton)); } catch (e) { if (!all.length) throw e; }
  return rank(all, words, from);
}
async function go(words) {
  if (s.routes) cancelRoutes(); s.ask = null; picks(); const end = work(`${cap(words[0])} aranıyor`); say(`Tamam, ${cap(words[0])} için bakıyorum.`);
  try {
    let from; try { from = await position(); } catch { return say('Konumunu alamadım. Konum iznini kontrol et ve pencereye yakın yeniden dene.'); }
    const list = await find(words, from);
    if (!list.length) return say(`${cap(words[0])} adında bir yer bulamadım. İlçesi ve iliyle birlikte söyler misin?`);
    s.ask = { list, i: 0 }; picks(); offer();
  } catch (e) { diag.net = e.message; showDiag(); say('Adres servisine ulaşamadım. İnternetini kontrol edip yeniden söyle.'); } finally { end(); }
}
const offer = () => { const p = s.ask.list[s.ask.i]; say(`${title(p)}. Kuş uçuşu ${spoken(p.km)}. Doğru mu?`); };
function picks() { const a = s.ask, q = s.routes; $('pick').hidden = !a && !q; $('pick').textContent = '';
  if (q) { q.list.forEach((r, i) => { const b = document.createElement('button'), m = document.createElement('small'); b.textContent = `${mins(r.minutes)} · ${q.names[i]}`; m.textContent = `${Math.round(r.km)} km${r.live ? (r.delay >= 2 ? ` · ${mins(r.delay)} trafik` : ' · trafik açık') : ' · trafiksiz süre'}`; b.append(m); b.className = i === q.i ? 'sel' : ''; b.onclick = () => { if (s.routes.i === i) activate(r, q.to); else { s.routes.i = i; picks(); preview(); } }; $('pick').append(b); }); const g = document.createElement('button'); g.textContent = 'Seçili rotayla başla'; g.className = 'go'; g.style.textAlign = 'center'; g.onclick = () => activate(q.list[q.i], q.to); $('pick').append(g); return; }
  if (!a) return; a.list.forEach((p, i) => { const b = document.createElement('button'), m = document.createElement('small'); b.textContent = p.name; m.textContent = `${p.area.join(', ')} · ${Math.round(p.km)} km`; b.append(m); b.className = i === a.i ? 'sel' : ''; b.onclick = () => accept(i); $('pick').append(b); }); }
async function accept(i) { const p = s.ask.list[i]; s.ask = null; picks(); await start({ lat: p.lat, lon: p.lon, name: p.name }); }
async function start(to) { const end = work('Rota çiziliyor'); say(`Tamam, ${to.name} için rotayı çiziyorum.`); try { s.said = new Set(); await route(to); } catch (e) { diag.net = e.message; showDiag(); say('Rotaya ulaşamadım. İnternetini kontrol edip yeniden söyle.'); } finally { end(); } }
function stop() { clearTimeout(s.wait); s.routes = null; opts?.remove(); opts = null; s.ask = null; picks(); s.rid = (s.rid || 0) + 1; s.busy = false; s.trip = null; s.places = []; document.body.classList.remove('drive', 'ride'); $('scene').hidden = true; $('st').hidden = true; $('map').hidden = true; $('back').hidden = true; follow = true; $('set').hidden = false; $('f').hidden = false; }

/* ---------- kayıtlı yerler: yalnızca bu telefonda durur ---------- */
const spots = () => { try { return JSON.parse(store.get('yolai-yerler') || '{}'); } catch { return {}; } };
const homeUI = () => { const e = spots().ev; $('homeT').textContent = e ? 'Evin kayıtlı. “Eve gidelim” diyebilirsin.' : 'Evin henüz kayıtlı değil.'; $('homeX').hidden = !e; $('homeB').textContent = e ? 'Evi buraya taşı' : 'Burayı ev olarak kaydet'; };
async function saveSpot(k) {
  const done = work('Konum kaydediliyor'); say(`Tamam, burayı ${k === 'ev' ? 'evin' : 'iş yerin'} olarak kaydediyorum.`);
  const best = s.here?.acc <= 25 && Date.now() - s.here.t < 20000 ? s.here : await new Promise((ok) => { let b = null, id; const end = () => { navigator.geolocation.clearWatch(id); clearTimeout(t); ok(b); }, t = setTimeout(end, 12000); id = navigator.geolocation.watchPosition(({ coords: c }) => { if (!b || c.accuracy < b.acc) b = { lat: c.latitude, lon: c.longitude, acc: c.accuracy }; if (c.accuracy <= 25) end(); }, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }); });
  done(); if (!best) return say('Konumunu alamadım. Konum iznini kontrol edip yeniden dene.');
  if (best.acc > 200) return say(`Konumun şu an çok belirsiz, ${Math.round(best.acc)} metre. Pencereye yaklaşıp yeniden dene.`);
  const o = spots(); o[k] = { lat: best.lat, lon: best.lon }; store.set('yolai-yerler', JSON.stringify(o)); homeUI();
  say(spots()[k] ? `${k === 'ev' ? 'Evini' : 'İş yerini'} kaydettim. Artık “${k === 'ev' ? 'eve' : 'işe'} gidelim” demen yeterli.` : 'Kaydedemedim. Safari’de gizli sekme açıksa normal sekmede dene.');
}
$('homeB').onclick = () => { if (!s.started) $('mic').click(); saveSpot('ev'); }; $('homeX').onclick = () => { const o = spots(); delete o.ev; store.set('yolai-yerler', JSON.stringify(o)); homeUI(); };
homeUI(); showDiag();

/* ---------- komutlar ve sohbet ---------- */
const WHAT = { fuel: 'benzinlik', coffee: 'Starbucks', rest: 'dinlenme tesisi', radar: 'sabit hız kamerası' };
async function handle(t) {
  if (!t) return; beep(); $('heard').textContent = `Duydum: ${t}`; let c = parse(t);
  if (s.ask) {
    if (isYes(t)) return accept(s.ask.i);
    if (isNo(t)) { if (++s.ask.i < s.ask.list.length) { picks(); return offer(); } s.ask = null; picks(); return say('Başka sonuç yok. İlçesi ve iliyle birlikte yeniden söyler misin?'); }
  }
  if (s.routes) {
    const q = s.routes, i = choose(t, q.list, q.names); if (i >= 0) return activate(q.list[i], q.to);
    if (isYes(t)) return activate(q.list[q.i], q.to); if (isNo(t) || c.type === 'stop') { const k = q.keep; cancelRoutes(); return say(k ? 'Tamam, aynı rotadan devam.' : 'Tamam, vazgeçtim. Nereye gidelim?'); }
    if (c.type === 'chat') return say('Anlayamadım. Birinci, ikinci ya da en hızlı diyebilirsin.');
  }
  // Rota yokken yalnızca yer adı söylenirse onu hedef say.
  if (c.type === 'chat' && (!s.trip || s.ask) && t.split(/\s+/).length <= 6 && !/\?|merhaba|selam|nasıl|kimsin|ne |sohbet|teşekkür/i.test(t)) { const v = variants(t); c = { type: 'go', place: v[0], alts: [...new Set([v[v.length - 1], ...v])] }; }
  if (c.type === 'save') return saveSpot(c.spot);
  if (c.type === 'go' && /^(ev|evim|iş|iş yeri|iş yerim|ofis)$/.test(c.place)) {
    const k = /^ev/.test(c.place) ? 'ev' : 'iş', p = spots()[k]; if (!p) return say(k === 'ev' ? 'Evini henüz bilmiyorum. Evdeyken “burası evim, kaydet” de.' : 'İş yerini henüz bilmiyorum. Oradayken “burası iş yerim, kaydet” de.');
    s.ask = null; picks(); return start({ ...p, name: k === 'ev' ? 'Ev' : 'İş' });
  }
  if (c.type === 'go') return go(c.alts || [c.place]);
  if (c.type === 'sleep') { s.sleepy = Date.now(); return say(sleepyText(s.places, s.km)); }
  if (c.type === 'sos') return say('Güvenli bir yerde dur ve hemen 112’yi ara.');
  if (c.type === 'speed') return say(`Hızın saatte ${Math.round(s.speed)} kilometre.`);
  if (c.type === 'range') { s.range = c.km + s.used + s.km; s.said.delete('range'); return say(`Tamam, menzilin ${c.km} kilometre. Azalınca haber veririm.`); }
  if (c.type === 'view') { if (!s.trip) return say('Önce nereye gideceğimizi söyle.'); view(c.map ? 'map' : 'scene'); return say(c.map ? 'Harita açık.' : 'Yola döndük.'); }
  if (c.type === 'voice') return say('Ben yol tarifi vermiyorum, yol arkadaşınım. Tarif için haritanı kullan.');
  if (c.type === 'stop') { stop(); return say('Yolculuğu bitirdim. Yeni bir yer söylersen yeniden başlarız.'); }
  if (c.type === 'chat') return chat(t);
  if (!s.trip) return say('Önce nereye gideceğimizi söyle.');
  if (c.type === 'traffic' && !s.trip.live && store.get('yolai-tomtom')) return say('Bu rotada trafik bilgisi alamadım. “Başka rota” dersen yeniden bakarım.');
  if (c.type === 'traffic') return say(!s.trip.live ? 'Canlı trafik için ayarlardan TomTom anahtarı eklemen gerekiyor.' : s.trip.delay >= 2 ? `Rotanda yaklaşık ${mins(s.trip.delay)} trafik gecikmesi var.` : 'Rotanda belirgin bir trafik görünmüyor.');
  if (c.type === 'alts') { const end = work('Rotalar aranıyor'); say('Tamam, başka yollara bakıyorum.'); try { const list = await options(await position(), s.trip.to); if (!s.trip) return; return list.length > 1 ? offerRoutes(list, s.trip.to) : say('Şu an başka uygun rota yok.'); } catch { return say('Rotalara ulaşamadım, birazdan yeniden dene.'); } finally { end(); } }
  if (c.type === 'left') return say(`${s.trip.to.name} için ${spoken(s.trip.km - s.km)} kaldı. ${s.trip.live ? 'Trafikle' : 'Trafiksiz'} yaklaşık ${mins((s.trip.km - s.km) / s.trip.km * s.trip.minutes)}.`);
  if (c.type === 'next') { if (!s.placesOk) return say('Mola yerleri henüz gelmedi, biraz sonra yeniden sor.'); const n = c.kind === 'rest' ? nextStop(s.places, s.km) : nextOf(s.places, c.kind, s.km); return say(n ? `Yolunun üstündeki ilk ${WHAT[c.kind]} ${spoken(n.km - s.km)} ileride${c.kind === 'radar' ? '' : `, ${n.name}`}.` : `Önünde, yolunun üstünde kayıtlı ${WHAT[c.kind]} göremiyorum.`); }
}
const chat = (t) => say(/sohbet|konuşalım|dertleş|canım sıkıl/i.test(t) ? 'Sohbet için Claude düğmesine dokun. Araç dururken yap, yol bilgisini ben aktarırım.' : `Şunu duydum: ${t}. Ben rota, trafik, benzinlik, kahve, mola ve kalan yolu cevaplıyorum. Sohbet için Claude düğmesi var.`);

/* ---------- Claude ile birlikte ---------- */
// Sohbeti Claude'un sesli görüşmesi yapar. Yol bilgisi panoya kopyalanır, YolAI susar ve mikrofonu bırakır.
function brief() {
  const clock = (km) => new Date(Date.now() + km / s.trip.km * s.trip.minutes * 60000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const head = 'Uzun yolda bana yol arkadaşı ol. Sesli konuşacağız: kısa ve sıcak konuş, arada kendin konu aç, ekrana bakmamı isteme. Uykum gelirse beni ilk güvenli tesiste durmaya yönlendir.';
  if (!s.trip) return head;
  const next = s.places.filter((p) => p.km > s.km && p.kind !== 'radar').slice(0, 10).map((p) => `- ${WHAT[p.kind]}: ${p.name}, ${spoken(p.km - s.km)} ileride, yaklaşık ${clock(p.km - s.km)}`);
  const cams = s.places.filter((p) => p.km > s.km && p.kind === 'radar').slice(0, 10).map((p) => spoken(p.km - s.km));
  return [head, '', `Saat ${clock(0)}. ${s.trip.to.name} yolundayım, ${spoken(s.trip.km - s.km)} kaldı, tahmini varış ${clock(s.trip.km - s.km)}${s.trip.live ? ` (trafik gecikmesi ${Math.round(s.trip.delay)} dakika)` : ' (trafiksiz)'}.`, next.length ? `Yolumun üstünde ve benim yönümde olan yerler:\n${next.join('\n')}` : 'Yolumun üstünde kayıtlı mola yeri bulunamadı.', cams.length ? `Kayıtlı sabit hız kameraları: ${cams.join(', ')} sonra.` : '', 'Mesafeler şu ana göre. Canlı konumumu göremiyorsun, geçen süreye göre tahmin et ve emin değilsen bana sor. Listede olmayan yer uydurma.'].filter(Boolean).join('\n');
}
function quiet(on) { s.mute = on; want = !on; if (on) { try { rec?.abort(); } catch {} synth?.cancel(); s.token++; s.talking = false; session('ambient'); } else { fails = 0; listen(); } $('cl').hidden = !on; $('mic').hidden = on; $('wave').hidden = on || !s.started; mic(); }
$('clB').onclick = async () => {
  const text = brief(); quiet(true); $('clT').value = text; let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch {}
  $('clM').textContent = ok ? 'Yol bilgisi kopyalandı. Claude’u aç, yeni sohbete yapıştırıp gönder, sonra sesli görüşmeyi başlat.' : 'Aşağıdaki yazıyı kopyala, Claude’da yeni sohbete yapıştır, sonra sesli görüşmeyi başlat.'; $('clT').hidden = ok; $('txt').textContent = 'Claude konuşurken ben susuyorum. Uyarılarım burada yazı olarak görünür.';
};
$('clX').onclick = () => { quiet(false); say('Yeniden buradayım.'); };
$('q').onclick = (e) => { const q = e.target.dataset.q; if (q) handle(q); };
$('f').onsubmit = (e) => { e.preventDefault(); const t = $('d').value.trim(); if (!t) return; $('d').value = ''; $('d').blur(); if (!s.started) { s.started = true; startGps(); wake(); $('q').hidden = false; $('wave').hidden = false; mic(); } handle(t); };
const trUI = () => { const k = !!store.get('yolai-tomtom'); $('tr').hidden = k; $('trX').hidden = !k; $('trT').textContent = k ? 'Canlı trafik açık.' : 'Canlı trafik kapalı.'; };
$('trB').onclick = async () => {
  const k = $('tkey').value.trim(); if (k.length < 16) { $('trM').textContent = 'Anahtar eksik görünüyor, tamamını kopyalayıp yapıştır.'; return; }
  $('trB').disabled = true; $('trM').textContent = 'Deniyorum…';
  try { const l = fromTomTom(await get(tomtomUrl({ lat: 40.9908, lon: 29.0238 }, { lat: 41.0422, lon: 29.0083 }, k))); if (!l.length) throw new Error('boş'); store.set('yolai-tomtom', k); if (store.get('yolai-tomtom') !== k) throw new Error('kayıt'); $('tkey').value = ''; trUI(); s.started ? say('Canlı trafik açıldı.') : note('Canlı trafik açıldı. Başla’ya basıp nereye gideceğimizi söyle.'); }
  catch (e) { diag.net = `TomTom ${e.message}`; showDiag(); $('trM').textContent = /40[13]/.test(e.message) ? 'TomTom bu anahtarı kabul etmedi. Yeni açtıysan birkaç dakika sonra yeniden dene.' : e.message === 'kayıt' ? 'Telefona kaydedemedim. Safari’de gizli sekme açıksa normal sekmede dene.' : 'TomTom’a ulaşamadım. İnternetini kontrol edip yeniden dene.'; } finally { $('trB').disabled = false; }
};
$('trX').onclick = () => { store.set('yolai-tomtom', ''); trUI(); }; trUI();
