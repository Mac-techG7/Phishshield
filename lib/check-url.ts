export type Finding={level:"high"|"medium"|"info";title:string;detail:string};
export function inspectUrl(raw:string){
 let u:URL;try{u=new URL(raw.includes("://")?raw:`https://${raw}`)}catch{return{host:"Unrecognised address",findings:[{level:"high",title:"Address could not be read",detail:"Check the spelling. Do not open a link you cannot identify."} as Finding]};}
 const host=u.hostname.toLowerCase(),findings:Finding[]=[];
 if(u.protocol!=="https:")findings.push({level:"medium",title:"Connection is not encrypted",detail:"This address does not use HTTPS. Be careful before sharing information."});
 if(u.username||u.password)findings.push({level:"high",title:"Unexpected sign-in details in address",detail:"Text before the host can be used to disguise the real destination."});
 if(host.split(".").some(p=>p.startsWith("xn--")))findings.push({level:"high",title:"Unusual character encoding",detail:"Special character encoding can disguise look-alike domain names."});
 if(/^\d{1,3}(\.\d{1,3}){3}$/.test(host))findings.push({level:"medium",title:"Numeric host address",detail:"Verify this destination independently before trusting it."});
 const words=["verify","urgent","suspended","password","gift","prize","wallet","login","claim"].filter(w=>(u.pathname+" "+u.search).toLowerCase().includes(w));
 if(words.length)findings.push({level:"medium",title:"Account or pressure wording",detail:`The address includes ${words.slice(0,3).join(", ")}. Check whether the message is rushing you.`});
 if(!findings.length)findings.push({level:"info",title:"No obvious warning signs found",detail:"This quick check cannot prove a website is safe. Confirm the sender independently."});
 return{host,findings};
}
