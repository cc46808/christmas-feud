import {env} from "cloudflare:workers";
import {hostRow,json,sameOrigin,failure} from "@/lib/server";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){try{sameOrigin(req);const {id}=await params;const row=await hostRow(req,id);if(!row)return json({error:"Host access required."},401);if(!env.BUCKET)throw Error("Audio storage unavailable.");
 if(Number(req.headers.get("content-length")||0)>10500000)return json({error:"Use an audio clip under 10 MB."},413);
 const form=await req.formData();const file=form.get("file");if(!(file instanceof File)||file.size>10000000||file.size===0)throw Error("Choose an audio file under 10 MB.");
 const bytes=new Uint8Array(await file.arrayBuffer());const ascii=(a:number,b:number)=>String.fromCharCode(...bytes.slice(a,b));
 const wav=ascii(0,4)==="RIFF"&&ascii(8,12)==="WAVE";const ogg=ascii(0,4)==="OggS";const mp3=ascii(0,3)==="ID3"||(bytes[0]===255&&(bytes[1]&224)===224);
 if(!wav&&!ogg&&!mp3)throw Error("Choose an MP3, WAV, or OGG audio file.");
 const key=id+"/"+crypto.randomUUID();await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:wav?"audio/wav":ogg?"audio/ogg":"audio/mpeg"}});return json({key});
 }catch(e){return failure(e);}}
