import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const RATE=48000,TAU=Math.PI*2,ROOT=path.resolve(import.meta.dirname,"..","assets","v2","audio","sfx");
await mkdir(ROOT,{recursive:true});

function random(seed){let value=seed>>>0;return()=>{value^=value<<13;value^=value>>>17;value^=value<<5;return(value>>>0)/0x80000000-1;};}
function wave(f0,f1,t,d,phase=0){return Math.sin(TAU*(f0*t+(f1-f0)*t*t/(2*d))+phase);}
function decay(t,value){return Math.exp(-t*value);}
function attack(t,value=.004){return Math.min(1,t/value);}
function wav(left,right){const channels=2,bits=16,bytes=bits/8,dataBytes=left.length*channels*bytes,buffer=Buffer.alloc(44+dataBytes);buffer.write("RIFF",0);buffer.writeUInt32LE(36+dataBytes,4);buffer.write("WAVEfmt ",8);buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(channels,22);buffer.writeUInt32LE(RATE,24);buffer.writeUInt32LE(RATE*channels*bytes,28);buffer.writeUInt16LE(channels*bytes,32);buffer.writeUInt16LE(bits,34);buffer.write("data",36);buffer.writeUInt32LE(dataBytes,40);let peak=.001;for(let i=0;i<left.length;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));const gain=.88/peak;for(let i=0;i<left.length;i++){buffer.writeInt16LE(Math.round(Math.tanh(left[i]*gain)*32767),44+i*4);buffer.writeInt16LE(Math.round(Math.tanh(right[i]*gain)*32767),46+i*4);}return buffer;}
async function render(name,duration,seed,voice){const count=Math.floor(duration*RATE),left=new Float32Array(count),right=new Float32Array(count),noiseL=random(seed),noiseR=random(seed^0x9e3779b9);let lowL=0,lowR=0;for(let i=0;i<count;i++){const t=i/RATE,nl=noiseL(),nr=noiseR();lowL+=.035*(nl-lowL);lowR+=.035*(nr-lowR);const [l,r]=voice(t,duration,nl,nr,lowL,lowR);left[i]=l;right[i]=r;}await writeFile(path.join(ROOT,`${name}.wav`),wav(left,right));}

const moveVoices={
  pawn:(t,d,nl,nr,ll,lr)=>{const e=attack(t)*decay(t,18),land=Math.max(0,t-.12);return[(nl-ll)*.28*e+wave(115,55,land,.16)*decay(land,28)*.5,(nr-lr)*.28*e+wave(112,52,land,.16,.3)*decay(land,28)*.48];},
  knight:(t,d,nl,nr)=>{const e=attack(t)*decay(t,10),s=wave(1900,260,t,d)*e*.35,jump=Math.sin(Math.PI*Math.min(1,t/d))*wave(180,105,t,d)*.22;return[s+(nl*.18+jump)*e,s+(nr*.18+jump)*e];},
  bishop:(t,d,nl,nr)=>{const e=attack(t,.01)*decay(t,8),z=wave(1450,280,t,d)*e*.28,sh=(wave(880,650,t,d)+wave(1320,990,t,d,.7))*.1*e;return[z+sh+nl*.06*e,z+sh+nr*.06*e];},
  rook:(t,d,nl,nr,ll,lr)=>{const e=attack(t)*decay(t,7),grind=(ll+lr)*.22*e,slam=Math.max(0,t-.16);return[grind+wave(95,34,slam,.2)*decay(slam,18)*.7,grind+wave(91,31,slam,.2,.2)*decay(slam,18)*.68];},
  queen:(t,d,nl,nr)=>{const e=attack(t,.018)*decay(t,6),air=(nl+nr)*.07*e,chord=(wave(330,440,t,d)+wave(495,660,t,d,.4)+wave(660,880,t,d,.8))*.08*e;return[air+chord,air+chord*.92];},
  king:(t,d,nl,nr,ll,lr)=>{const e=attack(t)*decay(t,7),stone=(ll+lr)*.16*e,bell=(wave(110,82,t,d)+wave(165,124,t,d,.4)+wave(220,165,t,d,.8))*.15*e;return[stone+bell,stone+bell*.96];},
};

const captureVoices={
  pawn:(t,d,nl,nr)=>{const crack=decay(t,55),ring=decay(t,7)*(wave(420,405,t,d)+wave(630,610,t,d,.5)+wave(1100,1050,t,d,1))*.12,body=wave(180,55,t,.12)*decay(t,24)*.55;return[nl*.42*crack+ring+body,nr*.42*crack+ring*.93+body];},
  knight:(t,d,nl,nr)=>{const slash=attack(t)*decay(t,16)*wave(2600,180,t,.24),clang=decay(t,5)*(wave(360,330,t,d)+wave(570,530,t,d,.4)+wave(920,850,t,d,.9))*.16,body=wave(240,58,t,.1)*decay(t,22)*.6;return[nl*.32*decay(t,40)+slash*.25+clang+body,nr*.32*decay(t,40)+slash*.22+clang*.9+body];},
  bishop:(t,d,nl,nr)=>{const zap=wave(2200,180,t,.28)*decay(t,10)*.35,crackle=nl*.3*decay(t,24),shimmer=decay(t,4)*(wave(880,760,t,d)+wave(1100,940,t,d,.5)+wave(1320,1110,t,d,1))*.11;return[zap+crackle+shimmer,zap*.94+nr*.3*decay(t,24)+shimmer*.9];},
  rook:(t,d,nl,nr,ll,lr)=>{const crack=decay(t,85),body=(ll+lr)*.62*decay(t,6),sub=wave(92,28,t,.3)*decay(t,12)*.9,whine=wave(3400,760,t,.35)*decay(t,8)*.12;return[nl*.78*crack+body+sub+whine,nr*.78*crack+body*.94+sub+whine*.8];},
  queen:(t,d,nl,nr,ll,lr)=>{const boom=(ll+lr)*.66*decay(t,4),sub=(wave(74,26,t,.65)+wave(53,24,t,.7,.5))*.55*decay(t,7),debris=(nl+nr)*.25*decay(Math.max(0,t-.07),15)*(t>.07?1:0),crown=decay(t,3)*(wave(196,185,t,d)+wave(247,233,t,d,.5)+wave(294,277,t,d,1))*.12;return[boom+sub+debris+crown,boom*.95+sub+debris*.9+crown];},
  king:(t,d,nl,nr,ll,lr)=>{const thunder=(ll+lr)*.7*decay(t,3.4),bell=decay(t,2.7)*(wave(110,104,t,d)+wave(165,156,t,d,.4)+wave(220,208,t,d,.8)+wave(330,312,t,d,1.2))*.18,crack=(nl+nr)*.25*decay(t,60);return[thunder+bell+crack,thunder*.96+bell+crack*.9];},
};

for(const [kind,voice] of Object.entries(moveVoices))for(let variation=1;variation<=2;variation++)await render(`move-${kind}-${variation}`,kind==="rook"||kind==="king" ? .42 : .3,kind.length*1000+variation*97,voice);
for(const [kind,voice] of Object.entries(captureVoices))for(let variation=1;variation<=4;variation++)await render(`capture-${kind}-${variation}`,kind==="queen"||kind==="king" ? 1.25 : kind==="rook" ? .72 : .58,kind.length*2000+variation*193,voice);

const victimVoices={
  pawn:(t,d,nl,nr)=>{const crack=decay(t,52),clay=wave(310,95,t,.22)*decay(t,19)*.4;return[nl*.34*crack+clay,nr*.34*crack+clay*.9];},
  knight:(t,d,nl,nr)=>{const buckle=(wave(540,310,t,d)+wave(760,430,t,d,.4))*.13*decay(t,8),scrape=nl*.22*attack(t,.006)*decay(t,17);return[buckle+scrape,buckle*.88+nr*.22*attack(t,.006)*decay(t,17)];},
  bishop:(t,d,nl,nr)=>{const glass=(wave(1540,720,t,d)+wave(2110,930,t,d,.5))*.1*decay(t,6),dust=(nl+nr)*.09*decay(t,12);return[glass+dust,glass*.92+dust*.8];},
  rook:(t,d,nl,nr,ll,lr)=>{const stone=(ll+lr)*.42*decay(t,7),fall=wave(130,42,t,.4)*decay(t,10)*.55,rubble=nl*.24*decay(Math.max(0,t-.08),13)*(t>.08?1:0);return[stone+fall+rubble,stone*.93+fall+nr*.24*decay(Math.max(0,t-.08),13)*(t>.08?1:0)];},
  queen:(t,d,nl,nr)=>{const crown=decay(t,3.2)*(wave(740,690,t,d)+wave(1110,1035,t,d,.5)+wave(1480,1380,t,d,1))*.13,tear=wave(2700,240,t,.3)*decay(t,13)*.18;return[crown+tear+nl*.08*decay(t,19),crown*.95+tear*.9+nr*.08*decay(t,19)];},
  king:(t,d,nl,nr,ll,lr)=>{const bell=decay(t,2.1)*(wave(92,86,t,d)+wave(138,129,t,d,.4)+wave(184,172,t,d,.8))*.16,stone=(ll+lr)*.34*decay(t,4.5),air=(nl+nr)*.04*decay(t,1.4);return[bell+stone+air,bell*.96+stone*.9+air];},
};
for(const [kind,voice] of Object.entries(victimVoices))for(let variation=1;variation<=2;variation++)await render(`victim-${kind}-${variation}`,kind==="king"?1.4:kind==="queen"?1.05:kind==="rook"?.78:.52,kind.length*3100+variation*271,voice);

const semanticVoices={
  check:(t,d,nl,nr,ll,lr)=>{const hit=decay(t,38),sub=wave(116,54,t,.28)*decay(t,12)*.7,alarm=decay(t,3.8)*(wave(587,554,t,d)+wave(880,831,t,d,.5))*.15,metal=(nl-ll)*.3*hit;return[sub+alarm+metal,sub+alarm*.93+(nr-lr)*.3*hit];},
  checkmate:(t,d,nl,nr,ll,lr)=>{const impact=(ll+lr)*.65*decay(t,3.2),sub=(wave(73,27,t,.8)+wave(55,24,t,.9,.4))*.6*decay(t,5),bells=decay(t,1.45)*(wave(110,106,t,d)+wave(164.8,159,t,d,.5)+wave(220,212,t,d,1))*.18,air=(nl+nr)*.05*decay(t,1.2);return[impact+sub+bells+air,impact*.95+sub+bells*.98+air*.9];},
  promotion:(t,d,nl,nr)=>{const rise=attack(t,.02)*decay(t,2.1)*(wave(260,960,t,d)+wave(390,1440,t,d,.5))*.14,shimmer=(nl+nr)*.09*attack(t,.08)*decay(t,2.8),bell=decay(Math.max(0,t-.62),3)*(t>.62?wave(880,850,t-.62,d-.62)*.22:0);return[rise+shimmer+bell,rise*.93+shimmer*.82+bell];},
  explosion:(t,d,nl,nr,ll,lr)=>{const crack=(nl*.9-ll*.2)*decay(t,34),body=(ll+lr)*.7*decay(t,4),sub=wave(78,24,t,.8)*decay(t,6)*.85,debris=nl*.24*decay(Math.max(0,t-.12),8)*(t>.12?1:0);return[crack+body+sub+debris,nr*.9*decay(t,34)+body*.94+sub+nr*.24*decay(Math.max(0,t-.12),8)*(t>.12?1:0)];},
  royal:(t,d,nl,nr,ll,lr)=>{const stone=(ll+lr)*.24*decay(t,2.5),chord=decay(t,1.25)*(wave(98,94,t,d)+wave(146.8,141,t,d,.5)+wave(196,188,t,d,1)+wave(293.7,282,t,d,1.4))*.16,choir=attack(t,.16)*decay(t,.8)*(wave(196,190,t,d)+wave(246.9,239,t,d,.7))*.08;return[stone+chord+choir+nl*.025*decay(t,.8),stone+chord*.96+choir+nr*.025*decay(t,.8)];},
  card:(t,d,nl,nr)=>{const snap=(nl*.35+wave(950,410,t,.16)*.18)*decay(t,24),glint=decay(Math.max(0,t-.1),7)*(t>.1?(wave(1320,1180,t-.1,d-.1)+wave(1760,1580,t-.1,d-.1,.6))*.08:0);return[snap+glint,nr*.35*decay(t,24)+glint*.92];},
  castle:(t,d,nl,nr,ll,lr)=>{const first=wave(105,42,t,.24)*decay(t,18),secondT=Math.max(0,t-.16),second=(t>.16?wave(88,32,secondT,.3)*decay(secondT,14):0),stone=(ll+lr)*.22*decay(t,6),bolt=(nl+nr)*.16*decay(Math.max(0,t-.16),40)*(t>.16?1:0);return[first*.48+second*.7+stone+bolt,first*.42+second*.74+stone*.92+bolt*.88];},
  drop:(t,d,nl,nr)=>{const air=attack(t,.012)*decay(t,8)*wave(1850,160,t,.34),seal=decay(Math.max(0,t-.18),9)*(t>.18?(wave(220,205,t-.18,d-.18)+wave(330,308,t-.18,d-.18,.5))*.2:0),dust=(nl+nr)*.1*decay(Math.max(0,t-.17),18)*(t>.17?1:0);return[air*.25+seal+dust,air*.22+seal*.94+dust*.85];},
  reward:(t,d,nl,nr)=>{const glint=decay(t,4)*(wave(880,850,t,d)+wave(1320,1270,t,d,.5))*.13,chime=decay(Math.max(0,t-.14),3.8)*(t>.14?wave(1760,1680,t-.14,d-.14)*.12:0),coin=(nl+nr)*.05*decay(t,28);return[glint+chime+coin,glint*.92+chime+coin*.8];},
  decree:(t,d,nl,nr,ll,lr)=>{const strike=(ll+lr)*.48*decay(t,4),bell=decay(t,1.7)*(wave(98,94,t,d)+wave(147,141,t,d,.5)+wave(196,188,t,d,1))*.17,air=(nl+nr)*.035*decay(t,1.1);return[strike+bell+air,strike*.94+bell*.97+air*.8];},
  ascension:(t,d,nl,nr)=>{const rise=attack(t,.08)*decay(t,1.05)*(wave(196,392,t,d)+wave(294,588,t,d,.5)+wave(392,784,t,d,1))*.11,high=decay(Math.max(0,t-.75),2.4)*(t>.75?wave(1175,1110,t-.75,d-.75)*.16:0),air=(nl+nr)*.03*attack(t,.2)*decay(t,.7);return[rise+high+air,rise*.94+high+air*.82];},
  upgrade:(t,d,nl,nr)=>{const click=nl*.28*decay(t,65),gear=wave(180,105,t,.26)*decay(t,14)*.32,latch=decay(Math.max(0,t-.22),20)*(t>.22?wave(460,420,t-.22,d-.22)*.18:0);return[click+gear+latch,nr*.28*decay(t,65)+gear*.9+latch];},
  parallel:(t,d,nl,nr)=>{const gate=attack(t,.04)*decay(t,3.2)*wave(760,120,t,.72)*.22,seal=decay(Math.max(0,t-.36),4)*(t>.36?(wave(147,140,t-.36,d-.36)+wave(220,210,t-.36,d-.36,.5))*.15:0),dust=(nl+nr)*.05*decay(t,3);return[gate+seal+dust,gate*.92+seal+dust*.85];},
  elimination:(t,d,nl,nr,ll,lr)=>{const fall=(ll+lr)*.48*decay(t,3.6),sub=wave(82,27,t,.7)*decay(t,7)*.65,chain=nl*.18*decay(Math.max(0,t-.1),14)*(t>.1?1:0),bell=decay(t,2)*(wave(110,104,t,d)+wave(165,156,t,d,.5))*.1;return[fall+sub+chain+bell,fall*.93+sub+nr*.18*decay(Math.max(0,t-.1),14)*(t>.1?1:0)+bell*.96];},
  ui:(t,d)=>{const e=attack(t,.002)*decay(t,34),tone=wave(760,920,t,d)*e*.28;return[tone,tone*.88];},
};
const semanticDurations={check:.9,checkmate:2.5,promotion:1.3,explosion:1.5,royal:2.25,card:.62,castle:.72,drop:.75,reward:.9,decree:2,ascension:2.5,upgrade:.7,parallel:1.4,elimination:1.8,ui:.14};
for(const [name,voice] of Object.entries(semanticVoices))await render(name,semanticDurations[name],name.length*4099,voice);
