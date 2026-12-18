// Exercise only the loopback portal. No sign-ins, applications or messages are sent.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const base="http://localhost:3002";
for(const locale of ["ka","en","ru"]){
 const messages=JSON.parse(await readFile(new URL("../src/messages/"+locale+".json",import.meta.url),"utf8"));
 const response=await fetch(base+"/"+locale+"/login",{redirect:"error"});
 assert.equal(response.status,200);
 const page=(await response.text()).split("<script>")[0];
 for(const key of ["apply","forgot","remember","agreement","show"])assert.ok(page.includes(messages.access[key]),locale+" missing "+key);
 assert.ok(page.includes(">"+messages.access.agreement+"</a>"),"legal notice is a link");
 assert.match(page,/autoComplete="current-password"/i);
 assert.ok(page.includes("privacy-policy"+(locale==="en"?"":"-"+locale)+".html"));
 console.log(locale+" sign-in HTML passed");
}
for(const [route,origin,expected] of [["application",base,400],["recovery",base,400],["other",base,400],["application","https://invalid.example",403]]){
 const response=await fetch(base+"/api/auth/clinic?action="+route,{method:"POST",headers:{origin,"content-type":"application/json"},body:"{}",redirect:"error"});
 assert.equal(response.status,expected,route+" response");
}
console.log("Portal request validation passed");
