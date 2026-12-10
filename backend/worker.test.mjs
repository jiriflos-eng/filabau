import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import worker from "./worker.js";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const env={ALLOWED_ORIGIN:"https://jiriflos-eng.github.io",TURNSTILE_HOSTNAME:"jiriflos-eng.github.io",GITHUB_REPOSITORY:"test/filabau",GITHUB_BRANCH:"main",GITHUB_TOKEN:"mock",ADMIN_TOKEN:"a".repeat(48),BOOKING_DATA_KEY:"ab".repeat(32),TURNSTILE_SECRET:"mock"};
const seed={updatedAt:"2026-01-01",minNights:5,season:{startMonth:4,startDay:30,endMonth:10,endDay:31},years:{},history:[],stays:[]};
let stored=structuredClone(seed),sha="old-sha",writes=0,forceConflict=false,displayMode="status",configUnavailable=false,calendarRange={};
const nativeFetch=globalThis.fetch;
globalThis.fetch=async(url,opts={})=>{
  if(String(url).includes("siteverify"))return Response.json({success:true,hostname:env.TURNSTILE_HOSTNAME,action:"booking"});
  if(String(url).includes("/contents/data/config.json")){
    if(configUnavailable)return Response.json({error:"unavailable"},{status:503});
    return Response.json({type:"file",encoding:"base64",content:Buffer.from(JSON.stringify({calendar:{displayMode,...calendarRange}})).toString("base64")});
  }
  assert.match(String(url),/api\.github\.com\/repos\/test\/filabau\/contents\/data\/bookings\.json/);
  if(opts.method==="PUT"){
    const body=JSON.parse(opts.body);
    if(forceConflict){forceConflict=false;sha="external-"+writes;return Response.json({message:"conflict"},{status:409});}
    if(body.sha!==sha)return Response.json({message:"conflict"},{status:409});
    stored=JSON.parse(Buffer.from(body.content,"base64").toString("utf8"));sha="sha-"+ ++writes;
    return Response.json({content:{sha}},{status:200});
  }
  return Response.json({type:"file",encoding:"base64",sha,content:Buffer.from(JSON.stringify(stored)).toString("base64")});
};
const call=(path,method="GET",body,admin=false,override={})=>worker.fetch(new Request("https://worker.example"+path,{method,headers:{Origin:env.ALLOWED_ORIGIN,...(admin?{Authorization:"Bearer "+env.ADMIN_TOKEN}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})}),{...env,...override});
test("GitHub-backed booking lifecycle, authenticated encryption and SHA conflicts",async()=>{
 try{
  assert.equal((await call("/admin")).status,401);
  assert.equal((await call("/calendar")).status,503);
  let r=await (await call("/admin","GET",undefined,true)).json();
  assert.equal(r.data,null);
  const initialized=await call("/admin","PUT",{revision:r.revision,data:seed},true);assert.equal(initialized.status,200);
  assert.ok(stored.privateData.ciphertext);
  const year=new Date().getUTCFullYear()+1;
  const p={requestId:"FB-test-1234567890",channel:"email",name:"Soukromý host",email:"guest@example.invalid",phone:"+420 123",message:"Private message",token:"captcha",stays:[{studio:"filemon",arrival:year+"-07-01",departure:year+"-07-06"},{studio:"baucis",arrival:year+"-07-01",departure:year+"-07-06"}]};
  forceConflict=true;
  const saved=await call("/pending","POST",p);assert.equal(saved.status,200);assert.equal((await saved.json()).calendar.stays.length,2);
  assert.ok(stored.stays.every(s=>s.status==="pending"&&s.name===""));
  assert.ok(!JSON.stringify(stored).includes(p.email));assert.ok(!JSON.stringify(stored).includes(p.name));
  const count=writes;assert.equal((await call("/pending","POST",p)).status,200);assert.equal(writes,count);
  assert.equal((await call("/pending","POST",{...p,requestId:"FB-test-9876543210"})).status,409);
  const admin=await (await call("/admin","GET",undefined,true)).json();
  assert.equal(admin.data.stays[0].email,p.email);
  assert.equal((await call("/admin","PUT",{revision:"stale",data:admin.data},true)).status,409);
  admin.data.stays[0].status="confirmed";
  assert.equal((await call("/admin","PUT",admin,true)).status,200);
  assert.equal(stored.stays[0].status,"confirmed");
  assert.equal((await call("/calendar","GET",undefined,false,{BOOKING_DATA_KEY:"cd".repeat(32)})).status,503);
  const pub=await (await call("/calendar")).json();assert.ok(!pub.privateData);assert.ok(!pub.stays[0].email);
  assert.equal(pub.displayMode,"status");assert.ok(pub.stays.every(s=>s.name===""));
  displayMode="name";
  const named=await (await call("/calendar")).json();
  assert.equal(named.displayMode,"name");assert.ok(named.stays.every(s=>s.name==="Soukromý"));
  assert.ok(named.stays.some(s=>s.status==="pending"));assert.ok(!JSON.stringify(named).includes(p.email));assert.ok(!JSON.stringify(named).includes(p.name));
  const same=await (await call("/pending","POST",p)).json();assert.equal(same.calendar.displayMode,"name");
  assert.ok(stored.stays.every(s=>s.name===""));
  calendarRange={seasonStart:"08-01",seasonEnd:"09-30",seasonsToShow:2,hidePastDays:true};
  const ranged=await (await call("/calendar")).json();
  assert.equal(ranged.season.startMonth,8);assert.ok(ranged.calendarWindows.every(w=>w.from.endsWith("08-01")||w.year===new Date().getUTCFullYear()));
  assert.equal((await call("/pending","POST",{...p,requestId:"FB-test-outside-12345"})).status,400);
  calendarRange={minNights:7};
  assert.equal((await (await call("/calendar")).json()).minNights,7);
  assert.equal((await call("/pending","POST",{...p,requestId:"FB-test-short-stay-12345"})).status,400);
  calendarRange={};
  displayMode="unexpected";assert.ok((await (await call("/calendar")).json()).stays.every(s=>s.name===""));
  displayMode="name";configUnavailable=true;
  assert.ok((await (await call("/calendar")).json()).stays.every(s=>s.name===""));
 }finally{globalThis.fetch=nativeFetch;}
});

test("CMS publishes season dates without changing other config and rejects stale revisions",async()=>{
 const languages=["cs","en","de","fr","it","es","pl"];
 const files={
  "content.json":Object.fromEntries(languages.map(lang=>[lang,{}])),
  "images.json":{},
  "photos.json":{},
  "config.json":{bookingApi:{url:"https://example.test"},calendar:{displayMode:"name",hidePastDays:false,seasonsToShow:3,seasonStart:"04-20",seasonEnd:"10-15"}}
 };
 let pending=[],writes=0;
 globalThis.fetch=async(url,options)=>{
  const path=new URL(url).pathname.split("/repos/test/filabau")[1];
  if(path==="/git/ref/heads/main")return Response.json({object:{sha:"head"}});
  if(path==="/git/commits/head")return Response.json({tree:{sha:"tree"}});
  if(path.startsWith("/contents/data/")){
   const name=path.split("/").at(-1),content=JSON.stringify(files[name]);
   return Response.json({type:"file",encoding:"base64",sha:content,content:Buffer.from(content).toString("base64")});
  }
  if(path==="/git/trees/tree")return Response.json({tree:[]});
  if(path==="/git/trees"){
   pending=JSON.parse(options.body).tree;
   return Response.json({sha:"next-tree"});
  }
  if(path==="/git/commits")return Response.json({sha:"next-commit"});
  assert.equal(path,"/git/refs/heads/main");
  for(const entry of pending)files[entry.path.split("/").at(-1)]=JSON.parse(entry.content);
  writes++;
  return Response.json({});
 };
 try{
  assert.equal((await call("/cms")).status,401);
  const draft=await (await call("/cms","GET",undefined,true)).json();
  assert.deepEqual(draft.season,{seasonStart:"04-20",seasonEnd:"10-15",minNights:5});
  const payload={...draft,uploads:[]};
  const save=season=>call("/cms","PUT",{...payload,season},true);
  assert.equal((await save({seasonStart:"04-31",seasonEnd:"09-20"})).status,400);
  assert.equal((await save({seasonStart:"10-01",seasonEnd:"09-20"})).status,400);
  assert.equal(writes,0);
  assert.equal((await save({seasonStart:"05-10",seasonEnd:"09-20",minNights:0})).status,400);
  const dates={seasonStart:"05-10",seasonEnd:"09-20",minNights:7};
  const result=await save(dates);
  assert.equal(result.status,200);
  assert.deepEqual((await result.json()).season,dates);
  assert.deepEqual(files["config.json"],{bookingApi:{url:"https://example.test"},calendar:{displayMode:"name",hidePastDays:false,seasonsToShow:3,...dates}});
  assert.equal((await save({seasonStart:"05-11",seasonEnd:"09-20"})).status,409);
  assert.equal(writes,1);
 }finally{globalThis.fetch=nativeFetch;}
});
