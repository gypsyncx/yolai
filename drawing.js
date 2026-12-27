// Yol arkadaşının çizimi. open: ağız açıklığı (0-24).
const M = {
  kadin: { hair: '#4a2418', skin: '#eab48f', sh: '#d4936f', top: '#e8492f' },
};
export function faceSvg(name, open = 0, blink = false) {
  const c = M[name], w = name === 'kadin', mouth = `M172 258q28 ${8 - open * 0.2} 56 0q-28 ${24 + open} -56 0z`;
  return `<svg viewBox="0 0 400 460"><defs><linearGradient id="gs" x1="0" x2="1"><stop stop-color="${c.sh}"/><stop offset=".45" stop-color="${c.skin}"/><stop offset="1" stop-color="#ffd2a6"/></linearGradient><linearGradient id="gh" x1="0" x2="1"><stop stop-color="#1d0f0b"/><stop offset=".7" stop-color="${c.hair}"/><stop offset="1" stop-color="#b8693a"/></linearGradient><linearGradient id="gt" x1="0" x2="1"><stop stop-color="#000000" stop-opacity=".27"/><stop offset=".6" stop-color="#000000" stop-opacity="0"/></linearGradient></defs>
<g id="hd">${w?'<path fill="url(#gh)" d="M200 34C112 30 84 100 90 176c4 60-22 92-12 150 40 34 90 30 122 30s92 2 126-32c6-54-20-88-16-148 6-80-26-144-110-142z"/>':''}</g>
<path d="M22 460c4-74 50-104 118-118h120c68 14 114 44 118 118z" fill="${c.top}"/><path d="M22 460c4-74 50-104 118-118h120c68 14 114 44 118 118z" fill="url(#gt)"/>
<path d="M162 270h76v66c-8 34-68 34-76 0z" fill="${c.sh}"/><path d="M150 338c20 44 80 44 100 0l12 6c-14 60-110 60-124 0z" fill="#fff6e6"/>
<g id="h2"><ellipse cx="113" cy="196" rx="13" ry="22" fill="${c.sh}"/><ellipse cx="287" cy="196" rx="13" ry="22" fill="${c.skin}"/>
<path d="M200 76c-60 0-88 42-86 104 2 70 40 122 86 122s84-52 86-122c2-62-26-104-86-104z" fill="url(#gs)"/>
${w?'<path fill="url(#gh)" d="M108 190c-6-84 30-132 96-132 62 0 96 46 88 130-10-44-34-70-62-80-30 28-84 34-108 38-8 12-12 26-14 44z"/>':`<path fill="url(#gh)" d="M108 176C96 92 140 46 208 50c66 0 92 52 82 126-6-26-12-40-22-52-42 10-94 4-120-10-22 12-34 34-40 62z"/><path fill="${c.hair}" opacity=".82" d="M114 196c4 66 38 114 86 114s82-48 86-114c-8 30-18 42-34 46-28-14-76-14-104 0-16-4-26-16-34-46zM170 254c18-8 42-8 60 0 2 26-62 26-60 0z" fill-rule="evenodd"/>`}
<path d="M142 ${w?166:162}q20-14 42-4M216 ${w?162:158}q22-10 42 4" fill="none" stroke="${c.hair}" stroke-width="${w?6:9}" stroke-linecap="round"/>
<g id="eyes" transform="${blink ? 'translate(0 171) scale(1 .1)' : 'translate(0 0)'}"><ellipse cx="163" cy="190" rx="19" ry="12.5" fill="#fff"/><ellipse cx="237" cy="190" rx="19" ry="12.5" fill="#fff"/><g id="iris"><circle cx="163" cy="190" r="10.5" fill="#6b3d1e"/><circle cx="237" cy="190" r="10.5" fill="#6b3d1e"/><circle cx="163" cy="190" r="5" fill="#160c08"/><circle cx="237" cy="190" r="5" fill="#160c08"/><circle cx="167" cy="186" r="3" fill="#fff"/><circle cx="241" cy="186" r="3" fill="#fff"/></g><path d="M143 187q20-19 41 1M216 188q21-20 41-1" fill="none" stroke="#24120c" stroke-width="${w?5:3.5}" stroke-linecap="round"/></g>
<path d="M201 194q-3 28-13 38 11 8 25 1" fill="none" stroke="${c.sh}" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="146" cy="228" rx="17" ry="9" fill="#ef6b52" opacity=".22"/><ellipse cx="254" cy="228" rx="17" ry="9" fill="#ef6b52" opacity=".25"/>
<path d="${mouth}" stroke="${w?'#b8402f':'#8f4532'}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="#6e1a17"/></g></svg>`;
}
