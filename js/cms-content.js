// Public Czech CMS content; bundled Czech copy is the fallback.
let cmsPublicContent = null;
let cmsPreviewLanguage = null;
const cmsOriginalT = t;
let cmsDraftSeasonText = null;
let cmsPublishedSeason = null;
let cmsDraftSeason = null;
let cmsSeasonText = {seasonRange:"",seasonDates:"v sezóně",seasonStartNote:""};
let cmsMinimumNights = 5;
const cmsSeasonKeys = new Set(["season_range","season_h2","may_note"]);

function cmsSeasonLabels(settings) {
  const {startMonth,startDay,endMonth,endDay}=bookingEffectiveSeason(settings);
  const longDate=new Intl.DateTimeFormat("cs-CZ",{day:"numeric",month:"long",timeZone:"UTC"});
  const formatLong=(month,day)=>longDate.format(new Date(Date.UTC(2001,month-1,day)));
  return {
    seasonRange:`${startDay}. ${startMonth}. – ${endDay}. ${endMonth}.`,
    seasonDates:`od ${formatLong(startMonth,startDay)} do ${formatLong(endMonth,endDay)}`,
    seasonStartNote:`(sezóna od ${startDay}. ${startMonth}.)`
  };
}
t = function(key, vars) {
  const lang = cmsPreviewLanguage || getLang();
  let value = cmsPublicContent?.[lang]?.[key] ?? I18N[lang]?.[key] ?? I18N.cs[key] ?? ({fact_beach_value:'650 m',fact_size_value:'23 m²',fact_tavern_value:'80 m',fact_price_value:'45–55 €'})[key];
  if (typeof value !== "string") return cmsOriginalT(key, vars);
  if(key==="meta_nights_b") vars={...vars,minNights:cmsDraftSeason?.minNights??cmsMinimumNights};
  if(cmsSeasonKeys.has(key)) vars={...vars,...(cmsDraftSeasonText||cmsSeasonText)};
  if(vars) for(const [k,v] of Object.entries(vars)) value=value.replaceAll("{"+k+"}",String(v));
  return value;
};
const cmsContentReady = fetch("data/content.json",{cache:"no-store"}).then(r=>{
  if(!r.ok) throw Error("Content unavailable");
  return r.json();
}).then(data=>{if(!cmsPreviewLanguage)cmsPublicContent=data;}).catch(e=>console.warn("CMS content fallback",e));
let cmsImages={},cmsImageUploads={};
const cmsImagesReady=fetch("data/images.json",{cache:"no-store"}).then(r=>r.ok?r.json():{}).then(d=>{cmsImages=d;}).catch(()=>{});
const cmsSeasonReady=typeof bookingCalendarSettings==="function"
  ? fetch("data/config.json",{cache:"no-store"}).then(r=>{
    if(!r.ok) throw Error("Calendar configuration unavailable");
    return r.json();
  }).then(config=>{
    if(!config.calendar?.seasonStart||!config.calendar?.seasonEnd) throw Error("Calendar season unavailable");
    const minimum=config.calendar.minNights;
    if(Number.isInteger(minimum)&&minimum>=1&&minimum<=366)cmsMinimumNights=minimum;
    cmsPublishedSeason=bookingCalendarSettings(config.calendar);
    cmsSeasonText=cmsSeasonLabels(cmsPublishedSeason);
  }).catch(e=>console.warn("CMS season fallback",e))
  : Promise.resolve();
window.cmsContentReady=Promise.all([cmsContentReady,cmsImagesReady,cmsSeasonReady]);
// Keep editorial photographs at or below their source resolution.
function cmsPhotoMaxWidth(width, height, fit, ratio = 4 / 3) {
  return fit === "contain" ? Math.max(width, height * ratio) : Math.min(width, height * ratio);
}
function cmsSizePhoto(el) {
 const frame=el.closest(".cms-photo-frame");
 if(!frame||!el.naturalWidth||!el.naturalHeight)return;
 const fit=el.style.objectFit||"cover";
 const ratio=fit==="contain"?el.naturalWidth/el.naturalHeight:4/3;
 frame.style.aspectRatio=String(ratio);
 const scale=Math.max(1,parseFloat(getComputedStyle(el).getPropertyValue("--cms-photo-scale"))||1);
 frame.style.setProperty("--cms-photo-max",cmsPhotoMaxWidth(el.naturalWidth,el.naturalHeight,fit,ratio)/scale+"px");
}
function cmsApplyImages(){
 document.querySelectorAll("[data-cms-image]").forEach(el=>{
  const p=cmsImages[el.dataset.cmsImage];if(!p)return;
  const src=cmsImageUploads[p.path]?"data:image/jpeg;base64,"+cmsImageUploads[p.path]:p.path;
  const attr=el.tagName==="VIDEO"?"poster":"src";if(el.getAttribute(attr)!==src)el.setAttribute(attr,src);
  if(el.tagName==="IMG")el.alt=p.alt;
  el.style.objectFit=p.fit;el.style.objectPosition=p.position;
  if(el.tagName==="IMG"){
   if(!el.dataset.cmsSizeBound){el.addEventListener("load",()=>cmsSizePhoto(el));el.dataset.cmsSizeBound="true";}
   if(el.complete)cmsSizePhoto(el);
  }
 });
}
window.cmsPreviewImages=(images,uploads)=>{cmsImages=images;cmsImageUploads=uploads;cmsApplyImages();};

function cmsPriceValues(data) {
  const defaults={may:45,jun:50,jul:55,aug:55,sep:50,oct:45};
  return Object.fromEntries(Object.entries(defaults).map(([key,fallback])=>{
    const v=data?.prices?.[key];
    return [key,typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=10000?v:fallback];
  }));
}
function cmsPriceRange(data,lang) {
 const values=Object.values(cmsPriceValues(data));
 const min=Math.min(...values),max=Math.max(...values);
 const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:2});
 return (min===max?fmt.format(min):fmt.format(min)+"–"+fmt.format(max))+" €";
}
function cmsApplyPrices(){
  const prices=cmsPriceValues(cmsPublicContent);
  const fmt=new Intl.NumberFormat(cmsPreviewLanguage||getLang(),{maximumFractionDigits:2});
  document.querySelectorAll("[data-cms-price]").forEach(el=>{
    const value=prices[el.dataset.cmsPrice];
    if(value!==undefined)el.textContent=fmt.format(value);
  });
  document.querySelectorAll("[data-cms-price-range]").forEach(el=>{
    el.textContent=cmsPriceRange(cmsPublicContent,cmsPreviewLanguage||getLang());
  });
}
function cmsApplyLayouts(){
  const layout=cmsPublicContent?.layout||{};
  document.querySelectorAll("[data-i18n]").forEach(el=>{
    const width=layout[el.dataset.i18n];
    if(Number.isInteger(width)&&width>=120&&width<=2000){
      el.dataset.cmsWidth=String(width);
      el.style.setProperty("width",`min(${width}px, 100%)`,"important");
      el.style.setProperty("max-width","none","important");
    }else if(el.hasAttribute("data-cms-width")){
      delete el.dataset.cmsWidth;
      el.style.removeProperty("width");
      el.style.removeProperty("max-width");
    }
  });
}
function cmsApplyContent(){
  applyI18n();
  const season=cmsDraftSeason||cmsPublishedSeason;
  if(season&&typeof fillSeasonYears==="function")fillSeasonYears(bookingSeasonYear(season));
  cmsApplyPrices();
  cmsApplyImages();
  cmsApplyLayouts();
  if(cmsPreviewLanguage) document.documentElement.lang=cmsPreviewLanguage;
  document.querySelectorAll("[data-cms-key]").forEach(el=>{el.textContent=t(el.dataset.cmsKey);});
  document.querySelectorAll("[data-cms-meta]").forEach(el=>{el.content=t(el.dataset.cmsMeta);});
}
window.cmsPreview = function(data,lang,season){
  if(typeof bookingCalendarSettings==="function"){
    cmsDraftSeason=season?{...bookingCalendarSettings(season),minNights:season.minNights}:null;
    cmsDraftSeasonText=cmsDraftSeason?cmsSeasonLabels(cmsDraftSeason):null;
  }
  cmsPublicContent=data;
  cmsPreviewLanguage="cs";
  cmsApplyContent();
  // Gallery titles are built asynchronously; update their existing text nodes.
  document.querySelectorAll("[data-album-title],[data-album-lead]").forEach(el=>{el.textContent=t(el.dataset.albumTitle||el.dataset.albumLead);});
  const navKeys={"index.html":"nav_home","studia.html":"nav_studios","cenik.html":"nav_prices","jak-k-nam.html":"nav_howto","info.html":"nav_info","galerie.html":"nav_gallery","rezervace.html":"nav_book"};
  document.querySelectorAll("[data-nav] a").forEach(a=>{const k=navKeys[a.getAttribute("href")];if(k)a.textContent=t(k);});
};
document.addEventListener("DOMContentLoaded",()=>{window.cmsContentReady.then(cmsApplyContent);});
