import {hostRow,hostPayload,processCommand,json,sameOrigin,failure,createGame} from "@/lib/server";
import {isGuideRole, printGuide} from "@/lib/print-guide";

export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
  try {
    const row=await hostRow(req,(await params).id);
    if(!row)return json({error:"Host link is missing or incorrect. Open your saved secret host link."},401);
    const role=new URL(req.url).searchParams.get("guide");
    if(role===null)return json(hostPayload(row));
    if(!isGuideRole(role))return json({error:"Unknown print guide."},400);
    return json(printGuide(JSON.parse(row.document).config,role));
  }catch(e){return failure(e);}
}
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){try{sameOrigin(req);if(Number(req.headers.get("content-length")||0)>2000000)return json({error:"Game is too large."},413);const row=await hostRow(req,(await params).id);if(!row)return json({error:"Host access required."},401);const raw=await req.text();if(raw.length>2000000)return json({error:"Game is too large."},413);const body=JSON.parse(raw);if(body.command?.type==="COPY")return json(await createGame(JSON.parse(row.document).config),201);return await processCommand(row,body);}catch(e){return failure(e);}}
