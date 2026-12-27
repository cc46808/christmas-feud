import GameGuide from "@/components/game/game-guide";
import { isGuideRole } from "@/lib/print-guide";

export default async function Page({params}:{params:Promise<{id:string;role:string}>}) {
  const {id,role}=await params;
  if (!isGuideRole(role)) return <main className="join-screen">Choose a guide from the Prepare tab.</main>;
  return <GameGuide id={id} role={role}/>;
}
