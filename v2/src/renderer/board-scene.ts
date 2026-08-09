import Phaser from "phaser";
import type { SemanticEvent, SessionView } from "../core/session";

const GLYPHS: Record<string, string> = { X:"◆",x:"◆" };
const BOARD_LEFT = 80, BOARD_TOP = 70, TILE = 80;

export class BoardScene extends Phaser.Scene {
  private view: SessionView | null = null;
  private selected: string | null = null;
  private squares = new Map<string, Phaser.GameObjects.Rectangle>();
  private pieces = new Map<string, Phaser.GameObjects.Container | Phaser.GameObjects.Text>();
  private boardObjects = new Set<Phaser.GameObjects.GameObject>();
  private moveHandler: ((from: string | null, to: string) => void) | null = null;
  private motion: "full" | "fast" | "low-vfx" | "reduced" = "full";
  private keyboardSquare = "a1";
  private size=8;
  private tile=TILE;
  private left=BOARD_LEFT;
  private top=BOARD_TOP;
  private lastMove: { from:string; to:string } | null = null;
  private checkedSquare: string | null = null;
  private playback: Promise<void> = Promise.resolve();
  private animationsPending = 0;
  private ready=false;

  constructor() { super("board"); }
  preload():void{}
  create(): void {
    this.drawFrame();const canvas=this.game.canvas;canvas.tabIndex=0;canvas.setAttribute("role","application");canvas.setAttribute("aria-label","Chess board. Use arrow keys to choose a square and Enter to select or move.");canvas.addEventListener("pointerdown",()=>canvas.focus());
    this.input.keyboard?.on("keydown",(event:KeyboardEvent)=>{if(event.key==="ArrowUp")this.moveCursor(0,-1);else if(event.key==="ArrowDown")this.moveCursor(0,1);else if(event.key==="ArrowLeft")this.moveCursor(-1,0);else if(event.key==="ArrowRight")this.moveCursor(1,0);else if(event.key==="Enter"||event.key===" ")this.chooseSquare(this.keyboardSquare);else return;event.preventDefault();});
    this.input.gamepad?.on("down",(_pad:Phaser.Input.Gamepad.Gamepad,_button:Phaser.Input.Gamepad.Button,index:number)=>{if(index===0)this.chooseSquare(this.keyboardSquare);else if(index===12)this.moveCursor(0,-1);else if(index===13)this.moveCursor(0,1);else if(index===14)this.moveCursor(-1,0);else if(index===15)this.moveCursor(1,0);});
    this.ready=true;canvas.dataset.ready="true";if(this.view)this.renderPosition();
  }

  bind(handler: (from: string | null, to: string) => void): void { this.moveHandler = handler; }
  setMotion(value: "full" | "fast" | "low-vfx" | "reduced"): void { this.motion = value;if(this.ready&&this.view)this.renderPosition(); }

  setView(view: SessionView): void {
    this.view = view;this.size=view.boardSize||8;this.tile=this.size===14?44:TILE;this.left=(800-this.size*this.tile)/2;this.top=70;if(this.size===14)this.keyboardSquare="d1";this.selected = null;if(this.ready)this.renderPosition();
  }

  private drawFrame(): void {
    const graphics = this.add.graphics();
    graphics.fillStyle(0x030207, .8).fillRoundedRect(53, 52, 694, 690, 16);
    graphics.fillStyle(0x1b1025, 1).fillRoundedRect(60, 44, 680, 680, 12);
    graphics.lineStyle(4, 0xc69b52, .42).strokeRoundedRect(60, 44, 680, 680, 12);
    for (let depth = 0; depth < 6; depth++) graphics.fillStyle(0x0b0710, .42).fillRect(BOARD_LEFT + depth, BOARD_TOP + 640 + depth, 640, 8);
  }

  private renderPosition(): void {
    for (const object of this.boardObjects) object.destroy();
    this.boardObjects.clear(); this.squares.clear(); this.pieces.clear();
    if (!this.view) return;
    const legal = new Set(this.view.legalMoves.map((move) => `${move.from ?? "drop"}:${move.to}`));
    const files="abcdefghijklmn",blocked=new Set(this.view.blockedSquares);
    for (let index = 0; index < this.size*this.size; index++) {
      const r = Math.floor(index / this.size), c = index % this.size, square = `${files[c]}${this.size-r}`;
      if(blocked.has(index))continue;
      const light = (r + c) % 2 === 0;
      const tile = this.track(this.add.rectangle(this.left + c*this.tile + this.tile/2, this.top + r*this.tile + this.tile/2, this.tile-1, this.tile-1, light ? 0xb9a27d : 0x49344f, 1)
        .setStrokeStyle(1, light ? 0xd9c9a8 : 0x6d4d72, .5).setInteractive({ useHandCursor: true }));
      tile.on("pointerover", () => tile.setFillStyle(light ? 0xd4bb88 : 0x68466f));
      tile.on("pointerout", () => this.paintSquare(square, tile, light, legal));
      tile.on("pointerdown", () => {this.keyboardSquare=square;this.chooseSquare(square);});
      this.squares.set(square, tile);
      if ((this.size===8&&c===0)||(this.size===14&&c===3)) this.track(this.add.text(this.left + c*this.tile + 3, this.top + r*this.tile + 2, String(this.size-r), { color: light ? "#544454" : "#c9b38d", fontSize: this.size===14?"9px":"12px" }).setDepth(2));
      if ((this.size===8&&r===7)||(this.size===14&&r===13&&!blocked.has(index))) this.track(this.add.text(this.left + c*this.tile + this.tile-11, this.top + r*this.tile + this.tile-14, files[c], { color: light ? "#544454" : "#c9b38d", fontSize: this.size===14?"9px":"12px" }).setDepth(2));
      const piece = this.view.board[index];
      if (piece) this.pieces.set(square, this.makePiece(square, piece));
    }
    this.refreshHighlights();
  }

  private track<T extends Phaser.GameObjects.GameObject>(object: T): T { this.boardObjects.add(object); return object; }

  private paintSquare(square: string, tile: Phaser.GameObjects.Rectangle, light: boolean, legal: Set<string>): void {
    if (this.selected === square) tile.setFillStyle(0xc79b46);
    else if (this.selected && legal.has(`${this.selected}:${square}`)) tile.setFillStyle(0x718d68);
    else if (this.checkedSquare === square) tile.setFillStyle(0xb52c3f);
    else if (this.lastMove?.to === square) tile.setFillStyle(0x347d8f);
    else if (this.lastMove?.from === square) tile.setFillStyle(0x315461);
    else tile.setFillStyle(light ? 0xb9a27d : 0x49344f);
  }

  private makePiece(square: string, piece: string): Phaser.GameObjects.Container | Phaser.GameObjects.Text {
    const index=(this.size-Number(square.slice(1)))*this.size+"abcdefghijklmn".indexOf(square[0]),r=Math.floor(index/this.size),c=index%this.size,multi=piece.length===2,code=multi?piece[1]:piece,white=!multi&&piece===piece.toUpperCase()&&piece!=="X";
    const x=this.left+c*this.tile+this.tile/2,y=this.top+r*this.tile+this.tile/2,shadow=this.track(this.add.ellipse(x,y+this.tile*.28,this.tile*.68,this.tile*.21,0x000000,.36).setDepth(3));
    if(code.toLowerCase()==="x")return this.track(this.add.text(x,y,GLYPHS[code],{fontFamily:"Georgia, serif",fontSize:`${this.tile*.62}px`,color:"#493d52",stroke:"#c39a61",strokeThickness:2}).setOrigin(.5).setDepth(4).setData("shadow",shadow));
    const mode=document.querySelector<HTMLElement>(".game")?.dataset.mode??"battle",colors=multi?({b:[0x6b8cff,0x21325d],g:[0x69c78b,0x244c35],r:[0xe56b68,0x632a32],y:[0xe1bd58,0x58491f]} as Record<string,[number,number]>)[piece[0]]:this.pieceColors(mode,white);
    return this.track(this.drawGlyphPiece(code.toLowerCase(),colors,white||multi).setPosition(x,y-2).setScale(this.tile/80).setDepth(4).setData("shadow",shadow).setData("kind",code.toLowerCase()));
  }

  private pieceColors(mode:string,white:boolean):[number,number]{
    const palettes:Record<string,[[number,number],[number,number]]>={battle:[[0x74e7ff,0x174d68],[0xff7048,0x70231e]],"joker-classic":[[0xf0d9a0,0x74542f],[0xb83c55,0x531628]],"crown-run":[[0xdac477,0x65531f],[0x8c68d8,0x35235f]],"regicide-eternal":[[0xd5dde0,0x56646b],[0x527e86,0x1c3941]]};
    if(mode==="crown-run"){const house=document.querySelector<HTMLElement>(".game")?.dataset.house??"iron",houses:Record<string,[[number,number],[number,number]]>={iron:[[0xe4ce80,0x665321],[0x8392a3,0x303846]],ash:[[0xffad67,0x7b3522],[0xd05043,0x5a1c25]],veils:[[0xbca2ff,0x513b88],[0x69d7cf,0x245c62]]};return (houses[house]??houses.iron)[white?0:1];}
    return (palettes[mode]??palettes.battle)[white?0:1];
  }

  private drawGlyphPiece(kind:string,[light,dark]:[number,number],outline:boolean):Phaser.GameObjects.Container{
    const outlines:Record<string,string>={p:"\u2659",n:"\u2658",b:"\u2657",r:"\u2656",q:"\u2655",k:"\u2654"},solids:Record<string,string>={p:"\u265f",n:"\u265e",b:"\u265d",r:"\u265c",q:"\u265b",k:"\u265a"},hex=(value:number)=>`#${value.toString(16).padStart(6,"0")}`;
    const aura=this.add.graphics(),weapon=this.add.graphics(),glyph=this.add.text(0,1,(outline?outlines:solids)[kind],{fontFamily:'"Segoe UI Symbol","Noto Sans Symbols 2",serif',fontSize:"62px",color:hex(light),stroke:hex(dark),strokeThickness:3}).setOrigin(.5).setShadow(0,4,"#000000",7,true,true),container=this.add.container(0,0,[aura,glyph,weapon]);
    aura.fillStyle(light,.1).fillEllipse(0,2,65,70);aura.fillStyle(0x000000,.48).fillEllipse(0,30,53,11);weapon.lineStyle(3,light,1);weapon.fillStyle(dark,1);
    if(kind==="p"){weapon.lineBetween(15,13,28,-8).fillTriangle(28,-8,21,-5,27,1).lineBetween(14,5,24,11);}
    else if(kind==="n"){weapon.lineBetween(13,17,30,-17).fillTriangle(30,-17,23,-12,30,-8).lineBetween(12,8,25,14);}
    else if(kind==="b"){weapon.lineBetween(18,17,24,-18).strokeCircle(24,-20,5).lineBetween(18,-9,29,-7);}
    else if(kind==="r"){weapon.fillRoundedRect(15,-2,17,9,3).strokeCircle(14,3,6).lineBetween(31,-1,35,-1);}
    else if(kind==="q"){weapon.strokeCircle(23,-9,7);for(const [dx,dy] of [[0,-13],[0,13],[-13,0],[13,0]] as const)weapon.lineBetween(23+dx*.55,-9+dy*.55,23+dx,-9+dy);}
    else{weapon.lineBetween(14,18,28,-18).fillTriangle(28,-18,21,-12,29,-8).lineBetween(12,7,25,13);weapon.lineStyle(2,light,.9).strokeCircle(0,-26,8);}
    container.setData("weapon",weapon);if(this.motion==="full")this.tweens.add({targets:weapon,y:-3,duration:kind==="n"?760:kind==="q"?1050:1250,delay:Math.random()*600,yoyo:true,repeat:-1,ease:"Sine.InOut"});return container;
  }

  private drawSilhouette(kind:string,[light,dark]:[number,number]):Phaser.GameObjects.Container{
    const aura=this.add.graphics(),back=this.add.graphics(),body=this.add.graphics(),detail=this.add.graphics(),shine=this.add.graphics(),container=this.add.container(0,0,[aura,back,body,detail,shine]);
    aura.fillStyle(light,.11).fillEllipse(0,1,66,73);back.fillStyle(0x000000,.46).fillEllipse(0,31,54,13);back.fillStyle(dark,1).fillRoundedRect(-24,20,48,12,4).fillRoundedRect(-19,11,38,12,4);
    body.fillGradientStyle(light,light,dark,dark,1).lineStyle(2,dark,1);detail.lineStyle(3,dark,1);
    const polygon=(graphics:Phaser.GameObjects.Graphics,points:number[])=>{graphics.beginPath().moveTo(points[0]!,points[1]!);for(let i=2;i<points.length;i+=2)graphics.lineTo(points[i]!,points[i+1]!);graphics.closePath().fillPath().strokePath();};
    if(kind==="p"){
      body.fillCircle(0,-17,12).fillRoundedRect(-13,-7,26,28,8);detail.strokeCircle(0,-17,12).lineBetween(-11,0,11,0).lineBetween(15,-6,27,-22);detail.fillStyle(dark,1).fillTriangle(27,-22,22,-17,29,-15);
    }else if(kind==="n"){
      polygon(body,[-20,18,-17,-9,-7,-29,13,-36,23,-25,10,-18,20,10,16,20]);detail.lineBetween(-9,-24,8,-14).lineBetween(8,-14,17,-19).fillStyle(dark,1).fillCircle(9,-26,3);detail.lineBetween(-14,7,20,-13);
    }else if(kind==="b"){
      polygon(body,[-17,20,-13,-2,-7,-19,0,-35,10,-18,14,-2,18,20]);detail.lineBetween(-2,-31,7,-18).strokeEllipse(0,-6,26,34);detail.fillStyle(dark,1).fillCircle(0,-35,4).lineBetween(-24,16,24,-17);
    }else if(kind==="r"){
      body.fillRoundedRect(-18,-21,36,42,3).fillRect(-24,-32,48,13);detail.strokeRect(-18,-21,36,42).lineBetween(-24,-19,24,-19);for(const x of [-20,-7,7,20])detail.fillStyle(dark,1).fillRect(x-4,-37,8,10);detail.lineBetween(17,-4,31,-4).strokeCircle(32,-4,5);
    }else if(kind==="q"){
      polygon(body,[-20,20,-15,-10,-24,-31,-8,-19,0,-38,8,-19,24,-31,15,-10,20,20]);detail.lineBetween(-16,-9,16,-9).strokeEllipse(0,1,31,31);for(const [x,y] of [[-24,-31],[0,-38],[24,-31]])detail.fillStyle(dark,1).fillCircle(x!,y!,4);detail.lineBetween(-27,14,27,-14);
    }else{
      polygon(body,[-23,20,-19,-5,-12,-18,-7,-25,7,-25,12,-18,19,-5,23,20]);detail.lineBetween(-17,-4,17,-4).lineBetween(0,-39,0,-20).lineBetween(-8,-32,8,-32).strokeEllipse(0,4,37,29);detail.lineBetween(18,15,29,-18).fillStyle(dark,1).fillTriangle(29,-18,23,-12,31,-9);
    }
    shine.lineStyle(2,0xffffff,.35).lineBetween(-13,16,-9,-6);shine.lineStyle(1,light,.65).strokeEllipse(0,25,43,8);return container;
  }

  private chooseSquare(square: string): void {
    if (!this.view || this.view.status === "complete" || this.animationsPending>0) return;
    if (this.selected) {
      const allowed = this.view.legalMoves.some((move) => move.from === this.selected && move.to === square);
      if (allowed) { const from = this.selected; this.selected = null; this.moveHandler?.(from, square); return; }
    }
    const index = (this.size-Number(square.slice(1)))*this.size + "abcdefghijklmn".indexOf(square[0]);
    const piece = this.view.board[index];
    this.selected = piece && this.view.legalMoves.some((move) => move.from === square) ? square : null;
    if(!this.selected&&!piece)this.moveHandler?.(null,square);
    this.refreshHighlights();
  }

  private moveCursor(dc:number,dr:number):void{const files="abcdefghijklmn",file=Math.max(0,files.indexOf(this.keyboardSquare[0])),rankFromTop=this.size-Number(this.keyboardSquare.slice(1)),nextFile=Math.max(0,Math.min(this.size-1,file+dc)),nextRank=Math.max(0,Math.min(this.size-1,rankFromTop+dr)),candidate=`${files[nextFile]}${this.size-nextRank}`;if(this.squares.has(candidate))this.keyboardSquare=candidate;this.refreshHighlights();}
  private refreshHighlights():void{if(!this.view)return;const files="abcdefghijklmn",legal=new Set(this.view.legalMoves.map((move)=>`${move.from??"drop"}:${move.to}`));for(const [name,tile] of this.squares){const file=files.indexOf(name[0]),rankFromTop=this.size-Number(name.slice(1));this.paintSquare(name,tile,(file+rankFromTop)%2===0,legal);tile.setStrokeStyle(name===this.keyboardSquare?4:1,name===this.keyboardSquare?0xf8dc91:((file+rankFromTop)%2===0?0xd9c9a8:0x6d4d72),name===this.keyboardSquare?1:.5);}}

  play(events: SemanticEvent[], next: SessionView): Promise<void> {
    this.animationsPending++;
    this.playback=this.playback.catch(()=>{}).then(()=>this.animate(events,next)).finally(()=>{this.animationsPending--;if(this.animationsPending===0)this.game.canvas.dataset.sequence=String(next.sequence);});
    return this.playback;
  }

  private async animate(events: SemanticEvent[], next: SessionView): Promise<void> {
    const duration = this.motion === "reduced" ? 0 : this.motion === "fast" ? 150 : this.motion === "low-vfx" ? 220 : 360;
    const move = events.find((event): event is Extract<SemanticEvent,{type:"move"}> => event.type === "move");
    if(move)this.lastMove={from:move.from,to:move.to};
    if (move && duration) {
      const piece = this.pieces.get(move.from),victim=this.pieces.get(move.to),captureEvent=events.find((event):event is Extract<SemanticEvent,{type:"capture"}>=>event.type==="capture"),capture=Boolean(captureEvent);
      const target = this.squares.get(move.to);
      if (piece && target) {
        const kind=move.piece.toLowerCase(),turn=target.x>(this.squares.get(move.from)?.x??target.x)?1:-1,baseX=piece.scaleX,baseY=piece.scaleY;
        if(capture&&this.motion==="full"){const weapon=piece.getData("weapon") as Phaser.GameObjects.Graphics|undefined;if(weapon)this.tweens.add({targets:weapon,angle:turn*(kind==="n"?75:kind==="q"?45:28),scale:1.22,duration:95,ease:"Back.In"});await new Promise<void>((resolve)=>this.tweens.add({targets:piece,angle:kind==="n"?-turn*16:kind==="b"?-turn*8:0,scaleX:baseX*.9,scaleY:baseY*.9,duration:90,ease:"Sine.In",onComplete:()=>resolve()}));}
        this.tweens.add({targets:piece,angle:kind==="n"?turn*14:kind==="b"?turn*7:kind==="q"?turn*4:0,scaleX:baseX*(kind==="r" ? 1.12 : kind==="p" ? .96 : 1),scaleY:baseY*(kind==="n"?1.1:1),duration:duration*.7,ease:kind==="n"?"Sine.Out":"Cubic.Out"});
        if(capture&&this.motion==="full")this.slashTrail(this.squares.get(move.from)?.x??target.x,this.squares.get(move.from)?.y??target.y,target.x,target.y,kind);
        await new Promise<void>((resolve) => this.tweens.add({ targets: [piece, piece.getData("shadow")], x: target.x, y: (_target: unknown, _key: string, start: number) => start + (target.y - (this.squares.get(move.from)?.y ?? target.y)), duration, ease: kind==="r"?"Back.In":kind==="q"?"Quart.In":"Cubic.InOut", onComplete: () => resolve() }));
        if(capture&&victim){
          this.impact(target.x,target.y,kind);
          const victimKind=captureEvent?.piece.toLowerCase()??"p",victimTurn=victimKind==="n"?62:victimKind==="q"?48:victimKind==="b"?36:22;
          this.tweens.add({targets:victim,alpha:0,angle:turn*victimTurn,x:victim.x+turn*(victimKind==="p"?12:victimKind==="q"?25:18),scaleX:victim.scaleX*(victimKind==="r"?.72:.5),scaleY:victim.scaleY*(victimKind==="r"?.3:victimKind==="q"?.38:.58),duration:this.motion==="fast"?80:165,ease:victimKind==="r"?"Bounce.In":"Back.In"});
          if(this.motion==="full"){this.cameras.main.shake(kind==="q"||kind==="r"?150:90,kind==="q"||kind==="r"?.009:.005);this.cameras.main.flash(55,255,kind==="n"?220:150,kind==="n"?255:90,false);}
          await new Promise<void>((resolve)=>this.time.delayedCall(this.motion==="fast"?24:58,resolve));
        }
      }
    }
    for (const event of events) {
      if (event.type === "capture" || event.type === "explosion") this.burst(event.type === "capture" ? event.at : event.squares[0], event.type === "explosion");
      if (event.type === "check" && this.motion === "full") this.cameras.main.shake(170, .006);
      if(event.type==="card-reward")this.ritualPulse(0xefb94f,"REWARD");
      if(event.type==="joker")this.ritualPulse(0xd961a5,"JOKER");
      if(event.type==="card-choice")this.ritualPulse(event.action==="discard"?0x7b6878:0x79c994,event.action.toUpperCase());
      if(event.type==="run-choice")this.ritualPulse(event.kind==="purchase"?0x7ac9a0:0xc5a5ff,event.kind==="purchase"?"BOUGHT":"CLAIMED");
      if(event.type==="boss-decree")this.ritualPulse(0xd9b35f,"ROYAL DECREE");
      if(event.type==="upgrade")this.ritualPulse(0x79aeb4,"UPGRADE");
      if(event.type==="parallel")this.ritualPulse(0x8fc5c9,"COURT SEALED");
      if(event.type==="prestige")this.ritualPulse(0xe2c477,"ASCENSION");
      if(event.type==="game-over"&&this.motion==="full"){this.cameras.main.zoomTo(1.035,260,"Sine.Out",true);this.time.delayedCall(700,()=>this.cameras.main.zoomTo(1,300,"Sine.InOut",true));}
    }
    const check=events.find((event):event is Extract<SemanticEvent,{type:"check"}>=>event.type==="check");
    this.checkedSquare=check?this.kingSquare(next,check.color):null;
    this.setView(next);
    if(this.checkedSquare&&this.motion!=="reduced")this.checkPulse(this.checkedSquare);
  }

  private burst(square: string, explosion: boolean): void {
    const tile = this.squares.get(square); if (!tile || this.motion === "reduced") return;
    const count = this.motion === "low-vfx" ? (explosion ? 8 : 5) : explosion ? 28 : 14;
    for (let index=0; index<count; index++) {
      const spark = this.add.circle(tile.x, tile.y, explosion ? 5 : 3, explosion ? 0xffb14a : 0xe8c277, .9).setDepth(10);
      const angle = Math.random()*Math.PI*2, distance = 35+Math.random()*(explosion?100:55);
      this.tweens.add({ targets:spark, x:tile.x+Math.cos(angle)*distance, y:tile.y+Math.sin(angle)*distance, alpha:0, scale:.2, duration:280+Math.random()*300, onComplete:()=>spark.destroy() });
    }
  }

  private slashTrail(fromX:number,fromY:number,toX:number,toY:number,kind:string):void{
    const color=kind==="q"?0xff6d93:kind==="r"?0xffa34f:kind==="b"?0xb783ff:kind==="n"?0x65e4ff:0xffe6a3;
    for(let width=12;width>=4;width-=4){const line=this.add.line(0,0,fromX,fromY,toX,toY,color,width===4?.95:.18).setOrigin(0).setLineWidth(width).setDepth(9);this.tweens.add({targets:line,alpha:0,duration:180+width*9,ease:"Quad.Out",onComplete:()=>line.destroy()});}
  }

  private impact(x:number,y:number,kind:string):void{
    if(this.motion==="reduced")return;
    const color=kind==="q"?0xff4f87:kind==="r"?0xff7a35:kind==="n"?0x54ddff:kind==="b"?0xa979ff:0xffd27a;
    for(const [radius,delay] of [[18,0],[30,35],[43,70]] as const){const ring=this.add.circle(x,y,radius,color,0).setStrokeStyle(this.motion==="low-vfx"?2:4,color,.9).setDepth(11).setScale(.35);this.time.delayedCall(delay,()=>this.tweens.add({targets:ring,scale:1.5,alpha:0,duration:this.motion==="fast"?110:240,ease:"Cubic.Out",onComplete:()=>ring.destroy()}));}
  }

  private ritualPulse(color:number,label:string):void{
    if(this.motion==="reduced")return;const x=400,y=390,count=this.motion==="low-vfx"?2:4;
    for(let index=0;index<count;index++){const ring=this.add.circle(x,y,75+index*24,color,0).setStrokeStyle(index===0?5:2,color,.8-index*.12).setDepth(12).setScale(.45);this.time.delayedCall(index*55,()=>this.tweens.add({targets:ring,scale:1.5,alpha:0,duration:this.motion==="fast"?220:520,ease:"Cubic.Out",onComplete:()=>ring.destroy()}));}
    const text=this.add.text(x,y,label,{fontFamily:"Georgia, serif",fontSize:"18px",fontStyle:"bold",color:`#${color.toString(16).padStart(6,"0")}`,stroke:"#09040a",strokeThickness:5}).setOrigin(.5).setDepth(13).setAlpha(0);this.tweens.add({targets:text,alpha:1,y:y-18,duration:120,yoyo:true,hold:this.motion==="fast"?100:280,onComplete:()=>text.destroy()});
  }

  private kingSquare(view:SessionView,color:"w"|"b"):string|null{
    if(view.boardSize!==8)return null;const index=view.board.indexOf(color==="w"?"K":"k");return index<0?null:`${"abcdefgh"[index%8]}${8-Math.floor(index/8)}`;
  }

  private checkPulse(square:string):void{
    const tile=this.squares.get(square);if(!tile)return;const ring=this.add.rectangle(tile.x,tile.y,this.tile*.82,this.tile*.82,0xff294d,0).setStrokeStyle(5,0xff4968,1).setDepth(8);this.tweens.add({targets:ring,scale:1.18,alpha:0,duration:620,ease:"Sine.Out",repeat:this.motion==="full"?1:0,onComplete:()=>ring.destroy()});
  }
}
