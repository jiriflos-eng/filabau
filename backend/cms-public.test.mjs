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
