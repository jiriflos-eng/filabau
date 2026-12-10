"use strict";
const $=id=>document.getElementById(id);
const ALBUMS={unas:"U nás",pobliz:"Poblíž",opodal:"Opodál",ruzne:"Různé",filemon:"Studio Filemon",baucis:"Studio Baucis"};
const PRICE_MONTHS={may:"Květen",jun:"Červen",jul:"Červenec",aug:"Srpen",sep:"Září",oct:"Říjen"};
const priceKey=k=>typeof k==="string"&&k.startsWith("price:")&&Object.hasOwn(PRICE_MONTHS,k.slice(6));
const editableKey=k=>k!=="fact_price_value"&&draft&&(priceKey(k)?Object.hasOwn(draft.content.prices||{},k.slice(6)):Object.hasOwn(draft.content.cs,k));
const nodeKey=el=>el.dataset.cmsPrice?"price:"+el.dataset.cmsPrice:el.dataset.i18n||el.dataset.albumTitle||el.dataset.albumLead;
const editorSelector="[data-i18n],[data-album-title],[data-album-lead],[data-cms-price]";
let api="",password="",draft=null,uploads=new Map(),dirty=false,busy=false,selectedKey="",textDirty=false,photoBusy=false,resizePreview=()=>{};
let seasonDirty=false,seasonInputDirty=false;
const clone=x=>JSON.parse(JSON.stringify(x));
const selectOptions=(el,values)=>{el.replaceChildren(...Object.entries(values).map(([v,l])=>new Option(l,v)));};
selectOptions($("cms-album"),ALBUMS);
function status(s){$("cms-state").textContent=s;}
function sync(){
  $("cms-publish").disabled=!dirty||busy||photoBusy||textDirty||seasonInputDirty;
  $("cms-reload").disabled=busy||photoBusy;$("cms-logout").disabled=busy||photoBusy;
  $("cms-add-photo").disabled=busy||photoBusy;$("cms-apply-text").disabled=!selectedKey||busy||!textDirty;
  $("cms-app").setAttribute("aria-busy",String(busy||photoBusy));
  $("cms-texts").inert=busy;
  $("cms-gallery").inert=busy||photoBusy;
  const calendar=$("cms-calendar");if(calendar)calendar.inert=busy;
}
function changed(){dirty=true;status("Nezveřejněné změny. Po dokončení klikněte na Publikovat změny.");sync();}
async function call(method="GET",data){
  const r=await fetch(api+"/cms",{method,headers:{Authorization:"Bearer "+password,Accept:"application/json",...(data?{"Content-Type":"application/json"}:{})},cache:"no-store",credentials:"omit",redirect:"error",...(data?{body:JSON.stringify(data)}:{})});
  let x;try{x=await r.json();}catch(_){throw Error("API nevrátilo platnou odpověď (HTTP "+r.status+").");}
  if(!r.ok)throw Error(x.error||"HTTP "+r.status);return x;
}
async function init(){
  const r=await fetch("data/config.json",{cache:"no-store"});if(!r.ok)throw Error("Konfigurace nedostupná.");
  const c=await r.json();const u=new URL(c.bookingApi?.url);if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash)throw Error("Neplatná adresa API.");api=u.href.replace(/\/+$/,"");
}
function clearDraft(next){closeImage();draft=clone(next);draft.content.layout||={};uploads.clear();dirty=false;textDirty=false;selectedKey="";$("cms-key").value="";$("cms-value").value="";$("cms-value").disabled=true;resetPriceEditor();resizePreview(true);status("Načtena aktuální verze z GitHubu.");loadSeason();sync();}
$("cms-login-form").addEventListener("submit",async e=>{
  e.preventDefault();if(busy)return;busy=true;const button=e.target.querySelector("button");button.disabled=true;$("cms-login-error").textContent="Ověřuji přístup…";
  try{if(!api)await init();password=$("cms-password").value.trim();const data=await call();clearDraft(data);$("cms-password").value="";$("cms-login").hidden=true;$("cms-app").hidden=false;loadPreview();renderGallery();}
  catch(e){password="";$("cms-login-error").textContent="Přihlášení selhalo: "+e.message;}
  finally{busy=false;button.disabled=false;sync();}
});
function confirmDiscard(){return (!dirty&&!textDirty&&!seasonInputDirty)||confirm("Zahodit dosud nepublikované změny?");}
$("cms-reload").onclick=async()=>{if(busy||!confirmDiscard())return;busy=true;sync();try{clearDraft(await call());loadPreview();renderGallery();}catch(e){status(e.message);}finally{busy=false;sync();}};
$("cms-logout").onclick=()=>{if(!confirmDiscard())return;password="";draft=null;uploads.clear();dirty=false;textDirty=false;location.reload();};
window.addEventListener("beforeunload",e=>{if(dirty||textDirty||seasonInputDirty){e.preventDefault();e.returnValue="";}});
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{if(busy)return;document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("on",x===b));$("cms-texts").hidden=b.dataset.tab!=="texts";$("cms-gallery").hidden=b.dataset.tab!=="gallery";$("cms-calendar").hidden=b.dataset.tab!=="calendar";if(b.dataset.tab==="gallery")renderGallery();});
const seasonForm=$("cms-season-form");
function loadSeason(){
  if(!seasonForm)return;
  seasonDirty=false;seasonInputDirty=false;
  seasonForm.hidden=!draft.season;
  $("cms-season-note").textContent=draft.season?"":"Nastavení sezóny zatím není v publikačním API dostupné.";
  if(!draft.season)return;
  for(const [date,key] of [["start","seasonStart"],["end","seasonEnd"]]){
    const [month,day]=draft.season[key].split("-").map(Number);
    $(`cms-season-${date}-month`).value=month;
    $(`cms-season-${date}-day`).value=day;
    updateSeasonDayLimit(date);
  }
  const minimum=$("cms-min-nights");
  minimum.disabled=!Number.isInteger(draft.season.minNights);
  $("cms-min-stay").hidden=minimum.disabled;
  minimum.value=minimum.disabled?"":draft.season.minNights;
}
function updateSeasonDayLimit(date){
  const month=$(`cms-season-${date}-month`);
  const day=$(`cms-season-${date}-day`);
  if(!month.value||!month.validity.valid)return;
  // A recurring season must use dates that exist in every year.
  const maximum=new Date(Date.UTC(2001,month.valueAsNumber,0)).getUTCDate();
  day.max=String(maximum);
  if(day.valueAsNumber>maximum)day.value=maximum;
}
function seasonInput(date){
  const month=$(`cms-season-${date}-month`).valueAsNumber;
  const day=$(`cms-season-${date}-day`).valueAsNumber;
  return String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
}
if(seasonForm){
  seasonForm.oninput=e=>{
    const date=e.target.closest("[data-season-date]")?.dataset.seasonDate;
    if(date&&e.target.id.endsWith("-month"))updateSeasonDayLimit(date);
    seasonInputDirty=true;sync();
  };
  seasonForm.onclick=e=>{
    const button=e.target.closest("button[data-season-step]");
    if(!button||busy)return;
    const input=$(button.getAttribute("aria-controls"));
    const direction=Number(button.dataset.seasonStep);
    const current=Number.isFinite(input.valueAsNumber)?Math.trunc(input.valueAsNumber):0;
    input.value=Math.min(Number(input.max),Math.max(Number(input.min),current+direction));
    input.dispatchEvent(new Event("input",{bubbles:true}));
  };
  seasonForm.onsubmit=e=>{
    e.preventDefault();
    if(busy||!draft?.season)return;
    try{
      const seasonStart=seasonInput("start"),seasonEnd=seasonInput("end");
      bookingCalendarSettings({seasonStart,seasonEnd});
      const minimum=$("cms-min-nights");
      const next={seasonStart,seasonEnd,...(minimum.disabled?{}:{minNights:minimum.valueAsNumber})};
      if(Object.entries(next).some(([key,value])=>draft.season[key]!==value)){
        draft.season=next;seasonDirty=true;changed();
      }
      seasonInputDirty=false;sync();previewApply();
      $("cms-season-note").textContent="Nastavení je připravené. Změny uloží tlačítko Publikovat změny.";
    }catch(_){
      $("cms-season-note").textContent="Zadejte platná data. Začátek sezóny musí předcházet konci.";
    }
  };
}
function discardText(){if(!textDirty)return true;if(!confirm("Zahodit dosud nepoužitou úpravu textu?"))return false;textDirty=false;sync();return true;}
const IMAGE_DEFAULTS={"index-1":{"path":"img/pobliz/05.jpg","alt":"Klidná část ostrova","fit":"cover","position":"50% 50%"},"index-2":{"path":"img/unas/17.jpg","alt":"Santa Barbara - průzračná voda","fit":"cover","position":"50% 50%"},"index-3":{"path":"img/filemon/06.jpg","alt":"Studio Filemon","fit":"cover","position":"50% 50%"},"index-4":{"path":"img/baucis/02.jpg","alt":"Studio Baucis","fit":"cover","position":"50% 50%"},"hero-poster":{"path":"img/hero-poster.jpg","alt":"","fit":"cover","position":"50% 50%"},"studia-1":{"path":"img/filemon/06.jpg","alt":"Studio Filemon","fit":"cover","position":"50% 50%"},"studia-2":{"path":"img/baucis/02.jpg","alt":"Studio Baucis","fit":"cover","position":"50% 50%"},"cenik-1":{"path":"img/filemon/06.jpg","alt":"Studio Filemon","fit":"cover","position":"50% 50%"},"info-1":{"path":"img/unas/02.jpg","alt":"Taverna Maltas","fit":"cover","position":"50% 50%"}};
IMAGE_DEFAULTS["index-5"]={path:"img/unas/10.jpg",alt:"Pláž Santa Barbara s lehátky",fit:"cover",position:"50% 50%"};
IMAGE_DEFAULTS["index-1"]={path:"img/pages/cms-890608a5-2f32-44d5-8c78-a0250ef81e3a.jpg",alt:"Dům Filemon a Baucis",fit:"contain",position:"50% 50%"};
IMAGE_DEFAULTS["index-2"]={path:"img/unas/13.jpg",alt:"Pláž Santa Barbara pod útesem",fit:"cover",position:"50% 50%"};
IMAGE_DEFAULTS["index-3"]={path:"img/filemon/04.jpg",alt:"Terasa studia Filemon",fit:"cover",position:"50% 50%"};
let selectedImage="";
function closeImage(){selectedImage="";$("cms-image-panel").hidden=true;$("cms-text-panel").hidden=false;resizePreview();}
function showImage(k){
 if(!draft.images||!draft.images[k]||busy||photoBusy||!discardText())return;
 resizePreview(true);
 selectedImage=k;$("cms-image-panel").hidden=false;$("cms-text-panel").hidden=true;
 const p=draft.images[k];$("cms-image-preview").src=uploads.has(p.path)?"data:image/jpeg;base64,"+uploads.get(p.path):p.path;
 $("cms-image-alt").value=p.alt;$("cms-image-fit").value=p.fit;$("cms-image-position").value=p.position;
 const choices=[...new Set([p.path,...Object.values(draft.images).map(x=>x.path),...Object.values(draft.photos).flat().map(x=>x.path)])];
 $("cms-image-existing").replaceChildren(...choices.map(path=>new Option(path,path)));$("cms-image-existing").value=p.path;
}
function updateImage(patch){if(!selectedImage||busy||photoBusy)return;Object.assign(draft.images[selectedImage],patch);pruneUploads();changed();previewApply();showImage(selectedImage);}
$("cms-image-existing").onchange=e=>updateImage({path:e.target.value});
$("cms-image-alt").onchange=e=>updateImage({alt:e.target.value});
$("cms-image-fit").onchange=e=>updateImage({fit:e.target.value});
$("cms-image-position").onchange=e=>updateImage({position:e.target.value});
$("cms-image-reset").onclick=()=>updateImage(IMAGE_DEFAULTS[selectedImage]);
$("cms-image-back").onclick=closeImage;
$("cms-image-upload").onclick=()=>$("cms-image-file").click();
async function uploadPageImage(file){
 if(!file||!selectedImage||busy||photoBusy)return;
 if(uploads.size>=6){status("Nejvýše 6 nových fotografií na publikaci.");return;}
 const k=selectedImage;photoBusy=true;sync();
 try{const base64=await optimize(file),path="img/pages/cms-"+crypto.randomUUID()+".jpg";uploads.set(path,base64);draft.images[k].path=path;pruneUploads();changed();previewApply();}
 catch(e){status(e.message);}finally{photoBusy=false;sync();if(selectedImage===k)showImage(k);}
}
$("cms-image-file").onchange=e=>{const file=e.target.files[0];e.target.value="";uploadPageImage(file);};
$("cms-image-drop").ondragover=e=>e.preventDefault();
$("cms-image-drop").ondrop=e=>{e.preventDefault();uploadPageImage(e.dataTransfer.files[0]);};
let page=$("cms-page").value;
$("cms-page").onchange=()=>{if(!discardText()){$("cms-page").value=page;return;}page=$("cms-page").value;closeImage();selectedKey="";resizePreview(true);$("cms-value").disabled=true;$("cms-value").value="";resetPriceEditor();sync();loadPreview();};
function loadPreview(){resizePreview=()=>{};$("cms-preview").src=page+"?cms=czech-1";}
function previewApply(){
  const w=$("cms-preview").contentWindow;if(!w||!draft)return;
  try{w.cmsPreview?.(draft.content,"cs",draft.season);if(draft.images)w.cmsPreviewImages?.(draft.images,Object.fromEntries(uploads));resizePreview();}catch(e){console.warn("Preview",e);}
}
function pageKeys(doc){
  const nodes=[...doc.querySelectorAll(editorSelector)];
  return [...new Set(nodes.map(nodeKey).filter(editableKey))];
}
function updateKeys(doc){
  const keys=pageKeys(doc);const current=selectedKey||$("cms-key").value;
  $("cms-key").replaceChildren(new Option("Vyberte text v náhledu",""),...keys.map(k=>new Option(priceKey(k)?PRICE_MONTHS[k.slice(6)]+" · cena za noc":(k==="studio_equipment_extra"?"Další vybavení (jeden řádek = jedna položka)":(draft.content.cs[k]||k).slice(0,75))+" · "+k,k)));
  if(keys.includes(current))$("cms-key").value=current;
}
$("cms-preview").addEventListener("load",async()=>{
  if(!draft)return;
  let w,doc;
  try{w=$("cms-preview").contentWindow;doc=w.document;if(w.cmsContentReady)await w.cmsContentReady;}catch(_){return;}
  if(doc!==$("cms-preview").contentDocument||!draft)return;
  const style=doc.createElement("style");style.textContent=".cms-preview-edit [data-cms-editable]{outline:1px dashed #2f8f96;outline-offset:3px;cursor:text!important}.cms-preview-edit [data-cms-editable]:hover{outline:2px solid #2f8f96;background:rgba(47,143,150,.07)}";style.textContent+=".cms-preview-edit [data-cms-image]{outline:2px dashed #c79a38;outline-offset:-3px;cursor:pointer!important}.cms-preview-edit [data-cms-image]:hover{outline:3px solid #c79a38}";style.textContent+=".cms-resize-handle{position:fixed;z-index:2147483647;width:18px;height:42px;transform:translate(-50%,-50%);border:2px solid #fff;border-radius:999px;background:#123a46;box-shadow:0 2px 8px #0005;cursor:ew-resize;touch-action:none;display:grid;place-items:center;color:#fff;font:700 12px/1 system-ui}.cms-resize-handle[hidden]{display:none!important}.cms-resize-handle::after{content:\"↔\"}.cms-preview-edit [data-cms-width]{cursor:text!important}";doc.head.append(style);
  const resizeHandle=doc.createElement("div");resizeHandle.className="cms-resize-handle";resizeHandle.hidden=true;resizeHandle.setAttribute("role","separator");resizeHandle.setAttribute("aria-orientation","vertical");resizeHandle.setAttribute("aria-label","Táhnutím změnit šířku textu");doc.body.append(resizeHandle);
  let resizing=null;
  const resizeTarget=key=>[...doc.querySelectorAll("[data-cms-editable][data-i18n]")].find(el=>el.dataset.cmsEditable===key&&el.dataset.i18n===key);
  const applyWidth=(el,width)=>{el.dataset.cmsWidth=String(width);el.style.setProperty("width",`min(${width}px, 100%)`,"important");el.style.setProperty("max-width","none","important");};
  const updateResizeHandle=(hide=false)=>{
    const el=selectedKey&&!priceKey(selectedKey)?resizeTarget(selectedKey):null;
    if(hide||!$("cms-edit-mode").checked||!el||["inline","contents"].includes(w.getComputedStyle(el).display)){resizeHandle.hidden=true;return;}
    const width=draft.content.layout?.[selectedKey];if(Number.isInteger(width))applyWidth(el,width);
    const rect=el.getBoundingClientRect();if(!rect.width||!rect.height){resizeHandle.hidden=true;return;}
    resizeHandle.hidden=false;resizeHandle.style.left=rect.right+"px";resizeHandle.style.top=(rect.top+rect.height/2)+"px";resizeHandle.setAttribute("aria-valuenow",String(Math.round(rect.width)));
  };
  resizePreview=updateResizeHandle;
  resizeHandle.addEventListener("pointerdown",e=>{
    if(!selectedKey||priceKey(selectedKey)||busy||!draft||!$("cms-edit-mode").checked)return;
    const el=resizeTarget(selectedKey);if(!el)return;e.preventDefault();e.stopPropagation();
    const rect=el.getBoundingClientRect(),available=el.parentElement?.clientWidth||w.innerWidth;
    resizing={key:selectedKey,el,startX:e.clientX,startWidth:rect.width,lastWidth:Math.round(rect.width),maxWidth:Math.max(120,Math.min(2000,available))};
    resizeHandle.setPointerCapture(e.pointerId);
  });
  resizeHandle.addEventListener("pointermove",e=>{
    if(!resizing)return;e.preventDefault();e.stopPropagation();
    const width=Math.max(120,Math.min(resizing.maxWidth,Math.round(resizing.startWidth+e.clientX-resizing.startX)));
    resizing.lastWidth=width;applyWidth(resizing.el,width);updateResizeHandle();
  });
  const finishResize=()=>{if(!resizing)return;const done=resizing;resizing=null;if(done.lastWidth!==Math.round(done.startWidth)){draft.content.layout||={};draft.content.layout[done.key]=done.lastWidth;changed();}updateResizeHandle();};
  resizeHandle.addEventListener("pointerup",finishResize);resizeHandle.addEventListener("pointercancel",finishResize);
  w.addEventListener("resize",()=>updateResizeHandle());w.addEventListener("scroll",()=>updateResizeHandle(),true);
  const mark=()=>{if(!draft)return;doc.querySelectorAll(editorSelector).forEach(el=>{const k=nodeKey(el);if(editableKey(k)&&!["META","TITLE"].includes(el.tagName))el.dataset.cmsEditable=k;});updateKeys(doc);doc.documentElement.classList.toggle("cms-preview-edit",$("cms-edit-mode").checked);previewApply();};
  mark();
  const observer=new MutationObserver(mutations=>{if(mutations.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&(n.matches?.(".album-block")||n.querySelector?.("[data-album-title]")))))mark();});
  observer.observe(doc.body,{childList:true,subtree:true});
  doc.addEventListener("click",e=>{
    if(e.target.closest(".cms-resize-handle")){e.preventDefault();e.stopImmediatePropagation();return;}
    const image=e.target.closest("[data-cms-image]");if($("cms-edit-mode").checked&&image&&draft.images?.[image.dataset.cmsImage]){e.preventDefault();e.stopImmediatePropagation();showImage(image.dataset.cmsImage);return;}
    const el=e.target.closest("[data-cms-editable]");
    if($("cms-edit-mode").checked&&el){e.preventDefault();e.stopImmediatePropagation();chooseKey(el.dataset.cmsEditable);return;}
    const link=e.target.closest("a");if(link){e.preventDefault();e.stopImmediatePropagation();}
  },true);
});
$("cms-edit-mode").onchange=()=>{$("cms-preview").contentDocument?.documentElement.classList.toggle("cms-preview-edit",$("cms-edit-mode").checked);resizePreview();};
function chooseKey(k){
  if(!editableKey(k))return;
  if(!discardText()){$("cms-key").value=selectedKey;return;}
  closeImage();selectedKey=k;$("cms-key").value=k;loadText();$(priceKey(k)?"cms-price-value":"cms-value").focus();
}
$("cms-key").onchange=()=>{if($("cms-key").value)chooseKey($("cms-key").value);else $("cms-key").value=selectedKey;};

function resetPriceEditor(){
  $("cms-editor-title").textContent="Editor obsahu";
  $("cms-value-label").hidden=false;
  $("cms-price-label").hidden=true;$("cms-price-value").disabled=true;$("cms-price-value").value="";
  $("cms-key-note").textContent="";
}
function loadText(){
  resetPriceEditor();
  const isPrice=priceKey(selectedKey);
  $("cms-value").disabled=!selectedKey||isPrice;
  if(isPrice){
    $("cms-editor-title").textContent="Editor ceny";
    $("cms-value-label").hidden=true;
    $("cms-price-label").hidden=false;$("cms-price-value").disabled=false;
    $("cms-price-value").value=draft.content.prices[selectedKey.slice(6)];
    $("cms-key-note").textContent=PRICE_MONTHS[selectedKey.slice(6)]+" · cena za noc v eurech.";
  }else{
    $("cms-value").value=selectedKey?draft.content.cs[selectedKey]||"":"";
    $("cms-key-note").textContent=selectedKey==="studio_equipment_extra"?"Každý řádek vytvoří jednu další položku. Smazáním řádku ji odeberete.":/^eq\d+$/.test(selectedKey)?"Smazáním textu položku skryjete. Doplněním textu ji obnovíte.":selectedKey?"Klíč: "+selectedKey:"";
  }
  if(selectedKey==="meta_nights_b")$("cms-key-note").textContent="Značka {minNights} doplní minimální počet nocí z kalendáře.";
  if(selectedKey==="season_h2"||selectedKey==="may_note"){
    const marker=selectedKey==="season_h2"?"{seasonDates}":"{seasonStartNote}";
    $("cms-key-note").textContent="Text můžete upravit. Značka "+marker+" doplní termín z kalendáře.";
  }
  textDirty=false;sync();resizePreview();
}
$("cms-value").oninput=()=>{textDirty=true;sync();};
$("cms-price-value").oninput=()=>{textDirty=true;sync();};
$("cms-apply-text").onclick=()=>{
  if(!selectedKey||!textDirty)return;
  if(priceKey(selectedKey)){
    const input=$("cms-price-value"),v=input.valueAsNumber;
    if(!input.value||!input.reportValidity()||!Number.isFinite(v)||v<=0||v>10000||Math.abs(v*100-Math.round(v*100))>1e-7){status("Zadejte platnou cenu v eurech (nejvýše dvě desetinná místa).");return;}
    draft.content.prices[selectedKey.slice(6)]=Math.round(v*100)/100;
  }else draft.content.cs[selectedKey]=$("cms-value").value;
  textDirty=false;changed();previewApply();
};
function element(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function button(label,fn,cls=""){const b=element("button",cls,label);b.type="button";b.onclick=()=>{if(!busy&&!photoBusy)fn();};return b;}
function renderGallery(){
 if(!draft)return;const album=$("cms-album").value,items=draft.photos[album],grid=$("cms-photo-grid");
 $("cms-gallery-count").textContent=items.length+" fotografií · "+items.filter(p=>!p.hidden).length+" viditelných · "+uploads.size+" nových v konceptu";
 grid.replaceChildren();
 items.forEach((p,index)=>{
  const card=element("article","cms-photo"+(p.hidden?" is-hidden":""));card.draggable=true;
  card.ondragstart=e=>{e.dataTransfer.setData("text/plain",String(index));e.dataTransfer.setData("application/x-filabau-photo",album);};
  card.ondragover=e=>{if(e.dataTransfer.types.includes("application/x-filabau-photo"))e.preventDefault();};
  card.ondrop=e=>{if(!e.dataTransfer.types.includes("application/x-filabau-photo"))return;e.preventDefault();e.stopPropagation();if(busy||photoBusy||e.dataTransfer.getData("application/x-filabau-photo")!==album)return;const from=Number(e.dataTransfer.getData("text/plain"));if(Number.isInteger(from)&&from>=0&&from<items.length&&from!==index){items.splice(index,0,items.splice(from,1)[0]);changed();renderGallery();}};
  const image=element("img");image.src=uploads.has(p.path)?"data:image/jpeg;base64,"+uploads.get(p.path):p.path;image.alt=p.caption;image.loading="lazy";card.append(image);
  const body=element("div","cms-photo-body"),meta=element("div","cms-photo-meta",(p.hidden?"Skryto · ":"")+p.path.split("/").pop());body.append(meta);
  const label=element("label","","Popisek fotografie");const input=element("textarea");input.rows=3;input.maxLength=5000;input.value=p.caption;input.placeholder="Popisek fotografie";input.oninput=()=>{p.caption=input.value;changed();};label.append(input);body.append(label);
  const actions=element("div","cms-photo-actions");
  const move=delta=>{const n=index+delta;if(n<0||n>=items.length)return;[items[index],items[n]]=[items[n],items[index]];changed();renderGallery();};
  const up=button("↑",()=>move(-1));up.setAttribute("aria-label","Posunout výše");up.disabled=index===0;
  const down=button("↓",()=>move(1));down.setAttribute("aria-label","Posunout níže");down.disabled=index===items.length-1;
  const hide=button(p.hidden?"Zobrazit":"Skrýt",()=>{p.hidden=!p.hidden;changed();renderGallery();});
  const remove=button("Odebrat",()=>{if(!confirm("Odebrat fotografii z alba? Soubor zůstane na GitHubu."))return;items.splice(index,1);pruneUploads();changed();renderGallery();},"remove");
  const replace=button("Nahradit",()=>{const file=element("input");file.type="file";file.accept="image/jpeg,image/png,image/webp,image/avif";file.onchange=()=>{if(file.files[0])addFiles([file.files[0]],album,index);};file.click();});
  actions.append(up,down,hide,replace,remove);body.append(actions);
  const moveSelect=element("select");moveSelect.append(new Option("Přesunout do alba…",""),...Object.entries(ALBUMS).filter(([k])=>k!==album).map(([k,l])=>new Option(l,k)));moveSelect.onchange=()=>{const dest=moveSelect.value;if(!dest||busy||photoBusy)return;if(draft.photos[dest].some(x=>x.path===p.path)){alert("Tato fotografie již v cílovém albu existuje.");moveSelect.value="";return;}draft.photos[dest].push(items.splice(index,1)[0]);changed();renderGallery();};body.append(moveSelect);card.append(body);grid.append(card);
 });
}
function pruneUploads(){const used=new Set([...Object.values(draft.photos).flat().map(p=>p.path),...Object.values(draft.images||{}).map(p=>p.path)]);for(const k of uploads.keys())if(!used.has(k))uploads.delete(k);}
$("cms-album").onchange=renderGallery;
$("cms-add-photo").onclick=()=>$("cms-files").click();$("cms-drop").onclick=()=>$("cms-files").click();$("cms-drop").onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("cms-files").click();}};
$("cms-files").onchange=e=>{const files=[...e.target.files];e.target.value="";addFiles(files,$("cms-album").value);};
$("cms-drop").ondragover=e=>{e.preventDefault();$("cms-drop").classList.add("drag");};$("cms-drop").ondragleave=()=>$("cms-drop").classList.remove("drag");$("cms-drop").ondrop=e=>{e.preventDefault();$("cms-drop").classList.remove("drag");addFiles([...e.dataTransfer.files],$("cms-album").value);};
async function optimize(file){
 if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)||file.size>25000000)throw Error("Nepodporovaná nebo příliš velká fotografie: "+file.name);
 const src=URL.createObjectURL(file),img=new Image();
 try{img.src=src;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error("Neplatný obrázek.");
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");let max=1600;
  for(let i=0;i<5;i++){const ratio=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   for(const quality of [.82,.72,.62,.52]){const result=canvas.toDataURL("image/jpeg",quality);if(result.startsWith("data:image/jpeg;base64,")&&result.length<560000)return result.split(",")[1];}
   max=Math.round(max*.75);
  }throw Error("Fotografii nelze optimalizovat.");
 }finally{URL.revokeObjectURL(src);}
}
async function addFiles(files,album,replaceIndex){
 if(busy||photoBusy||!draft||!files.length)return;
 if(uploads.size+files.length>6){status("Na jednu publikaci lze připravit nejvýše 6 nových fotografií.");return;}
 photoBusy=true;sync();status("Optimalizuji fotografie…");
 try{
  const prepared=[];for(const file of files){const base64=await optimize(file);const path="img/"+album+"/cms-"+crypto.randomUUID()+".jpg";prepared.push({path,base64});}
  for(const x of prepared){uploads.set(x.path,x.base64);if(replaceIndex!==undefined)draft.photos[album][replaceIndex].path=x.path;else draft.photos[album].push({path:x.path,caption:"",captions:{},hidden:false});}
  pruneUploads();changed();renderGallery();
 }catch(e){status("Fotografie nebyly přidány: "+e.message);}finally{photoBusy=false;sync();}
}
const deploymentStatus=$("cms-deployment-state");
const deploymentRetry=$("cms-deployment-retry");
let deploymentCheck;

async function publicGitBlobSha(path,commit){
  const response=await fetch(path+"?deploy="+encodeURIComponent(commit)+"-"+Date.now(),{
    cache:"no-store",signal:AbortSignal.timeout(8000)
  });
  if(!response.ok)throw Error("Public file unavailable");
  return gitBlobSha(new Uint8Array(await response.arrayBuffer()));
}
async function gitBlobSha(bytes){
  const header=new TextEncoder().encode(`blob ${bytes.length}\0`);
  const blob=new Uint8Array(header.length+bytes.length);
  blob.set(header);blob.set(bytes,header.length);
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-1",blob));
  return Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("");
}
async function checkDeployment(check){
  const commit=check.commit;
  const short=commit.slice(0,7);
  deploymentStatus.hidden=false;
  deploymentRetry.hidden=true;
  deploymentStatus.textContent=`Uloženo na GitHubu (${short}). Čekám na nasazení…`;
  const deadline=Date.now()+120000;
  do{
    try{
      const matches=await Promise.all(check.files.map(async ([path,sha])=>
        (await publicGitBlobSha(path,commit))===await sha
      ));
      if(deploymentCheck!==check)return;
      if(matches.every(Boolean)){
        deploymentStatus.textContent=`Změny jsou vidět na veřejném webu (${short}).`;
        return;
      }
    }catch(_){
      if(deploymentCheck!==check)return;
    }
    await new Promise(resolve=>setTimeout(resolve,5000));
  }while(deploymentCheck===check&&Date.now()<deadline);

  if(deploymentCheck!==check)return;
  deploymentStatus.textContent=`Změny jsou uložené (${short}), nasazení zatím nepotvrzeno.`;
  deploymentRetry.hidden=false;
}
function watchDeployment(result,newPhotos){
  if(!deploymentStatus||!deploymentRetry)return;
  const files=Object.entries(result.revision)
    .filter(([name])=>["content","photos","images","config"].includes(name))
    .map(([name,sha])=>["data/"+name+".json",sha]);
  for(const [path,base64] of newPhotos){
    files.push([path,gitBlobSha(Uint8Array.from(atob(base64),char=>char.charCodeAt(0)))]);
  }
  deploymentCheck={commit:result.commit,files};
  void checkDeployment(deploymentCheck);
}
if(deploymentRetry)deploymentRetry.onclick=()=>void checkDeployment(deploymentCheck);

$("cms-publish").onclick=async()=>{
 if(!dirty||busy||photoBusy||textDirty||seasonInputDirty)return;
 if(!confirm("Publikovat všechny připravené změny textů, cen, galerie a nastavení sezóny na GitHub?"))return;
 busy=true;sync();status("Publikuji změny…");
 try{const result=await call("PUT",{revision:draft.revision,content:draft.content,photos:draft.photos,...(draft.images?{images:draft.images}:{}),...(seasonDirty?{season:draft.season}:{}),uploads:[...uploads].map(([path,base64])=>({path,base64}))});if(!result.published)throw Error("Zápis nebyl potvrzen.");draft.revision=result.revision;if(result.season)draft.season=result.season;loadSeason();dirty=false;watchDeployment(result,uploads);uploads.clear();status("Publikace uložena.");renderGallery();previewApply();}
 catch(e){status("Publikace nebyla potvrzena: "+e.message+" Koncept ponechán.");}
 finally{busy=false;sync();}
};
