// Gün batımı yolu. Gerçek hızla akar, manzara konuma göre değişir.
const BRIDGES=[[41.0455,29.0345],[41.0911,29.0613],[41.2026,29.1113],[40.7547,29.5157],[40.3392,26.6361]];
export function zoneOf(here,km,left){if(here&&BRIDGES.some(([a,o])=>Math.hypot((here.lat-a)*110.57,(here.lon-o)*84)<1.2))return'bridge';if(left<15)return'city';return Math.floor(km/40)%2?'forest':'field'}
let cv,g,W=0,H=0,dist=0,st0={t:0,zone:'field'},dirty=true;
const mix=(a,b,t)=>'rgb('+[0,1,2].map(i=>Math.round(a[i]+(b[i]-a[i])*t))+')';
const rnd=i=>{const v=Math.sin(i*127.1)*43758.5;return v-Math.floor(v)};
function hills(y,h,c,seed,sh){g.fillStyle=c;g.beginPath();g.moveTo(0,y+2);for(let x=0;x<=W+20;x+=20)g.lineTo(x,y-h*(.5+.3*Math.sin((x+sh)/170+seed)+.2*Math.sin((x+sh)/67+seed*3)));g.lineTo(W+20,y+2);g.fill()}
function scene(){if(!W)return;const{t,zone}=st0,hy=H*.47,vx=W*(W>760?.4:.5),RW=W>760?W*.5:W*.85;
let a=g.createLinearGradient(0,0,0,hy);a.addColorStop(0,mix([255,190,92],[196,82,92],t));a.addColorStop(.6,mix([255,164,96],[242,112,88],t));a.addColorStop(1,mix([255,226,158],[255,178,112],t));g.fillStyle=a;g.fillRect(0,0,W,hy+2);
const sx=vx+W*.1,sy=hy-H*(.16-.1*t),r=H*.085;for(const[q,o]of[[3.4,.1],[2.3,.16],[1.5,.25],[1,1]]){g.globalAlpha=o;g.fillStyle='#fff3c4';g.beginPath();g.arc(sx,sy,r*q,0,7);g.fill()}
g.globalAlpha=.4;g.fillStyle='#fff1dc';for(let i=0;i<6;i++){const x=((rnd(i)*W*1.4-dist*2)%(W*1.4)+W*1.4)%(W*1.4)-W*.2,y=hy*(.18+rnd(i+9)*.45),w=90+rnd(i+4)*150;for(let j=0;j<3;j++){g.beginPath();g.ellipse(x+j*w*.28,y+(j%2)*8,w*.34,9+rnd(i+j)*8,0,0,7);g.fill()}}g.globalAlpha=1;
hills(hy,H*.12,mix([226,128,96],[150,72,92],t),1,dist*3);hills(hy,H*.075,mix([176,112,74],[106,58,76],t),4,dist*7);
const br=zone==='bridge',city=zone==='city',forest=zone==='forest';
if(city){for(let i=0;i<40;i++){const w=W/34,h=H*(.04+rnd(i)*.15);g.fillStyle=i%2?'#6b3b4d':'#59334a';g.fillRect(i*w-6,hy-h,w*.92,h+2);g.fillStyle='#ffd35c';for(let j=0;j<5;j++)if(rnd(i*9+j)>.45)g.fillRect(i*w+(j%2)*w*.4,hy-h+8+j*13,w*.18,5)}}
a=g.createLinearGradient(0,hy,0,H);const G=br?[[62,150,156],[18,84,98]]:forest||city?[[116,132,62],[34,74,52]]:[[238,178,52],[118,120,40]];a.addColorStop(0,mix(G[0],[90,70,60],t*.25));a.addColorStop(1,mix(G[1],[20,40,45],t*.3));g.fillStyle=a;g.fillRect(0,hy,W,H-hy);
const q=(z,X)=>[vx+X*RW/z,hy+(H-hy)*1.02/z],quad=(z1,z2,x1,x2,c)=>{const A=q(z1,x1),B=q(z1,x2),D=q(z2,x2),E=q(z2,x1);g.fillStyle=c;g.beginPath();g.moveTo(...A);g.lineTo(...B);g.lineTo(...D);g.lineTo(...E);g.fill()};
quad(.95,60,-1.12,1.12,br?'#c9cfc4':'#d9a85c');quad(.95,60,-1,1,mix([82,72,74],[54,46,62],t));quad(.95,60,-.95,-.92,'#fff3d6');quad(.95,60,.92,.95,'#fff3d6');
const ph=(dist*30)%2;for(let z=30-ph;z>.9;z-=2)for(const x of[-.32,.3])quad(Math.max(.95,z),z+.9,x,x+.022,'#fff3d6');
if(br)for(const z of[9,3.2]){for(const d of[-1.25,1.25]){const b=q(z,d),top=b[1]-H*2.1/z;g.fillStyle='#fff1dc';g.fillRect(b[0]-9/z*4,top,18/z*4,b[1]-top);g.strokeStyle='#fff1dccc';g.lineWidth=Math.max(1,5/z);for(let i=1;i<9;i++){const e=q(z+i*1.3,d);g.beginPath();g.moveTo(b[0],top+i*H*.05/z);g.lineTo(...e);g.stroke()}}}
else{const st=.75,o=(dist*30)%st,base=Math.floor(dist*30/st);for(let i=34;i>=0;i--){const z=1+i*st+st-o,id=base+i;for(const d of[-1,1]){const n=forest||city?1:3;for(let c=n;c--;){const u=rnd(id*2+d+c*31),X=d*(1.3+c*.55+u*.4),[x,y]=q(z,X),k=H/z;
if(forest||city){const h=k*(.42+u*.25);g.fillStyle='#5a3526';g.fillRect(x-k*.012,y-h*.3,k*.024,h*.3);g.fillStyle=u>.5?'#1f5a45':'#2c6e4c';for(let j=0;j<3;j++){g.beginPath();g.moveTo(x-k*(.13-j*.03),y-h*(.22+j*.22));g.lineTo(x,y-h*(.6+j*.2));g.lineTo(x+k*(.13-j*.03),y-h*(.22+j*.22));g.fill()}}
else{const h=k*(.2+u*.07),e=k*.045;g.strokeStyle='#4f6b26';g.lineWidth=Math.max(1,k*.01);g.beginPath();g.moveTo(x,y);g.lineTo(x,y-h);g.stroke();g.fillStyle='#ffc21f';if(z<9)for(let j=0;j<9;j++){const an=j*.698;g.beginPath();g.ellipse(x+Math.cos(an)*e,y-h+Math.sin(an)*e,e*.62,e*.27,an,0,7);g.fill()}else{g.beginPath();g.arc(x,y-h,e*1.4,0,7);g.fill()}g.fillStyle='#5b2f16';g.beginPath();g.arc(x,y-h,e*.68,0,7);g.fill()}}}}}
}

export function mount(canvas,read){cv=canvas;g=cv.getContext('2d');const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
new ResizeObserver(()=>{const d=Math.min(2,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0);dirty=true}).observe(cv);
let last=0;const loop=n=>{requestAnimationFrame(loop);const dt=Math.min(.1,(n-last)/1000);last=n;if(cv.hidden||!W)return;const s=read();if(s.zone!==st0.zone||Math.abs(s.t-st0.t)>.005)dirty=true;st0={t:s.t,zone:s.zone};if(s.speed>1&&!still){dist+=dt*s.speed/1100;dirty=true}if(dirty){dirty=false;scene()}};requestAnimationFrame(loop)}
