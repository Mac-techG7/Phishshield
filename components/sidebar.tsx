"use client";
import Link from "next/link";import {usePathname} from "next/navigation";
const items=[["/","Overview"],["/campaigns","Campaigns"],["/people","People"],["/learn","Learning portal"],["/extension","Browser protection"],["/settings","Settings"]];
export function Sidebar(){const path=usePathname();return <aside className="sidebar"><Link href="/" className="brand"><span className="logo">✓</span>PhishShield</Link><p className="navlabel">WORKSPACE</p>{items.map(([href,label])=><Link key={href} href={href} className={`navlink ${path===href?"active":""}`}>{label}</Link>)}<div className="safe">Safe by design<br/><small>Training never asks for real passwords.</small></div></aside>}
