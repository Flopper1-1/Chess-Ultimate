import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const rate=22050,root=path.resolve(import.meta.dirname,"..","assets","v2","audio");
await mkdir(path.join(root,"music"),{recursive:true});await mkdir(path.join(root,"sfx"),{recursive:true});

function wav(samples){
  const buffer=Buffer.alloc(44+samples.length*2);buffer.write("RIFF",0);buffer.writeUInt32LE(36+samples.length*2,4);buffer.write("WAVEfmt ",8);buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(rate,24);buffer.writeUInt32LE(rate*2,28);buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);buffer.write("data",36);buffer.writeUInt32LE(samples.length*2,40);
  let peak=.001;for(const value of samples)peak=Math.max(peak,Math.abs(value));const gain=.86/peak;
  samples.forEach((value,index)=>buffer.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(value*gain*32767))),44+index*2));return buffer;
}
function noise(seed){let value=seed>>>0;return()=>{value^=value<<13;value^=value>>>17;value^=value<<5;return(value>>>0)/0x80000000-1;};}
function envelope(t,d,a=.04,r=.15){return Math.min(1,t/a)*Math.min(1,(d-t)/r);}
function tone(frequency,t){return Math.sin(Math.PI*2*frequency*t)+.28*Math.sin(Math.PI*4*frequency*t)+.1*Math.sin(Math.PI*6*frequency*t);}
async function render(file,duration,sample){const values=new Float32Array(Math.floor(duration*rate));for(let index=0;index<values.length;index++)values[index]=sample(index/rate,duration);await writeFile(file,wav(values));}

const scores={menu:55,battle:49,classic:58.27,crown:65.41,idle:43.65};
for(const [mode,fundamental] of Object.entries(scores)){
  const directory=path.join(root,"music",mode);await mkdir(directory,{recursive:true});const random=noise(mode.length*991);
  await render(path.join(directory,"atmosphere.wav"),12,(t,d)=>envelope(t,d,.8,.8)*(.34*tone(fundamental,t)+.2*tone(fundamental*1.5,t)+.12*tone(fundamental*2,t)+random()*.018));
  await render(path.join(directory,"pulse.wav"),12,(t,d)=>{const beat=t%1.5,hit=Math.exp(-beat*11),bell=Math.exp(-(t%3)*3.4);return envelope(t,d,.1,.4)*(hit*(Math.sin(2*Math.PI*(fundamental*.5+45*Math.exp(-beat*18))*t)+random()*.24)+bell*.22*tone(fundamental*4,t));});
  await render(path.join(directory,"crisis.wav"),12,(t,d)=>{const notes=[1,1.2,1.5,1.8,2,1.5,1.2,1.8],step=Math.floor(t*2)%notes.length,local=(t*2)%1;return envelope(t,d,.1,.35)*Math.exp(-local*1.8)*.38*tone(fundamental*4*notes[step],t);});
}

const effects={
  "move-1":(t,d,n)=>envelope(t,d,.005,.08)*(Math.sin(2*Math.PI*(130-70*t/d)*t)+n()*.45),
  "move-2":(t,d,n)=>envelope(t,d,.005,.1)*(Math.sin(2*Math.PI*(170-90*t/d)*t)+n()*.35),
  "capture-1":(t,d,n)=>envelope(t,d,.002,.18)*(n()*.8+Math.sin(2*Math.PI*(95-55*t/d)*t)),
  "capture-2":(t,d,n)=>envelope(t,d,.002,.22)*(n()*.65+Math.sin(2*Math.PI*(72-35*t/d)*t)),
  "check":(t,d)=>envelope(t,d,.01,.3)*(.6*tone(440,t)+.4*tone(660,t)),
  "checkmate":(t,d)=>envelope(t,d,.02,.8)*(.5*tone(110,t)+.35*tone(164.81,t)+.3*tone(220,t)),
  "card":(t,d,n)=>envelope(t,d,.002,.12)*(n()*.25+.5*Math.sin(2*Math.PI*(700+400*t/d)*t)),
  "ui":(t,d)=>envelope(t,d,.002,.06)*Math.sin(2*Math.PI*880*t),
  "promotion":(t,d)=>envelope(t,d,.01,.4)*tone(330*(1+t/d),t),
  "explosion":(t,d,n)=>envelope(t,d,.001,.5)*(n()*Math.exp(-t*4)+.7*Math.sin(2*Math.PI*(62-30*t/d)*t)),
  "royal":(t,d)=>envelope(t,d,.01,.7)*(.5*tone(196,t)+.45*tone(246.94,t)+.4*tone(293.66,t))
};
for(const [name,sample] of Object.entries(effects)){const random=noise(name.length*1777);await render(path.join(root,"sfx",`${name}.wav`),name==="checkmate"||name==="royal"?2:name==="explosion"?1.2:.55,(t,d)=>sample(t,d,random));}
