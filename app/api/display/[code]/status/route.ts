import {z} from "zod";
import {codeRow,db,json,sameOrigin,failure} from "@/lib/server";
const schema=z.object({sessionId:z.string().uuid(),renderedRevision:z.number().int().min(0),audioEnabled:z.boolean(),muted:z.boolean(),volume:z.number().min(0).max(1),awake:z.enum(["active","off","released","unsupported"]),visible:z.boolean(),fullscreen:z.boolean()});
export async function POST(req:Request,{params}:{params:Promise<{code:string}>}){try{sameOrigin(req);const row=await codeRow((await params).code);if(!row)return json({error:"Invalid display code."},404);const raw=await req.text();if(raw.length>2000)return json({error:"Status report too large."},413);const report=schema.parse(JSON.parse(raw));const now=Date.now();
 await db().prepare("DELETE FROM displays WHERE game_id = ? AND last_seen < ?").bind(row.id,now-3600000).run();
 await db().prepare("INSERT INTO displays (game_id, session_id, report, last_seen) SELECT ?, ?, ?, ? WHERE (SELECT count(*) FROM displays WHERE game_id = ?) < 8 OR EXISTS (SELECT 1 FROM displays WHERE game_id = ? AND session_id = ?) ON CONFLICT(game_id, session_id) DO UPDATE SET report = excluded.report, last_seen = excluded.last_seen").bind(row.id,report.sessionId,JSON.stringify(report),now,row.id,row.id,report.sessionId).run();
 return json({ok:true});
 }catch(e){return failure(e)}}
