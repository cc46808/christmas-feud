import {hostRow,db,json,sameOrigin,failure,type Row} from "@/lib/server";
import {draftSchema} from "@/lib/recovery";
import {upgradeTimerConfig} from "@/lib/game";
function packet(row:Row){return{
 savedConfig:upgradeTimerConfig(JSON.parse(row.document).config),
 config:row.draft_document?upgradeTimerConfig(JSON.parse(row.draft_document)):null,
 revision:row.draft_revision,configRevision:row.config_revision,updatedAt:row.draft_updated_at};}
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){try{const row=await hostRow(req,(await params).id);return row?json(packet(row)):json({error:"Host access required."},401);}catch(e){return failure(e)}}
export async function PUT(req:Request,{params}:{params:Promise<{id:string}>}){try{sameOrigin(req);const row=await hostRow(req,(await params).id);if(!row)return json({error:"Host access required."},401);const raw=await req.text();if(raw.length>2000000)return json({error:"Draft is too large."},413);const body=JSON.parse(raw);const config=upgradeTimerConfig(draftSchema.parse(body.config));if(!Number.isInteger(body.revision)||!Number.isInteger(body.configRevision))throw Error("Invalid draft revision.");
 const now=Date.now();const result=await db().prepare("UPDATE games SET draft_document = ?, draft_revision = draft_revision + 1, draft_updated_at = ? WHERE id = ? AND draft_revision = ? AND config_revision = ? AND json_extract(document, '$.state.mode') = 'lobby'").bind(JSON.stringify(config),now,row.id,body.revision,body.configRevision).run();
 if(result.meta.changes!==1){const latest=await hostRow(req,row.id);return json({error:"This draft changed elsewhere, or gameplay has started. Review the current game before saving.",draft:latest?packet(latest):null},409);}
 return json({config,revision:body.revision+1,configRevision:body.configRevision,updatedAt:now});
 }catch(e){return failure(e)}}
