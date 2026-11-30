import { chooseBotCommand, openSession, type ActorId, type SaveV2 } from "../core/session";

self.addEventListener("message",(event:MessageEvent<{id:string;snapshot:SaveV2;actor?:ActorId;elo?:number;operation?:"bot"|"idle-parallel"}>)=>{
  try{
    const session=openSession(event.data.snapshot);
    if(event.data.operation==="idle-parallel"){
      const result=session.submit("system",event.data.id,session.view("public").sequence,{type:"idle-parallel"});self.postMessage({id:event.data.id,result,snapshot:result.accepted?session.snapshot():null});return;
    }
    self.postMessage({id:event.data.id,command:chooseBotCommand(session,event.data.actor!,event.data.elo)});
  }catch{self.postMessage({id:event.data.id,command:null,result:null,snapshot:null});}
});
