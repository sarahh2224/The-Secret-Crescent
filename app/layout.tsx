import type { Metadata } from "next"; import "./style.css";
export const metadata:Metadata={title:"The Secret Crescent | Eid Basket Exchange",description:"A little Eid magic, shared with friends."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}