import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const content=JSON.parse(read('data/content.json'));
function element(){return {style:{},children:[],dataset:{},textContent:'',namespaceURI:'http://www.w3.org/2000/svg',setAttribute(k,v){this[k]=v;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;}};}
test('CMS preview hides removed equipment, restores it, and adds/removes multiline extras safely',()=>{
 const text=element(),item=element(),extra=element();item.querySelector=()=>text;item.classList={toggle(k,v){item.empty=v;}};
 const decorations=[element(),element(),element()];decorations.forEach(d=>{d.dataset.decorationSrc='test.webp';d.handlers={};d.addEventListener=(k,v)=>d.handlers[k]=v;});
 let ctx;
 const document={body:element(),documentElement:{},addEventListener(){},createElement:element,createElementNS:element,querySelector:s=>s==='[data-extra-equipment]'?extra:null,querySelectorAll:s=>s==='.studios-page .equip > li'?[item]:s==='[data-decoration-src]'?decorations:[]};
 ctx=vm.createContext({document,window:{},Intl,console,t:k=>k,I18N:{cs:{}},getLang:()=> 'cs',applyI18n(){text.textContent=ctx.t('eq1');},fetch:async()=>({ok:true,json:async()=>({})})});
 vm.runInContext(read('js/cms-content.js')+'\n'+read('js/studios.js'),ctx);ctx.data=structuredClone(content);
 ctx.data.cs.eq1='';ctx.data.cs.studio_equipment_extra='Další vybavení\n<script>text</script>\n\n';
 vm.runInContext('window.cmsPreview(data,"cs")',ctx);
 assert.equal(item.empty,true);assert.equal(extra.children.length,2);assert.equal(extra.children[1].children[1].textContent,'<script>text</script>');
 ctx.data.cs.eq1=content.cs.eq1;ctx.data.cs.studio_equipment_extra='';vm.runInContext('window.cmsPreview(data,"cs")',ctx);
 assert.equal(item.empty,false);assert.equal(extra.children.length,0);
 decorations[0].handlers.error();assert.equal(decorations[0].hidden,true);decorations[0].handlers.load();assert.equal(decorations[0].hidden,false);
});
test('all original equipment, photos and editorial data remain available',()=>{
 const old=JSON.parse(read('zaloha/studia-redesign/content.json'));const html=read('studia.html');
 for(const [key,value] of Object.entries(old.cs))assert.equal(content.cs[key],value);
 for(let i=1;i<=28;i++)assert.ok(html.includes('data-i18n="eq'+i+'"'));
 for(const key of ['studia-1','studia-2'])assert.ok(html.includes('data-cms-image="'+key+'"'));
 assert.match(html,/studio_equipment_extra/);assert.match(read('js/cms-admin.js'),/Další vybavení/);
 assert.ok(!read('rezervace.html').includes('cms-public.css'));
});
