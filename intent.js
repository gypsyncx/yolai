// Söyleneni anlar. Saf fonksiyon, Node ile test edilir.
const low = (s) => s.toLocaleLowerCase('tr').replace(/[’‘`]/g, "'").replace(/[.!?]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = /^(evet|hayır|tamam|şimdi|hadi|lütfen|ben|biz|peki|ee|beni|bizi|bugün|buradan)\s+/;
export function parse(raw) {
  const t = low(raw);
  if (/uykum|uyku(m)? (geldi|var|bastır)|gözlerim kapan|uyuyakal/.test(t)) return { type: 'sleep' };
  if (/112|kaza yap|ambulans/.test(t)) return { type: 'sos' };
  if (/(yolculuğu|rotayı|navigasyonu) (bitir|kapat|iptal|durdur)|^(bitir|vardık|geldik)$/.test(t)) return { type: 'stop' };
  let m = t.match(/(?:menzil\D*?|yakıt\D*?)(\d{2,4})|(\d{2,4}) (?:kilometre|km)(?:lik)? (?:menzil|yakıt)/);
  if (m) return { type: 'range', km: Number(m[1] || m[2]) };
  if (/starbucks|kahve/.test(t)) return { type: 'next', kind: 'coffee' };
  if (/benzin|mazot|yakıt|petrol|istasyon/.test(t)) return { type: 'next', kind: 'fuel' };
  if (/dinlenme|tesis|mola|tuvalet/.test(t)) return { type: 'next', kind: 'rest' };
  if (/radar|kamera/.test(t)) return { type: 'next', kind: 'radar' };
  if (/kaç(la| kilometre hız)|hızım/.test(t)) return { type: 'speed' };
  if (/ne kadar (kaldı|var)|kaç (kilometre|dakika|saat) (kaldı|var)|ne zaman var/.test(t)) return { type: 'left' };
  // "Kartal'a gidelim", "Ankara'ya rota çiz", "rota İzmir"
  m = t.match(/^(.*?)(?:'?(?:y|n)?[ae])\s+(?:gid|git|rota|götür|yol|sür|çıkal|navig|nasıl gid)/);
  let place = m && m[1];
  if (!place) { m = t.match(/^(?:rota|hedef|varış)(?:\s+noktası)?\s+(.+)/); place = m && m[1]; }
  if (place) {
    while (STOP.test(place)) place = place.replace(STOP, '');
    place = place.replace(/'$/, '').trim();
    if (place.length > 1) return { type: 'go', place };
  }
  return { type: 'chat', text: raw };
}
