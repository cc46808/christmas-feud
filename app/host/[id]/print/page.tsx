import PrintBackup from "@/components/game/print-backup";
export default async function Page({params}:{params:Promise<{id:string}>}){return <PrintBackup id={(await params).id}/>;}
