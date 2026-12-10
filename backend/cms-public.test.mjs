import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../js/cms-content.js',import.meta.url),'utf8');
function context(){
 const range={textContent:''},month={dataset:{cmsPrice:'may'},textContent:''};
 const ctx=vm.createContext({Intl,console,t:k=>k,I18N:{cs:{}},getLang:()=> 'cs',applyI18n(){},window:{},fetch:async()=>({ok:true,json:async()=>({})}),document:{documentElement:{},addEventListener(){},querySelectorAll:s=>s==='[data-cms-price-range]'?[range]:s==='[data-cms-price]'?[month]:[]}});
 vm.runInContext(source,ctx);return {ctx,range,month};
}
test('range and monthly price update together in the CMS preview',()=>{
 const {ctx,range,month}=context();
 vm.runInContext('window.cmsPreview({prices:{may:50,jun:55,jul:60,aug:60,sep:55,oct:50}},"cs")',ctx);
 assert.equal(range.textContent,'50–60 €');assert.equal(month.textContent,'50');
 vm.runInContext('window.cmsPreview({prices:{may:65,jun:65,jul:65,aug:65,sep:65,oct:65}},"cs")',ctx);
 assert.equal(range.textContent,'65 €');assert.equal(month.textContent,'65');
});
test('range uses locale decimals and finite defaults for invalid prices',()=>{
 const {ctx}=context();
 assert.equal(vm.runInContext('cmsPriceRange({prices:{may:50.5,jun:55,jul:60,aug:60,sep:55,oct:50.5}},"de")',ctx),'50,5–60 €');
 assert.equal(vm.runInContext('cmsPriceRange({prices:{may:NaN,jun:Infinity,jul:-1,aug:10001,sep:"50",oct:null}},"cs")',ctx),'45–55 €');
});
test('image frame limits prevent either contain or cover from enlarging source pixels',()=>{
 const {ctx}=context();
 for(const [w,h] of [[748,565],[400,1200],[1600,400]])for(const fit of ['contain','cover']){
  const width=vm.runInContext(`cmsPhotoMaxWidth(${w},${h},"${fit}")`,ctx),height=width/(4/3);
  const scale=fit==='contain'?Math.min(width/w,height/h):Math.max(width/w,height/h);
  assert.ok(scale<=1+1e-10,`${w}x${h} ${fit}`);
 }
});
test('public pages remain Czech for every browser language',()=>{
 const copy=readFileSync(new URL('../js/i18n.js',import.meta.url),'utf8');
 for(const language of ['en-US','de-DE','fr-FR','pl-PL','cs-CZ']){
  const ctx=vm.createContext({navigator:{language,languages:[language]}});
  vm.runInContext(copy,ctx);
  assert.equal(vm.runInContext('getLang()',ctx),'cs');
  assert.equal(vm.runInContext('t("nav_home")',ctx),'Úvod');
  assert.deepEqual(Array.from(vm.runInContext('Object.keys(I18N)',ctx)),['cs']);
 }
});
test('an older CMS language selection cannot switch public preview out of Czech',()=>{
 const {ctx}=context();
 vm.runInContext('window.cmsPreview({cs:{nav_home:"Úvod"},en:{nav_home:"Home"}},"en")',ctx);
 assert.equal(vm.runInContext('t("nav_home")',ctx),'Úvod');
 assert.equal(vm.runInContext('document.documentElement.lang',ctx),'cs');
});
test('home and price copy derive their date formats from the calendar config in public and preview',async()=>{
 const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
 const content=JSON.parse(read('../data/content.json'));
 for(const [calendar,expected] of [
  [{seasonStart:'04-20',seasonEnd:'10-15'},['20. 4. – 15. 10.','od 20. dubna do 15. října','(sezóna od 20. 4.)']],
  [{seasonStart:'05-01',seasonEnd:'09-30'},['1. 5. – 30. 9.','od 1. května do 30. září','(sezóna od 1. 5.)']],
  [{seasonStart:'04-31',seasonEnd:'09-30'},['','v sezóně','']]
 ]){
  const ctx=vm.createContext({
   console:{warn(){}},window:{},document:{documentElement:{},addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]},
   fetch:async path=>({ok:true,json:async()=>path==='data/config.json'?{calendar}:path==='data/content.json'?content:{}})
  });
  vm.runInContext(read('../js/i18n.js'),ctx);
  vm.runInContext(read('../js/calendar-range.js'),ctx);
  vm.runInContext(source,ctx);
  await ctx.window.cmsContentReady;
  const verify=()=>{
   assert.equal(ctx.t('season_range'),expected[0]);
   assert.equal(ctx.t('season_h2'),`Ubytování ${expected[1]}. Ryanair létá z Prahy celou sezónu.`);
   assert.equal(ctx.t('may_note'),expected[2]);
  };
  verify();
  vm.runInContext('window.cmsPreview({cs:{season_h2:"Ubytování {seasonDates}. Ryanair létá z Prahy celou sezónu.",may_note:"{seasonStartNote}"}},"cs")',ctx);
  verify();
  vm.runInContext('window.cmsPreview({cs:{season_h2:"Přijeďte {seasonDates}!",may_note:"Termín {seasonStartNote}"}},"cs")',ctx);
  assert.equal(ctx.t('season_h2'),`Přijeďte ${expected[1]}!`);
  assert.equal(ctx.t('may_note'),`Termín ${expected[2]}`);
  vm.runInContext('window.cmsPreview({cs:{season_h2:"Přijeďte {seasonDates}!",may_note:"{seasonStartNote}"}},"cs",{seasonStart:"06-01",seasonEnd:"09-10"})',ctx);
  assert.equal(ctx.t('season_range'),'1. 6. – 10. 9.');
  assert.equal(ctx.t('season_h2'),'Přijeďte od 1. června do 10. září!');
  assert.equal(ctx.t('may_note'),'(sezóna od 1. 6.)');
  vm.runInContext('window.cmsPreview({cs:{meta_nights_b:"Minimum nocí: {minNights}"}},"cs",{seasonStart:"06-01",seasonEnd:"09-10",minNights:7})',ctx);
  assert.equal(ctx.t('meta_nights_b'),'Minimum nocí: 7');
  assert.match(ctx.t('book_lead',{minNights:7}),/Minimální počet nocí je 7/);
 }
});
test('the public season year rolls over at midnight in Corfu after the configured end',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(readFileSync(new URL('../js/calendar-range.js',import.meta.url),'utf8'),ctx);
 const year=(end,iso)=>vm.runInContext(`bookingSeasonYear({seasonStart:"04-20",seasonEnd:"${end}"},new Date("${iso}"))`,ctx);
 assert.equal(year("10-15","2027-10-15T20:59:59Z"),2027);
 assert.equal(year("10-15","2027-10-15T21:00:00Z"),2028);
 assert.equal(year("10-25","2027-10-15T21:00:00Z"),2027);
 assert.equal(year("10-25","2027-10-25T21:00:00Z"),2028);
});
test('CMS confirms deployment only when public files match the GitHub revisions',async()=>{
 const {createHash,webcrypto}=await import('node:crypto');
 const js=readFileSync(new URL('../js/cms-admin.js',import.meta.url),'utf8');
 const start=js.indexOf('const deploymentStatus=');
 const end=js.indexOf('$("cms-publish").onclick=',start);
 const controls={'cms-deployment-state':{},'cms-deployment-retry':{}};
 const body=Buffer.from('{"calendar":{"seasonStart":"04-21"}}\n');
 const sha=createHash('sha1').update(`blob ${body.length}\0`).update(body).digest('hex');
 let published=false,time=0;
 const ctx=vm.createContext({
  $:id=>controls[id],crypto:webcrypto,TextEncoder,AbortSignal,
  Date:{now:()=>time},setTimeout:resolve=>{time+=120000;resolve();},
  fetch:async url=>{
   assert.match(url,/^data\/config\.json\?deploy=abcd123-/);
   return new Response(published?body:'old version');
  }
 });
 vm.runInContext(js.slice(start,end),ctx);
 const check=vm.runInContext('deploymentCheck={commit:"abcd123",files:[["data/config.json",'+JSON.stringify(sha)+']]};checkDeployment(deploymentCheck)',ctx);
 assert.match(controls['cms-deployment-state'].textContent,/Čekám na nasazení/);
 await check;
 assert.match(controls['cms-deployment-state'].textContent,/nasazení zatím nepotvrzeno/);
 assert.equal(controls['cms-deployment-retry'].hidden,false);
 published=true;
 await vm.runInContext('checkDeployment(deploymentCheck)',ctx);
 assert.match(controls['cms-deployment-state'].textContent,/Změny jsou vidět na veřejném webu/);
 assert.equal(controls['cms-deployment-retry'].hidden,true);
});
