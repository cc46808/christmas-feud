import type { Metadata } from "next";
import "./globals.css";
import "./board.css";
import "./round-award.css";
import "./host.css";
import "./my-games.css";
import "./game-guide.css";
export const metadata:Metadata={title:"Christmas Feud · The Holiday Edition",description:"Your family’s Christmas game show. Prepare questions, host from your phone, and light up the TV board.",referrer:"no-referrer",icons:{icon:"/favicon.svg",shortcut:"/favicon.svg"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
