import { chooseBotCommand, openSession, type ActorId, type SaveV2 } from "../core/session";

self.addEventListener("message",(event:MessageEvent<{id:string;snapshot:SaveV2;actor:ActorId}>)=>{
  try{const session=openSession(event.data.snapshot);self.postMessage({id:event.data.id,command:chooseBotCommand(session,event.data.actor)});}
  catch{self.postMessage({id:event.data.id,command:null});}
});
