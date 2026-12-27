import {createGame,json,sameOrigin,failure} from "@/lib/server";
export async function POST(req:Request){try{sameOrigin(req);return json(await createGame(),201);}catch(e){return failure(e);}}
