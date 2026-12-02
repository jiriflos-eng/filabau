import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const content=JSON.parse(read('data/content.json'));
const html=read('cenik.html');
function setup(){
 const months=['may','oct','jun','sep','jul','aug'].map(k=>({dataset:{cmsPrice:k},textContent:''}));
 const cards=['may,oct','jun,sep','jul,aug'].map(pair=>({dataset:{seasonMonths:pair},different:false,price:{textContent:''},classList:{toggle(k,v){this.owner.different=v;}},querySelector(){return this.price;}}));
 cards.forEach(c=>c.classList.owner=c);
 const ctx=vm.createContext({Intl,console,t:k=>k,I18N:{cs:{}},getLang:()=> 'cs',applyI18n(){},window:{},fetch:async()=>({ok:true,json:async()=>({})}),document:{documentElement:{},addEventListener(){},querySelectorAll:s=>s==='[data-cms-price]'?months:s==='[data-season-months]'?cards:[]}});
 vm.runInContext(read('js/cms-content.js')+'\n'+read('js/prices.js'),ctx);
 return {ctx,cards,months};
}
test('CMS preview groups equal values and renders unequal monthly values independently',()=>{
 const {ctx,cards,months}=setup();ctx.data=structuredClone(content);
 vm.runInContext('window.cmsPreview(data,"cs")',ctx);
 assert.deepEqual(cards.map(c=>c.price.textContent),['50 €','55 €','60 €']);
 ctx.data.prices.oct=62.5;vm.runInContext('window.cmsPreview(data,"cs")',ctx);
 assert.equal(cards[0].different,true);assert.equal(cards[0].price.textContent,'');
 assert.equal(months.find(m=>m.dataset.cmsPrice==='oct').textContent,'62,5');
 assert.equal(months.find(m=>m.dataset.cmsPrice==='may').textContent,'50');
 ctx.data.prices.may=62.5;vm.runInContext('window.cmsPreview(data,"cs")',ctx);
 assert.equal(cards[0].different,false);assert.equal(cards[0].price.textContent,'62,5 €');
});
test('actual editor apply handler saves new text and month price; server accepts JSON roundtrip',()=>{
 const admin=read('js/cms-admin.js');const handler=admin.slice(admin.indexOf('$("cms-apply-text").onclick='),admin.indexOf('\nfunction element('));
 const controls={'cms-apply-text':{},'cms-price-value':{value:'62.5',valueAsNumber:62.5,reportValidity:()=>true},'cms-value':{value:'Upravená sezóna'}};
 const ctx=vm.createContext({$:k=>controls[k],draft:{content:structuredClone(content)},selectedKey:'price:oct',textDirty:true,priceKey:k=>k.startsWith('price:'),changed(){},previewApply(){},status:assert.fail});
 vm.runInContext(handler,ctx);controls['cms-apply-text'].onclick();assert.equal(ctx.draft.content.prices.oct,62.5);
 ctx.selectedKey='price_season_low';ctx.textDirty=true;controls['cms-apply-text'].onclick();assert.equal(ctx.draft.content.cs.price_season_low,'Upravená sezóna');
 const backend=read('backend/cms.js');const validation=backend.slice(backend.indexOf('function validContent('),backend.indexOf('\nfunction validatePhotos('));
 const common=backend.slice(0,backend.indexOf('\nasync function gh(')).replace(/const out=.*\n/,'').replace(/const fail=.*\n/,'');
 vm.runInContext(common+'\n'+validation,ctx);ctx.old=content;ctx.saved=JSON.parse(JSON.stringify(ctx.draft.content));
 assert.equal(vm.runInContext('validContent(saved,old)',ctx),true);
 assert.equal(ctx.saved.cs.price_season_low,'Upravená sezóna');assert.equal(ctx.saved.prices.may,50);
});
test('page retains editorial keys, all six prices, original terms and booking destination',()=>{
 for(const k of ['price_season_low','price_season_summer','price_season_peak','price_unit','prices_h1','prices_lead','may_note','ac','prices_inc','prices_pay']){
  assert.ok(html.includes('data-i18n="'+k+'"'));assert.equal(typeof content.cs[k],'string');
 }
 for(const k of ['may','jun','jul','aug','sep','oct'])assert.ok(html.includes('data-cms-price="'+k+'"'));
 const original=JSON.parse(read('zaloha/cenik-redesign/content.json'));
 for(const k of Object.keys(original.cs))assert.equal(content.cs[k],original.cs[k]);
 assert.deepEqual(content.prices,original.prices);
 assert.match(html,/class="price-action"><a[^>]+href="rezervace.html"/);
 assert.ok(!html.includes('data-cms-image="cenik-1"'));
});
