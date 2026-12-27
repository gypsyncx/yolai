import { alertFor, buildRoute, locate, nextOf, nextStop, onRoute, sleepyText, spoken, stepsOf, thin } from './route.js';
import { faceSvg } from './drawing.js';
import { parse } from './intent.js';
const $ = (i) => document.getElementById(i), store = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const s = { here: null, trip: null, places: [], placesOk: false, km: 0, speed: 0, said: new Set(), off: 0, used: 0, range: null, driveMs: 0, last: 0, idle: 0, sleepy: 0, talking: false, awaiting: true, started: false, log: [], token: 0 };

/* ---------- ses ---------- */
let voice = null; const synth = window.speechSynthesis;
const pickVoice = () => { const a = (synth?.getVoices() || []).filter((v) => /^tr/i.test(v.lang) && !/cem/i.test(v.name)); voice = a.find((v) => /yelda/i.test(v.name)) || a[0] || null; };
if (synth) { pickVoice(); synth.onvoiceschanged = pickVoice; }
function say(text) {
  $('txt').textContent = text; if (!synth || !s.started) return;
  try { rec?.abort(); } catch {}
  synth.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'tr-TR'; if (voice) u.voice = voice;
  s.talking = true; const id = ++s.token; let guard;
  const end = () => { if (id !== s.token) return; clearTimeout(guard); s.talking = false; listen(); };
  guard = setTimeout(end, 4000 + text.length * 110); u.onend = end; u.onerror = end; synth.speak(u);
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null, on = false, want = true, fails = 0;
if (SR) {
  rec = new SR(); rec.lang = 'tr-TR'; rec.interimResults = true;
  rec.onresult = (e) => { const r = e.results[e.results.length - 1], t = r[0].transcript; $('heard').textContent = t; if (r.isFinal) { fails = 0; handle(t.trim()); } };
  rec.onend = () => { on = false; mic(); if (want && !s.talking && s.started && !document.hidden) setTimeout(listen, Math.min(8000, 400 * 2 ** fails)); };
  rec.onerror = (e) => { if (/not-allowed|service/.test(e.error)) { want = false; $('txt').textContent = 'Mikrofona izin verilmedi. Ayarlardan Safari için mikrofonu ve dikteyi aç ya da aşağıya yaz.'; } else if (!/aborted|no-speech/.test(e.error)) fails = Math.min(5, fails + 1); };
}
function listen() { if (!rec || on || !want || s.talking || !s.started || document.hidden) return; try { rec.start(); on = true; } catch {} mic(); }
const mic = () => { $('mic').classList.toggle('on', on); $('mic').textContent = !s.started ? 'Başla' : on ? 'Dinliyorum' : !rec ? 'Mikrofon bu tarayıcıda yok' : want ? 'Konuşmak için dokun' : 'Mikrofon kapalı, aç'; };
$('mic').onclick = () => {
  if (!s.started) { s.started = true; startGps(); wake(); say('Merhaba! Nereye gidiyoruz?'); $('q').hidden = false; mic(); return; }
  if (on) { want = false; rec.abort(); mic(); } else { want = true; fails = 0; synth?.cancel(); s.token++; s.talking = false; listen(); }
};
let lock = null; const wake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', () => { if (!document.hidden && s.started) { wake(); listen(); } });
let mouth = 0, blink = 0, face = ''; setInterval(() => { mouth = s.talking ? (mouth ? 0 : 8 + Math.random() * 14) : 0; const now = Date.now(); if (now > blink + 130) blink = now + 2200 + Math.random() * 3000; const b = !s.talking && now > blink, h = `${Math.round(mouth)}${b}`; if (h !== face) { face = h; $('face').innerHTML = faceSvg('kadin', mouth, b); } }, 120);

/* ---------- GPS ---------- */
let waiting = [];
function startGps() {
  if (!navigator.geolocation) return say('Bu tarayıcı konum vermiyor. Safari’de aç.');
  navigator.geolocation.watchPosition(fix, (e) => { waiting.forEach((w) => w.no()); waiting = []; if (e.code === 1) say('Konum izni kapalı. Ayarlardan Safari için konuma izin ver, sonra sayfayı yenile.'); }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
}
const position = () => (s.here ? Promise.resolve(s.here) : new Promise((ok, no) => { waiting.push({ ok, no: () => no(new Error('gps')) }); setTimeout(() => no(new Error('gps')), 25000); }));
function fix({ coords: c, timestamp }) {
  if (c.accuracy > 150) return;
  const prev = s.here; s.here = { lat: c.latitude, lon: c.longitude, t: timestamp }; waiting.forEach((w) => w.ok(s.here)); waiting = [];
  let v = c.speed; if (v == null && prev && timestamp > prev.t) v = Math.hypot((c.latitude - prev.lat) * 110570, (c.longitude - prev.lon) * 111320 * Math.cos(c.latitude * Math.PI / 180)) / ((timestamp - prev.t) / 1000);
  s.speed = Math.max(0, (v || 0) * 3.6); if (s.speed > 250) s.speed = 0;
  if (s.speed > 5) { if (s.last) s.driveMs += Math.min(10000, timestamp - s.last); s.idle = 0; s.last = timestamp; } else { s.idle ||= timestamp; s.last = 0; if (timestamp - s.idle > 900000) { s.driveMs = 0; s.said.delete('rest'); } if (timestamp - s.idle > 300000) s.sleepy = 0; }
  if (map) { me.setLatLng([s.here.lat, s.here.lon]); if (follow) map.setView([s.here.lat, s.here.lon], s.speed > 80 ? 13 : 15, { animate: true }); }
  if (!s.trip) return;
  const at = locate(s.trip, s.here.lat, s.here.lon, s.km);
  if (at.off > 0.12) { if (++s.off >= 4 && !s.busy && Date.now() - (s.reAt || 0) > 30000) { s.reAt = Date.now(); const u = s.used + s.km; route(s.trip.to, true).then(() => { s.used = u; }).catch(() => {}); } return hud(); }
  s.off = 0; s.km = at.km; hud();
  if (s.trip.km - s.km < 0.08) { say('Geldik. Geçmiş olsun.'); return stop(); }
  if (s.talking) return;
  if (s.sleepy && s.speed > 5 && Date.now() - s.sleepy > 180000) { s.sleepy = Date.now(); return say(sleepyText(s.places, s.km)); }
  const text = alertFor({ places: s.places, steps: s.trip.steps, km: s.km, speed: s.speed, range: s.range == null ? null : s.range - s.used - s.km, driveMin: s.driveMs / 60000, said: s.said, hour: new Date().getHours() });
  if (text) say(text);
}

/* ---------- harita ---------- */
let map = null, me, line, marks, follow = true; const COLOR = { fuel: '#ffc531', coffee: '#1f7a55', rest: '#2f9297', radar: '#e8492f' };
function showMap() {
  if (!window.L) return; $('map').hidden = false;
  if (!map) { map = L.map('map', { zoomControl: false }).setView([s.here.lat, s.here.lon], 14); map.attributionControl.setPosition('topright'); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map); me = L.circleMarker([s.here.lat, s.here.lon], { radius: 11, color: '#fff', weight: 4, fillColor: '#1668d6', fillOpacity: 1 }).addTo(map); marks = L.layerGroup().addTo(map); let t; map.on('dragstart', () => { follow = false; clearTimeout(t); t = setTimeout(() => { follow = true; }, 15000); }); }
  map.invalidateSize(); line?.remove(); line = L.polyline(s.trip.pts.map((p) => [p.lat, p.lon]), { color: '#e8492f', weight: 7 }).addTo(map); me.bringToFront(); pins();
}
const pins = () => { if (!map) return; marks.clearLayers(); s.places.forEach((p) => { const n = document.createElement('b'); n.textContent = p.name; L.circleMarker([p.lat, p.lon], { radius: 8, color: '#14282a', weight: 2, fillColor: COLOR[p.kind], fillOpacity: 1 }).bindPopup(n).addTo(marks); }); };
function hud() { const left = Math.max(0, s.trip.km - s.km), m = left / s.trip.km * s.trip.minutes; $('v').textContent = Math.round(s.speed); $('l').textContent = left < 10 ? left.toFixed(1).replace('.', ',') : Math.round(left); $('e').textContent = new Date(Date.now() + m * 60000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }

/* ---------- rota ve yerler ---------- */
async function get(url, opt = {}, ms = 30000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url, { ...opt, signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
async function route(to, again) {
  s.busy = true; const id = (s.rid = (s.rid || 0) + 1);
  try {
    const from = await position(), j = await get(`https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson&steps=true`);
    if (id !== s.rid) return; if (!j.routes?.length) throw new Error('rota');
    const r = j.routes[0], b = buildRoute(r.geometry.coordinates); s.trip = { ...b, minutes: r.duration / 60, steps: stepsOf(b, r.legs), to }; s.km = 0; s.off = 0; s.used = 0; s.said = new Set([...s.said].filter((x) => x === 'rest' || x === 'range')); s.places = []; s.placesOk = false;
    document.body.classList.add('drive'); $('st').hidden = false; $('set').hidden = true; $('f').hidden = true; showMap(); hud();
    say(again ? 'Yoldan ayrıldık, yeni rota çizdim.' : `${to.name} için rota hazır. ${spoken(b.km)}, trafiksiz yaklaşık ${mins(r.duration / 60)}. Mola yerlerine bakıyorum.`);
    loadPlaces(id, again);
  } finally { if (id === s.rid) s.busy = false; }
}
async function loadPlaces(id, quiet) {
  const trip = s.trip, ln = thin(trip).map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(','), a = (r) => `(around:${r},${ln})`;
  const q = `[out:json][timeout:40];(nwr[amenity=fuel]${a(600)};nwr[amenity=cafe][brand=Starbucks]${a(600)};nwr[highway~"^(services|rest_area)$"]${a(600)};node[highway=speed_camera]${a(200)};);out center tags;`;
  try {
    const j = await get('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) }, 60000);
    if (id !== s.rid || !s.trip) return; s.places = onRoute(trip, j.elements || []); s.placesOk = true; pins();
    if (!quiet) { const f = nextOf(s.places, 'fuel', s.km), c = nextOf(s.places, 'coffee', s.km); say(`${f ? `İlk benzinlik ${spoken(f.km - s.km)} ileride.` : 'Yolunun üstünde kayıtlı benzinlik bulamadım.'} ${c ? `Starbucks ${spoken(c.km - s.km)} ileride.` : 'Yolunun üstünde Starbucks yok.'}`); }
  } catch { if (id === s.rid && s.trip) { say('Mola yerlerini alamadım, birazdan yeniden deneyeceğim.'); setTimeout(() => id === s.rid && s.trip && loadPlaces(id, true), 60000); } }
}
const mins = (m) => { m = Math.max(1, Math.round(m)); return m < 60 ? `${m} dakika` : `${Math.floor(m / 60)} saat${m % 60 ? ` ${m % 60} dakika` : ''}`; };
async function go(place) {
  say(`${place[0].toLocaleUpperCase('tr') + place.slice(1)} için bakıyorum.`);
  let from; try { from = await position(); } catch { return say('Konumunu alamadım. Konum iznini kontrol et ve açık alanda yeniden dene.'); }
  try {
    const r = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=tr&accept-language=tr&viewbox=${from.lon - 2},${from.lat + 2},${from.lon + 2},${from.lat - 2}&q=${encodeURIComponent(place)}`);
    if (!r.length) return say(`${place} adında bir yer bulamadım. İl ya da ilçesiyle birlikte söyler misin?`);
    const w = r[0].display_name.split(',').map((x) => x.trim()); s.said = new Set(); await route({ lat: +r[0].lat, lon: +r[0].lon, name: r[0].name || w[0] }); s.used = 0;
  } catch { say('Rotaya ulaşamadım. İnternetini kontrol edip yeniden söyle.'); }
}
function stop() { s.rid = (s.rid || 0) + 1; s.busy = false; s.trip = null; s.places = []; document.body.classList.remove('drive'); $('st').hidden = true; $('map').hidden = true; $('set').hidden = false; $('f').hidden = false; }

/* ---------- komutlar ve sohbet ---------- */
const WHAT = { fuel: 'benzinlik', coffee: 'Starbucks', rest: 'dinlenme tesisi', radar: 'sabit hız kamerası' };
async function handle(t) {
  if (!t) return; $('heard').textContent = t; let c = parse(t);
  // İlk soruya yalnızca yer adıyla cevap verilirse onu hedef say.
  if (c.type === 'chat' && !s.trip && t.split(/\s+/).length <= 4 && !/\?|merhaba|selam|nasıl|kimsin|ne |sohbet/i.test(t)) c = { type: 'go', place: t.replace(/['’]?(y|n)?[ae]$/i, (m) => (/['’]/.test(m) ? '' : m)) };
  if (c.type === 'go' && /^(ev|iş|ofis)$/.test(c.place)) return say('Orasının adresini bilmiyorum. Semtini ya da ilçesini söyler misin?');
  if (c.type === 'go') return go(c.place);
  if (c.type === 'sleep') { s.sleepy = Date.now(); return say(sleepyText(s.places, s.km)); }
  if (c.type === 'sos') return say('Güvenli bir yerde dur ve hemen 112’yi ara.');
  if (c.type === 'speed') return say(`Hızın saatte ${Math.round(s.speed)} kilometre.`);
  if (c.type === 'range') { s.range = c.km + s.used + s.km; s.said.delete('range'); return say(`Tamam, menzilin ${c.km} kilometre. Azalınca haber veririm.`); }
  if (c.type === 'stop') { stop(); return say('Yolculuğu bitirdim. Yeni bir yer söylersen yeniden başlarız.'); }
  if (c.type !== 'chat' && !s.trip) return say('Önce nereye gideceğimizi söyle.');
  if (c.type === 'left') return say(`${s.trip.to.name} için ${spoken(s.trip.km - s.km)} kaldı. Trafiksiz yaklaşık ${mins((s.trip.km - s.km) / s.trip.km * s.trip.minutes)}.`);
  if (c.type === 'next') { if (!s.placesOk) return say('Mola yerleri henüz gelmedi, biraz sonra yeniden sor.'); const n = c.kind === 'rest' ? nextStop(s.places, s.km) : nextOf(s.places, c.kind, s.km); return say(n ? `Yolunun üstündeki ilk ${WHAT[c.kind]} ${spoken(n.km - s.km)} ileride${c.kind === 'radar' ? '' : `, ${n.name}`}.` : `Önünde, yolunun üstünde kayıtlı ${WHAT[c.kind]} göremiyorum.`); }
  chat(t);
}
async function chat(t) {
  const key = store.get('yolai-key'); if (!key) return say('Serbest sohbet için ayarlardan Claude anahtarı eklemen gerekiyor. Rota, benzinlik, kahve, mola ve kalan yolu anahtarsız da sorabilirsin.');
  s.log.push({ role: 'user', content: t }); s.log = s.log.slice(-12); while (s.log[0].role !== 'user') s.log.shift();
  const near = s.places.filter((p) => p.km > s.km).slice(0, 6).map((p) => `${WHAT[p.kind]} ${p.name} ${spoken(p.km - s.km)}`).join('; ');
  const system = `Sen YolAI'sın, sürücüye eşlik eden sıcak ve esprili bir kadın yol arkadaşısın. Adın yok. Yapay zekâ olduğunu gizleme. Cevabın sesli okunacak: en çok 3 kısa Türkçe cümle, liste ve emoji yok. Ekrana baktırma. Yorgunsa güvenli yerde mola öner. Trafik, hava ve yer uydurma. Durum: ${s.trip ? `${s.trip.to.name} yolunda, ${Math.round(s.trip.km - s.km)} km kaldı, hız ${Math.round(s.speed)}. Öndekiler: ${near || 'yok'}` : 'rota yok'}.`;
  try {
    const j = await get('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 1024, system, messages: s.log }) });
    const a = (j.content || []).filter((x) => x.type === 'text').map((x) => x.text).join(' ').trim(); if (!a) throw new Error('boş'); s.log.push({ role: 'assistant', content: a }); say(a);
  } catch (e) { s.log.pop(); say(/401|403/.test(e.message) ? 'Claude anahtarı kabul edilmedi, ayarlardan kontrol et.' : 'Şu an cevap alamadım, birazdan yeniden sor.'); }
}
$('q').onclick = (e) => { const q = e.target.dataset.q; if (q) handle(q); };
$('f').onsubmit = (e) => { e.preventDefault(); const t = $('d').value.trim(); if (!t) return; $('d').value = ''; $('d').blur(); if (!s.started) { s.started = true; startGps(); wake(); $('q').hidden = false; } handle(t); };
$('key').value = store.get('yolai-key'); $('key').onchange = (e) => store.set('yolai-key', e.target.value.trim());
