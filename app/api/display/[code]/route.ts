import {codeRow,displayPayload,json,failure} from "@/lib/server";
export async function GET(_req:Request,{params}:{params:Promise<{code:string}>}){try{const row=await codeRow((await params).code);return row?json(displayPayload(row)):json({error:"TV code not found. Check the code on your host screen."},404);}catch(e){return failure(e);}}
