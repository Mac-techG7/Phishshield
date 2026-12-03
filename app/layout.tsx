import "./style.css";import {Sidebar} from "@/components/sidebar";
export const metadata={title:"PhishShield | Security awareness",description:"Phishing awareness and simulation platform"};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body><div className="shell"><Sidebar/><main>{children}</main></div></body></html>}
