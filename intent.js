// Söyleneni anlar. Saf fonksiyon, Node ile test edilir.
const low = (s) => s.toLocaleLowerCase('tr').replace(/[’‘`]/g, "'").replace(/[.!?]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = /^(evet|hayır|tamam|şimdi|hadi|lütfen|ben|biz|peki|ee|beni|bizi|bugün|buradan)\s+/;
export function parse(raw) {
  const t = low(raw);
  if (/uykum|uyku(m)? (geldi|var|bastır)|gözlerim kapan|uyuyakal/.test(t)) return { type: 'sleep' };
  if (/(navigasyon|tarif|yönlendirme)/.test(t) && /ses|sus|sessiz|tarif/.test(t) && /(kapat|sus|sessiz|isteme|duymak|aç)/.test(t)) return { type: 'voice', on: /\baç/.test(t) && !/isteme|kapat/.test(t) };
  if (/harita/.test(t) && /(göster|aç|kapat|gizle|kaldır)/.test(t)) return { type: 'view', map: !/kapat|gizle|kaldır/.test(t) };
  if (/112|kaza yap|ambulans/.test(t)) return { type: 'sos' };
  if (/(yolculuğu|rotayı|navigasyonu) (bitir|kapat|iptal|durdur)|^(bitir|vardık|geldik)$/.test(t)) return { type: 'stop' };
  const spot = /(^|\s)(iş yer|iş|ofis)[a-zçğıöşü]*(\s|,|$)/.test(t) ? 'iş' : /(^|\s)ev(i|im|imi|imiz|de|deyim|imde|in|e)?(\s|,|$)/.test(t) ? 'ev' : null;
  if (spot && (/kaydet|kayıt/.test(t) || /(^|\s)burası/.test(t) || /evdeyim/.test(t))) return { type: 'save', spot };
  let m = t.match(/(?:menzil\D*?|yakıt\D*?)(\d{2,4})|(\d{2,4}) (?:kilometre|km)(?:lik)? (?:menzil|yakıt)/);
  if (m) return { type: 'range', km: Number(m[1] || m[2]) };
  if (/starbucks|kahve/.test(t)) return { type: 'next', kind: 'coffee' };
  if (/benzin|mazot|yakıt|petrol|istasyon/.test(t)) return { type: 'next', kind: 'fuel' };
  if (/dinlenme|tesis|mola|tuvalet/.test(t)) return { type: 'next', kind: 'rest' };
  if (/(alternatif|başka|farklı) (bir )?(rota|yol|güzergah)|rotaları göster/.test(t)) return { type: 'alts' };
  if (/trafik/.test(t)) return { type: 'traffic' };
  if (/radar|kamera/.test(t)) return { type: 'next', kind: 'radar' };
  if (/kaç(la| kilometre hız)|hızım/.test(t)) return { type: 'speed' };
  if (/ne kadar (kaldı|var)|kaç (kilometre|dakika|saat) (kaldı|var)|ne zaman var/.test(t)) return { type: 'left' };
  // "Kartal'a gidelim", "Kadıköye gidelim", "Ankara'ya rota çiz", "rota İzmir"
  m = t.match(/^(.+?)\s+(?:gid|git|rota|götür|yol tarif|sür|çıkal|navig|nasıl gid)/) || t.match(/^(?:rota|hedef|varış)(?:\s+noktası)?\s+(.+)/);
  if (m) { const v = variants(m[1]); if (v.length) return { type: 'go', place: v[0], alts: v }; }
  return { type: 'chat', text: raw };
}

// Yönelme ekini ayırır. Kesme işareti yoksa olası bütün okunuşları verir, hangisinin gerçek yer olduğuna harita karar verir.
export function variants(text) {
  let p = low(text); while (STOP.test(p)) p = p.replace(STOP, '');
  const cut = p.match(/^(.*\S)'(?:[yn]?[ae]|[yn]?[ıiuü]|d[ae]n?|t[ae]n?)$/); if (cut) return [cut[1].replace(/'/g, "'")];
  const out = [], add = (x) => { x = x.trim(); if (x.length > 1 && !out.includes(x)) out.push(x); };
  if (/köye$/.test(p)) add(p.slice(0, -1));
  else if (/[yn][ae]$/.test(p)) { add(p.slice(0, -2)); add(p.slice(0, -1)); }
  else if (/[^aeıioöuü][ae]$/.test(p)) add(p.slice(0, -1));
  add(p); return out;
}
export const isYes = (s) => /^(evet|doğru|tamam|olur|aynen|orası|başla|gidelim|he|hıhı|onayla)([ ,]|$)/.test(low(s));
export const isNo = (s) => /^(hayır|yok|yanlış|değil|öbürü|diğeri|başka|sonraki|o değil|orası değil)([ ,]|$)/.test(low(s));
