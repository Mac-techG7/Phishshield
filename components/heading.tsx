export function Heading({tag,title,desc}:{tag:string;title:string;desc:string}){return <header className="heading"><div className="tag">{tag}</div><h1>{title}</h1><p>{desc}</p></header>}
