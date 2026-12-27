import Host from "@/components/game/host";
export default async function Page({params}:{params:Promise<{id:string}>}){return <Host id={(await params).id}/>;}
