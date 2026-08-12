import Phaser from "phaser";
import type { SemanticEvent, SessionView } from "../core/session";

const GLYPHS: Record<string, string> = {
  p:"\u265f", n:"\u265e", b:"\u265d", r:"\u265c", q:"\u265b", k:"\u265a",
  X:"\u25c6", x:"\u25c6",
};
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
  private frame:Phaser.GameObjects.Graphics|null=null;
  private frameMode="";

  constructor() { super("board"); }
  preload():void{}
  create(): void {
    this.drawFrame();const canvas=this.game.canvas;canvas.tabIndex=0;canvas.dataset.pieceKit="war-silhouette-edit-v2";canvas.setAttribute("role","application");canvas.setAttribute("aria-label","Chess board. Use arrow keys to choose a square and Enter to select or move.");canvas.addEventListener("pointerdown",()=>canvas.focus());
    this.input.keyboard?.on("keydown",(event:KeyboardEvent)=>{if(event.key==="ArrowUp")this.moveCursor(0,-1);else if(event.key==="ArrowDown")this.moveCursor(0,1);else if(event.key==="ArrowLeft")this.moveCursor(-1,0);else if(event.key==="ArrowRight")this.moveCursor(1,0);else if(event.key==="Enter"||event.key===" ")this.chooseSquare(this.keyboardSquare);else return;event.preventDefault();});
    this.input.gamepad?.on("down",(_pad:Phaser.Input.Gamepad.Gamepad,_button:Phaser.Input.Gamepad.Button,index:number)=>{if(index===0)this.chooseSquare(this.keyboardSquare);else if(index===12)this.moveCursor(0,-1);else if(index===13)this.moveCursor(0,1);else if(index===14)this.moveCursor(-1,0);else if(index===15)this.moveCursor(1,0);});
    this.ready=true;canvas.dataset.ready="true";if(this.view){this.renderPosition();if(this.animationsPending===0)canvas.dataset.sequence=String(this.view.sequence);}
  }

  bind(handler: (from: string | null, to: string) => void): void { this.moveHandler = handler; }
  setMotion(value: "full" | "fast" | "low-vfx" | "reduced"): void { this.motion = value;if(this.game)this.game.canvas.dataset.motion=value;if(this.ready&&this.view)this.renderPosition(); }

  setView(view: SessionView): void {
    this.view = view;this.size=view.boardSize||8;this.tile=this.size===14?44:TILE;this.left=(800-this.size*this.tile)/2;this.top=70;if(this.size===14)this.keyboardSquare="d1";this.selected = null;if(this.ready)this.renderPosition();
  }

  private drawFrame(): void {
    const mode=document.querySelector<HTMLElement>(".game")?.dataset.mode??"battle";if(this.frame&&this.frameMode===mode)return;this.frame?.destroy();this.frameMode=mode;const frames:Record<string,{outer:number;upper:number;lower:number;edge:number;glow:number}>={battle:{outer:0x090d11,upper:0x38434a,lower:0x080c0f,edge:0xb8904f,glow:0x78dff0},"joker-classic":{outer:0x1b0d14,upper:0x6a4b3a,lower:0x160910,edge:0xd2ae68,glow:0xb84d72},"crown-run":{outer:0x130f1c,upper:0x5a4c70,lower:0x120d1d,edge:0xd4b65e,glow:0x9d82ea},"regicide-eternal":{outer:0x080d0f,upper:0x34484a,lower:0x06090a,edge:0xb49a57,glow:0x62a5aa}},frame=frames[mode]??frames.battle,graphics=this.frame=this.add.graphics().setDepth(0);this.game.canvas.dataset.material=mode;
    graphics.fillStyle(0x000000,.58).fillRoundedRect(42,42,716,714,20);
    graphics.fillStyle(frame.outer,1).fillRoundedRect(49,34,702,704,18);
    graphics.fillGradientStyle(frame.upper,frame.upper,frame.lower,frame.lower,1).fillRoundedRect(55,40,690,692,15);
    graphics.lineStyle(5,0x090c0f,1).strokeRoundedRect(55,40,690,692,15);
    graphics.lineStyle(2,frame.edge,.72).strokeRoundedRect(62,47,676,678,10);
    graphics.lineStyle(2,frame.glow,.15).strokeRoundedRect(72,59,656,656,5);
    graphics.fillStyle(0x050709,.75).fillRect(68,718,664,11).fillRect(76,729,648,9);
    for(const [x,y] of [[67,53],[733,53],[67,719],[733,719]] as const){graphics.fillStyle(frame.outer,1).fillCircle(x,y,9);graphics.fillStyle(frame.edge,.7).fillCircle(x,y,3);}
    for(let index=0;index<8;index++){const x=100+index*86;graphics.fillStyle(frame.edge,.32).fillCircle(x,54,2).fillCircle(x,718,2);}
    if(mode==="joker-classic")graphics.lineStyle(2,frame.glow,.35).strokeEllipse(400,386,668,668);
    if(mode==="crown-run")graphics.lineStyle(2,frame.edge,.38).lineBetween(95,44,170,70).lineBetween(630,710,707,734);
    if(mode==="regicide-eternal")for(const x of [92,118,682,708])graphics.fillStyle(frame.edge,.2).fillRect(x,48,3,666);
  }

  private renderPosition(): void {
    for (const object of this.boardObjects) object.destroy();
    this.boardObjects.clear(); this.squares.clear(); this.pieces.clear();
    if (!this.view) return;this.drawFrame();
    const legal = new Set(this.view.legalMoves.map((move) => `${move.from ?? "drop"}:${move.to}`)),palette=this.boardPalette(),effects=this.view.mode==="joker-classic"?(this.view.modeState.effects as any):null;
    if(effects)this.game.canvas.dataset.classicEffects=`${effects.webs?.length??0}:${effects.flowers?.length??0}:${effects.tentacles?.length??0}`;else delete this.game.canvas.dataset.classicEffects;
    const files="abcdefghijklmn",blocked=new Set(this.view.blockedSquares);
    for (let index = 0; index < this.size*this.size; index++) {
      const r = Math.floor(index / this.size), c = index % this.size, square = `${files[c]}${this.size-r}`;
      if(blocked.has(index))continue;
      const light = (r + c) % 2 === 0;
      const tile = this.track(this.add.rectangle(this.left + c*this.tile + this.tile/2, this.top + r*this.tile + this.tile/2, this.tile-1, this.tile-1, light ? palette.light : palette.dark, 1)
        .setStrokeStyle(1, light ? palette.lightEdge : palette.darkEdge, .62).setInteractive({ useHandCursor: true }));
      tile.on("pointerover", () => tile.setFillStyle(light ? palette.lightHover : palette.darkHover));
      tile.on("pointerout", () => this.paintSquare(square, tile, light, legal));
      tile.on("pointerdown", () => {this.keyboardSquare=square;this.chooseSquare(square);});
      this.squares.set(square, tile);
      const bevel=this.track(this.add.graphics().setDepth(1));bevel.lineStyle(1,0xffffff,light?.11:.055).lineBetween(this.left+c*this.tile+1,this.top+r*this.tile+1,this.left+(c+1)*this.tile-2,this.top+r*this.tile+1).lineBetween(this.left+c*this.tile+1,this.top+r*this.tile+1,this.left+c*this.tile+1,this.top+(r+1)*this.tile-2);bevel.lineStyle(1,0x000000,.24).lineBetween(this.left+c*this.tile+1,this.top+(r+1)*this.tile-2,this.left+(c+1)*this.tile-2,this.top+(r+1)*this.tile-2).lineBetween(this.left+(c+1)*this.tile-2,this.top+r*this.tile+1,this.left+(c+1)*this.tile-2,this.top+(r+1)*this.tile-2);
      if ((this.size===8&&c===0)||(this.size===14&&c===3)) this.track(this.add.text(this.left + c*this.tile + 3, this.top + r*this.tile + 2, String(this.size-r), { color: light ? "#1a2429" : "#cbd7d9", fontSize: this.size===14?"9px":"12px" }).setDepth(2));
      if ((this.size===8&&r===7)||(this.size===14&&r===13&&!blocked.has(index))) this.track(this.add.text(this.left + c*this.tile + this.tile-11, this.top + r*this.tile + this.tile-14, files[c], { color: light ? "#1a2429" : "#cbd7d9", fontSize: this.size===14?"9px":"12px" }).setDepth(2));
      const piece = this.view.board[index];
      if (piece) this.pieces.set(square, this.makePiece(square, piece));
      if(effects){const badges=[effects.webs?.some((entry:any)=>entry.square===index)?"WEB":"",effects.flowers?.some((entry:any)=>entry.square===index)?"FLR":"",effects.tentacles?.some((entry:any)=>entry.square===index)?"TNT":""].filter(Boolean);if(badges.length)this.track(this.add.text(this.left+(c+1)*this.tile-4,this.top+r*this.tile+4,badges.join("·"),{fontFamily:"Arial, sans-serif",fontSize:`${Math.max(8,this.tile*.11)}px`,fontStyle:"bold",color:"#f7dfad",backgroundColor:"#160d19",padding:{x:3,y:2},stroke:"#5b2747",strokeThickness:1}).setOrigin(1,0).setDepth(7));}
    }
    this.refreshHighlights();
  }

  private track<T extends Phaser.GameObjects.GameObject>(object: T): T { this.boardObjects.add(object); return object; }

  private paintSquare(square: string, tile: Phaser.GameObjects.Rectangle, light: boolean, legal: Set<string>): void {
    const palette=this.boardPalette();
    if (this.selected === square) tile.setFillStyle(0xc79b46);
    else if (this.selected && legal.has(`${this.selected}:${square}`)) tile.setFillStyle(0x718d68);
    else if (this.checkedSquare === square) tile.setFillStyle(0xb52c3f);
    else if (this.lastMove?.to === square) tile.setFillStyle(0x347d8f);
    else if (this.lastMove?.from === square) tile.setFillStyle(0x315461);
    else tile.setFillStyle(light ? palette.light : palette.dark);
  }

  private boardPalette():{light:number;dark:number;lightEdge:number;darkEdge:number;lightHover:number;darkHover:number}{
    const mode=document.querySelector<HTMLElement>(".game")?.dataset.mode??"battle",palettes:Record<string,[number,number,number,number,number,number]>={battle:[0x30454e,0x0d181e,0x66818a,0x20353d,0x42616d,0x19323c],"joker-classic":[0xc5ad81,0x4c3047,0xe2cda6,0x75506b,0xdbc18e,0x67445e],"crown-run":[0xb9a274,0x443750,0xd9c79e,0x655372,0xd1b987,0x5d4a6b],"regicide-eternal":[0x7d8583,0x252e31,0xaab3ae,0x3c4b4f,0x929c98,0x344448]};const [light,dark,lightEdge,darkEdge,lightHover,darkHover]=palettes[mode]??palettes.battle;return{light,dark,lightEdge,darkEdge,lightHover,darkHover};
  }

  private makePiece(square: string, piece: string): Phaser.GameObjects.Container | Phaser.GameObjects.Text {
    const index=(this.size-Number(square.slice(1)))*this.size+"abcdefghijklmn".indexOf(square[0]),r=Math.floor(index/this.size),c=index%this.size,multi=piece.length===2,code=multi?piece[1]:piece,white=!multi&&piece===piece.toUpperCase()&&piece!=="X";
    const x=this.left+c*this.tile+this.tile/2,y=this.top+r*this.tile+this.tile/2,shadow=this.track(this.add.ellipse(x,y+this.tile*.28,this.tile*.68,this.tile*.21,0x000000,.36).setDepth(3));
    if(code.toLowerCase()==="x")return this.track(this.add.text(x,y,GLYPHS[code],{fontFamily:"Georgia, serif",fontSize:`${this.tile*.62}px`,color:"#493d52",stroke:"#c39a61",strokeThickness:2}).setOrigin(.5).setDepth(4).setData("shadow",shadow));
    const mode=document.querySelector<HTMLElement>(".game")?.dataset.mode??"battle",colors=multi?({b:[0x6b8cff,0x21325d],g:[0x69c78b,0x244c35],r:[0xe56b68,0x632a32],y:[0xe1bd58,0x58491f]} as Record<string,[number,number]>)[piece[0]]:this.pieceColors(mode,white);
    const kind=code.toLowerCase(),classScale=({p:.88,n:.98,b:.95,r:.96,q:1.02,k:1} as Record<string,number>)[kind]??1;
    return this.track(this.drawSilhouette(kind,colors).setPosition(x,y-2).setScale(this.tile/80*classScale).setDepth(4).setData("shadow",shadow).setData("kind",kind));
  }

  private pieceColors(mode:string,white:boolean):[number,number]{
    const palettes:Record<string,[[number,number],[number,number]]>={battle:[[0xdffaff,0x168ca8],[0xff7652,0x7b211b]],"joker-classic":[[0xf5e4bc,0x9a6e37],[0xc74661,0x661a31]],"crown-run":[[0xf0d982,0x887028],[0x9f7ae8,0x432b75]],"regicide-eternal":[[0xe6ecec,0x718185],[0x69a2aa,0x24474f]]};
    if(mode==="crown-run"){const house=document.querySelector<HTMLElement>(".game")?.dataset.house??"iron",houses:Record<string,[[number,number],[number,number]]>={iron:[[0xe4ce80,0x665321],[0x8392a3,0x303846]],ash:[[0xffad67,0x7b3522],[0x9b7bd8,0x38275d]],veils:[[0xbca2ff,0x513b88],[0x69d7cf,0x245c62]]};return (houses[house]??houses.iron)[white?0:1];}
    return (palettes[mode]??palettes.battle)[white?0:1];
  }

  private drawSilhouette(kind:string,[light,dark]:[number,number]):Phaser.GameObjects.Container{
    const weapon=this.add.graphics(),body=this.add.graphics(),shine=this.add.graphics(),edge=0x030609;
    weapon.lineStyle(5,dark,.95);body.lineStyle(4,edge,1);body.fillStyle(light,1);shine.lineStyle(2,0xffffff,.35);
    const base=()=>{body.fillRoundedRect(-25,19,50,10,3).strokeRoundedRect(-25,19,50,10,3);body.fillRoundedRect(-20,12,40,9,3).strokeRoundedRect(-20,12,40,9,3);shine.lineBetween(-17,16,15,16);};
    if(kind==="p"){
      weapon.lineBetween(11,-4,29,16);weapon.fillStyle(light,1).fillTriangle(24,9,33,20,27,15);weapon.fillStyle(dark,1).fillCircle(10,-5,4);
      body.fillCircle(0,-17,12).strokeCircle(0,-17,12);body.fillRoundedRect(-7,-7,14,11,3).strokeRoundedRect(-7,-7,14,11,3);body.fillTriangle(-18,14,18,14,8,-2).strokeTriangle(-18,14,18,14,8,-2);body.fillTriangle(-18,14,-8,-2,8,-2).strokeTriangle(-18,14,-8,-2,8,-2);base();shine.arc(-3,-20,6,3.5,5.4);
    }else if(kind==="n"){
      weapon.lineStyle(6,dark,1).lineBetween(-27,-20,25,20).lineBetween(25,-20,-27,20);weapon.lineStyle(2,light,.9).lineBetween(-25,-18,23,18).lineBetween(23,-18,-25,18);
      const horse=[{x:-23,y:20},{x:-14,y:5},{x:-10,y:-7},{x:-16,y:-21},{x:-5,y:-29},{x:7,y:-21},{x:18,y:-8},{x:15,y:4},{x:5,y:12},{x:20,y:20}];body.fillPoints(horse,true).strokePoints(horse,true);base();body.fillStyle(dark,1).fillCircle(7,-12,3);shine.lineBetween(-5,-24,9,-17).lineBetween(9,-17,13,-8);
    }else if(kind==="b"){
      weapon.lineStyle(7,dark,1).lineBetween(-25,24,25,-27);weapon.lineStyle(2,light,.9).lineBetween(-23,22,23,-25);weapon.fillStyle(light,1).fillTriangle(19,-21,30,-34,24,-17);
      body.fillCircle(0,-16,13).strokeCircle(0,-16,13);body.fillTriangle(-17,13,17,13,6,-5).strokeTriangle(-17,13,17,13,6,-5);body.fillTriangle(-17,13,-6,-5,6,-5).strokeTriangle(-17,13,-6,-5,6,-5);base();body.lineStyle(3,dark,1).lineBetween(-6,-25,7,-8);shine.arc(-4,-18,7,3.4,5.2);
    }else if(kind==="r"){
      weapon.fillStyle(dark,1).fillRoundedRect(-35,-6,25,12,3);weapon.fillStyle(light,1).fillRoundedRect(-34,-3,24,5,2);weapon.fillStyle(dark,1).fillCircle(-8,0,9);
      body.fillRect(-20,-24,40,12).strokeRect(-20,-24,40,12);body.fillRect(-17,-13,34,28).strokeRect(-17,-13,34,28);for(const x of [-20,-4,12])body.fillRect(x,-30,8,10).strokeRect(x,-30,8,10);base();shine.lineBetween(-11,-8,-11,10).lineBetween(-5,-20,13,-20);
    }else if(kind==="q"){
      weapon.lineStyle(3,dark,.9).strokeCircle(0,-9,31);weapon.lineStyle(2,light,.75).strokeCircle(0,-9,27);for(const [x,y] of [[-28,-20],[-19,-31],[0,-38],[19,-31],[28,-20]] as const){weapon.fillStyle(light,1).fillCircle(x,y,3);}
      const crown=[{x:-22,y:-18},{x:-17,y:-31},{x:-7,y:-20},{x:0,y:-35},{x:7,y:-20},{x:17,y:-31},{x:22,y:-18},{x:17,y:-8},{x:-17,y:-8}];body.fillPoints(crown,true).strokePoints(crown,true);body.fillTriangle(-18,13,18,13,10,-7).strokeTriangle(-18,13,18,13,10,-7);body.fillTriangle(-18,13,-10,-7,10,-7).strokeTriangle(-18,13,-10,-7,10,-7);base();shine.lineBetween(-13,-14,13,-14);
    }else{
      weapon.lineStyle(7,dark,1).lineBetween(21,-27,-19,24);weapon.lineStyle(2,light,.9).lineBetween(19,-25,-17,22);weapon.fillStyle(light,1).fillTriangle(17,-22,29,-35,22,-18);
      body.fillRect(-4,-37,8,20).strokeRect(-4,-37,8,20);body.fillRect(-12,-31,24,8).strokeRect(-12,-31,24,8);body.fillRoundedRect(-15,-18,30,12,5).strokeRoundedRect(-15,-18,30,12,5);body.fillTriangle(-18,13,18,13,10,-7).strokeTriangle(-18,13,18,13,10,-7);body.fillTriangle(-18,13,-10,-7,10,-7).strokeTriangle(-18,13,-10,-7,10,-7);base();shine.lineBetween(-9,-13,9,-13);
    }
    const glow=this.add.graphics().fillStyle(light,.16).fillCircle(0,0,34);const container=this.add.container(0,0,[glow,weapon,body,shine]);
    return container.setData("glyph",GLYPHS[kind]??"").setData("light",light).setData("dark",dark).setData("weapon",weapon);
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
  private refreshHighlights():void{if(!this.view)return;const files="abcdefghijklmn",legal=new Set(this.view.legalMoves.map((move)=>`${move.from??"drop"}:${move.to}`));this.game.canvas.dataset.cursor=this.keyboardSquare;this.game.canvas.dataset.selected=this.selected??"";for(const [name,tile] of this.squares){const file=files.indexOf(name[0]),rankFromTop=this.size-Number(name.slice(1));this.paintSquare(name,tile,(file+rankFromTop)%2===0,legal);tile.setStrokeStyle(name===this.keyboardSquare?4:1,name===this.keyboardSquare?0xf8dc91:((file+rankFromTop)%2===0?0xd9c9a8:0x6d4d72),name===this.keyboardSquare?1:.5);}}

  play(events: SemanticEvent[], next: SessionView): Promise<void> {
    this.animationsPending++;
    this.playback=this.playback.catch(()=>{}).then(()=>this.animate(events,next)).finally(()=>{this.animationsPending--;if(this.animationsPending===0&&this.game)this.game.canvas.dataset.sequence=String(next.sequence);});
    return this.playback;
  }

  private async animate(events: SemanticEvent[], next: SessionView): Promise<void> {
    const duration = this.motion === "reduced" ? 0 : this.motion === "fast" ? 150 : this.motion === "low-vfx" ? 220 : 360;
    const move = events.find((event): event is Extract<SemanticEvent,{type:"move"}> => event.type === "move");
    if(move)this.lastMove={from:move.from,to:move.to};
    if (move && duration) {
      const piece = this.pieces.get(move.from),victim=this.pieces.get(move.to),captureEvent=events.find((event):event is Extract<SemanticEvent,{type:"capture"}>=>event.type==="capture"),pushEvent=events.find((event):event is Extract<SemanticEvent,{type:"push"}>=>event.type==="push"),capture=Boolean(captureEvent);
      const target = this.squares.get(move.to);
      if (piece && target) {
        const origin=this.squares.get(move.from),kind=move.piece.toLowerCase(),turn=target.x>(origin?.x??target.x)?1:-1,baseX=piece.scaleX,baseY=piece.scaleY;
        if(capture)this.game.canvas.dataset.lastChoreography=kind==="n"?"knight-dive":kind==="r"?"rook-charge":kind==="b"?"bishop-cut":kind==="q"?"queen-command":kind==="k"?"royal-execution":"pawn-surge";
        if(pushEvent)this.game.canvas.dataset.lastChoreography="rook-push";
        if(capture&&this.motion==="full"){
          this.editCut(kind,piece.getData("light") as number|undefined);
          this.afterimage(piece,kind);
          const weapon=piece.getData("weapon") as Phaser.GameObjects.Graphics|undefined;if(weapon)this.tweens.add({targets:weapon,angle:kind==="r"?-12:kind==="n"?26:kind==="q"?18:-20,scale:1.18,duration:78,yoyo:true,ease:"Back.Out"});
          await new Promise<void>((resolve)=>this.tweens.add({targets:piece,x:piece.x-turn*8,angle:kind==="n"?-turn*11:kind==="b"?-turn*7:0,scaleX:baseX*.9,scaleY:baseY*1.06,duration:95,ease:"Cubic.In",onComplete:()=>resolve()}));
        }
        this.tweens.add({targets:piece,angle:kind==="n"?turn*14:kind==="b"?turn*7:kind==="q"?turn*4:0,scaleX:baseX*(kind==="r" ? 1.12 : kind==="p" ? .96 : 1),scaleY:baseY*(kind==="n"?1.1:1),duration:duration*.7,ease:kind==="n"?"Sine.Out":"Cubic.Out"});
        if(pushEvent&&victim){const pushed=this.squares.get(pushEvent.to),victimShadow=victim.getData("shadow") as Phaser.GameObjects.GameObject&{x:number;y:number};if(pushed){this.tweens.add({targets:victim,x:pushed.x,y:pushed.y-2,angle:turn*18,duration:duration*.75,delay:duration*.2,ease:"Back.Out"});this.tweens.add({targets:victimShadow,x:pushed.x,y:pushed.y+this.tile*.28,duration:duration*.75,delay:duration*.2,ease:"Cubic.Out"});}}
        if(capture&&this.motion==="full")this.slashTrail(this.squares.get(move.from)?.x??target.x,this.squares.get(move.from)?.y??target.y,target.x,target.y,kind);
        if(!capture&&this.motion==="full"&&origin)this.moveWake(origin.x,origin.y,target.x,target.y,kind);
        if(kind==="n"&&this.motion==="full"){
          const startX=piece.x,startY=piece.y,controlX=(startX+target.x)/2,controlY=Math.min(startY,target.y)-this.tile*.9,pieceShadow=piece.getData("shadow") as Phaser.GameObjects.GameObject&{x:number;y:number},shadowStartX=pieceShadow.x,shadowStartY=pieceShadow.y;
          await new Promise<void>((resolve)=>this.tweens.addCounter({from:0,to:1,duration,ease:"Cubic.InOut",onUpdate:(tween)=>{const t=tween.getValue()??0,one=1-t;piece.x=one*one*startX+2*one*t*controlX+t*t*target.x;piece.y=one*one*startY+2*one*t*controlY+t*t*target.y;pieceShadow.x=shadowStartX+(target.x-shadowStartX)*t;pieceShadow.y=shadowStartY+(target.y+this.tile*.28-shadowStartY)*t;},onComplete:()=>resolve()}));
        }else await new Promise<void>((resolve) => this.tweens.add({ targets: [piece, piece.getData("shadow")], x: target.x, y: (_target: unknown, _key: string, start: number) => start + (target.y - (this.squares.get(move.from)?.y ?? target.y)), duration, ease: kind==="r"?"Back.In":kind==="q"?"Quart.In":"Cubic.InOut", onComplete: () => resolve() }));
        if(pushEvent){this.impact(target.x,target.y,"r");if(this.motion==="full")this.cameras.main.shake(110,.006);}
        if(!capture&&this.motion==="full")this.landingSeal(target.x,target.y,kind);
        if(capture&&victim){
          this.impact(target.x,target.y,kind);
          const victimKind=captureEvent?.piece.toLowerCase()??"p",victimTurn=victimKind==="n"?62:victimKind==="q"?48:victimKind==="b"?36:22;
          this.tweens.add({targets:victim,alpha:0,angle:turn*victimTurn,x:victim.x+turn*(victimKind==="p"?12:victimKind==="q"?25:18),scaleX:victim.scaleX*(victimKind==="r"?.72:.5),scaleY:victim.scaleY*(victimKind==="r"?.3:victimKind==="q"?.38:.58),duration:this.motion==="fast"?80:165,ease:victimKind==="r"?"Bounce.In":"Back.In"});
          if(this.motion==="full"){this.cameras.main.shake(kind==="q"||kind==="r"?160:105,kind==="q"||kind==="r"?.011:.007);this.cameras.main.flash(42,255,244,218,false);this.cameras.main.zoomTo(1.025,75,Phaser.Math.Easing.Sine.Out,true);this.time.delayedCall(85,()=>this.cameras.main.zoomTo(1,170,Phaser.Math.Easing.Sine.InOut,true));}
          await new Promise<void>((resolve)=>this.time.delayedCall(this.motion==="fast"?24:58,resolve));
        }
      }
    }
    for (const event of events) {
      if (event.type === "capture" || event.type === "explosion") this.burst(event.type === "capture" ? event.at : event.squares[0], event.type === "explosion");
      if (event.type === "check" && this.motion === "full") this.cameras.main.shake(170, .006);
      if(event.type==="card-reward")this.ritualPulse(0xefb94f,"REWARD");
      if(event.type==="joker")this.ritualPulse(0xd961a5,event.id==="maxwell-possession"?"POSSESSED":"JOKER");
      if(event.type==="card-choice")this.ritualPulse(event.action==="discard"?0x7b6878:0x79c994,event.action.toUpperCase());
      if(event.type==="run-choice")this.ritualPulse(event.kind==="purchase"?0x7ac9a0:0xc5a5ff,event.kind==="purchase"?"BOUGHT":"CLAIMED");
      if(event.type==="boss-decree")this.ritualPulse(0xd9b35f,"ROYAL DECREE");
      if(event.type==="upgrade")this.ritualPulse(0x79aeb4,"UPGRADE");
      if(event.type==="parallel")this.ritualPulse(0x8fc5c9,"COURT SEALED");
      if(event.type==="prestige")this.ritualPulse(0xe2c477,"ASCENSION");
      if(event.type==="promotion")this.promotionFlare(event.at,event.piece);
      if(event.type==="game-over"&&event.winner){const defeated=this.kingSquare(next,event.winner==="w"?"b":"w");if(defeated)this.mateFinisher(defeated,move?.piece.toLowerCase()??"k");}
    }
    const check=events.find((event):event is Extract<SemanticEvent,{type:"check"}>=>event.type==="check");
    this.checkedSquare=check?this.kingSquare(next,check.color):null;if(this.checkedSquare)this.game.canvas.dataset.lastCheck=this.motion==="reduced"?"highlight":"pulse";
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

  private moveWake(fromX:number,fromY:number,toX:number,toY:number,kind:string):void{
    const color=kind==="q"?0xff7a9d:kind==="r"?0xff9a4d:kind==="b"?0xb998ff:kind==="n"?0x6beaff:0xffe9b0;
    for(const [width,alpha,duration] of [[9,.1,330],[4,.3,260],[1,.9,180]] as const){const wake=this.add.line(0,0,fromX,fromY,toX,toY,color,alpha).setOrigin(0).setLineWidth(width).setDepth(7);this.tweens.add({targets:wake,alpha:0,duration,ease:"Quad.Out",onComplete:()=>wake.destroy()});}
    const origin=this.add.circle(fromX,fromY,this.tile*.16,color,0).setStrokeStyle(2,color,.65).setDepth(7);this.tweens.add({targets:origin,scale:1.8,alpha:0,duration:260,ease:"Cubic.Out",onComplete:()=>origin.destroy()});
  }

  private landingSeal(x:number,y:number,kind:string):void{
    const color=kind==="q"?0xff7a9d:kind==="r"?0xff9a4d:kind==="b"?0xb998ff:kind==="n"?0x6beaff:0xffe9b0,ring=this.add.circle(x,y,this.tile*.13,color,0).setStrokeStyle(3,color,.82).setDepth(8).setScale(.3),spark=this.add.rectangle(x,y,this.tile*.55,2,color,.72).setDepth(8).setAngle(kind==="b"?-45:kind==="n"?35:0);
    this.tweens.add({targets:ring,scale:1.45,alpha:0,duration:280,ease:"Back.Out",onComplete:()=>ring.destroy()});this.tweens.add({targets:spark,scaleX:1.8,alpha:0,duration:190,ease:"Cubic.Out",onComplete:()=>spark.destroy()});
  }

  private afterimage(piece:Phaser.GameObjects.Container|Phaser.GameObjects.Text,kind:string):void{
    const light=piece.getData("light") as number|undefined,dark=piece.getData("dark") as number|undefined;if(light===undefined||dark===undefined)return;
    const echo=this.drawSilhouette(kind,[light,dark]).setPosition(piece.x,piece.y).setScale(this.tile/80).setDepth(8).setAlpha(.34).setAngle(kind==="n"?-8:0);
    this.tweens.add({targets:echo,alpha:0,scale:kind==="r"?1.18:1.35,duration:260,ease:"Cubic.Out",onComplete:()=>echo.destroy()});
  }

  private editCut(kind:string,light=0xe8c277):void{
    const labels:Record<string,string>={p:"ADVANCE",n:"LEAP",b:"CUT",r:"BREAK",q:"COMMAND",k:"DECREE"},glyph=GLYPHS[kind]??"",color=`#${light.toString(16).padStart(6,"0")}`;
    const veil=this.add.rectangle(400,400,800,800,0x020306,.58).setDepth(18).setAlpha(0),bar=this.add.rectangle(400,400,800,88,0x020306,.86).setDepth(19).setScale(0,1),mark=this.add.text(91,400,glyph,{fontFamily:'"Segoe UI Symbol", "Noto Sans Symbols 2", sans-serif',fontSize:"112px",color,stroke:"#020306",strokeThickness:8}).setOrigin(.5).setDepth(20).setAlpha(0),word=this.add.text(165,400,labels[kind]??"TAKE",{fontFamily:"Arial Black, Impact, sans-serif",fontSize:"43px",fontStyle:"bold",color:"#f6f0e5",stroke:"#020306",strokeThickness:8,letterSpacing:8}).setOrigin(0,.5).setDepth(20).setAlpha(0);
    this.tweens.add({targets:veil,alpha:.42,duration:45,yoyo:true,hold:155,onComplete:()=>veil.destroy()});
    this.tweens.add({targets:bar,scaleX:1,duration:70,ease:"Expo.Out",yoyo:true,hold:115,onComplete:()=>bar.destroy()});
    this.tweens.add({targets:[mark,word],alpha:1,x:"+=18",duration:65,ease:"Cubic.Out",yoyo:true,hold:105,onComplete:(_tween,targets)=>targets.forEach((target:Phaser.GameObjects.GameObject)=>target.destroy())});
  }

  private promotionFlare(square:string,piece:string):void{
    this.game.canvas.dataset.lastPromotion=piece.toLowerCase();if(this.motion==="reduced")return;const tile=this.squares.get(square);if(!tile)return;const duration=this.motion==="fast"?240:520,beam=this.add.rectangle(tile.x,tile.y-55,this.tile*.62,this.tile*2.1,0xffd76a,.24).setDepth(12).setScale(1,0),seal=this.add.circle(tile.x,tile.y,this.tile*.42,0xe7bc57,0).setStrokeStyle(4,0xffe49a,.95).setDepth(13).setScale(.25);this.tweens.add({targets:beam,scaleY:1,alpha:0,duration,ease:"Cubic.Out",onComplete:()=>beam.destroy()});this.tweens.add({targets:seal,scale:1.35,angle:90,alpha:0,duration,ease:"Back.Out",onComplete:()=>seal.destroy()});
  }

  private mateFinisher(square:string,kind:string):void{
    const tile=this.squares.get(square);if(!tile||this.motion==="reduced")return;const color=kind==="r"?0xff8a42:kind==="q"?0xff568d:kind==="n"?0x61e4ff:0xe3be68,duration=this.motion==="fast"?360:900;
    this.game.canvas.dataset.lastFinisher=`${kind==="r"?"rook":kind==="q"?"queen":kind==="n"?"knight":kind==="b"?"bishop":kind==="p"?"pawn":"royal"}-mate`;
    const veil=this.add.rectangle(400,400,800,800,0x010205,.68).setDepth(14).setAlpha(0),beam=this.add.rectangle(tile.x,tile.y-120,this.tile*.72,330,color,.18).setDepth(15).setScale(1,0),seal=this.add.circle(tile.x,tile.y,this.tile*.62,color,0).setStrokeStyle(6,color,.95).setDepth(16).setScale(.2),topBar=this.add.rectangle(400,70,800,140,0x010102,1).setOrigin(.5,0).setDepth(17).setScale(1,0),bottomBar=this.add.rectangle(400,730,800,140,0x010102,1).setOrigin(.5,1).setDepth(17).setScale(1,0),word=this.add.text(400,400,"CHECKMATE",{fontFamily:"Arial Black, Impact, sans-serif",fontSize:"54px",fontStyle:"bold",color:"#fff3d5",stroke:"#050507",strokeThickness:9,letterSpacing:9}).setOrigin(.5).setDepth(18).setAlpha(0).setScale(.82);
    this.tweens.add({targets:veil,alpha:.78,duration:duration*.16,yoyo:true,hold:duration*.58,onComplete:()=>veil.destroy()});this.tweens.add({targets:beam,scaleY:1,duration:duration*.24,ease:"Expo.Out",yoyo:true,hold:duration*.36,onComplete:()=>beam.destroy()});this.tweens.add({targets:seal,scale:1.2,angle:90,alpha:0,duration:duration*.72,ease:"Cubic.Out",onComplete:()=>seal.destroy()});this.tweens.add({targets:[topBar,bottomBar],scaleY:1,duration:duration*.18,ease:"Expo.Out",yoyo:true,hold:duration*.5,onComplete:(_tween,targets)=>targets.forEach((target:Phaser.GameObjects.GameObject)=>target.destroy())});this.tweens.add({targets:word,alpha:1,scale:1,duration:duration*.2,ease:"Back.Out",yoyo:true,hold:duration*.36,onComplete:()=>word.destroy()});
    if(this.motion==="full"){this.cameras.main.zoomTo(1.055,duration*.24,Phaser.Math.Easing.Sine.Out,true);this.cameras.main.shake(180,kind==="r"?.011:.008);this.time.delayedCall(duration*.72,()=>this.cameras.main.zoomTo(1,260,Phaser.Math.Easing.Sine.InOut,true));}
  }
}
