// Decorative line icons only; editorial copy remains in data/content.json.
const studioIconPaths={
 wifi:'M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-3 8 0M12 20h.01',
 car:'M3 16v-6l3-6h12l3 6v6ZM3 10h18M6 16v3M18 16v3M6 13h2M16 13h2',
 shower:'M5 22V6q0-5 5-4l4 2M10 8l6-6M11 11l1 2M15 10l1 2M18 9l1 2M14 16l1 2M18 15l1 2',
 smoke:'M3 15h18v4H3ZM17 15v4M15 10q-4-3 0-5M20 11q-5-3-1-8M2 2l20 20',
 snow:'M12 2v20M3 7l18 10M3 17L21 7M9 4l3 3 3-3M9 20l3-3 3 3',
 bed:'M3 20V7M21 20V7M3 16h18M3 10h18v6M6 10V6h5v4M13 10V6h5v4',
 linen:'M3 8l9-4 9 4-9 4ZM3 12l9 4 9-4M3 16l9 4 9-4',
 lamp:'M7 3h10l3 9H4ZM12 12v8M7 21h10',
 wardrobe:'M4 3h16v19H4ZM12 3v19M9 11v3M15 11v3',
 mirror:'M8 3h8v9H8ZM12 12v4M4 17h16M6 17v5M18 17v5',
 microwave:'M2 5h20v14H2ZM5 8h11v8H5ZM19 9h.01M19 14h.01',
 fridge:'M6 2h12v20H6ZM6 9h12M9 5v2M9 12v4',
 kettle:'M6 7h10l2 12H4ZM8 4h6M16 8q8-1 5 7h-3M4 10L1 8',
 dryer:'M4 5h12v8H4a4 4 0 0 1 0-8ZM16 7h5v4h-5M8 13l3 9h4l-3-9',
 coffee:'M5 3h14v4H5ZM7 7v5h10V7M6 13h11v7H6ZM17 14h3v4h-3M4 22h17',
 hob:'M3 4h18v16H3ZM9 8a3 3 0 1 0 0 6a3 3 0 1 0 0-6M17 8h.01M17 14h.01',
 plates:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10',
 cutlery:'M4 2v7q3 4 6 0V2M7 2v20M18 2v20M18 2q-6 7 0 10',
 glass:'M7 2h10v6q0 6-5 6t-5-6ZM12 14v7M8 22h8',
 bottle:'M8 2h4v5l3 4v11H5V11l3-4ZM5 14h10M18 8h4v14h-4ZM19 5h2',
 paper:'M5 4h13q5 0 5 5t-5 5H7V9q0-5-2-5ZM5 4q-4 0-4 5t4 5M7 14v8h11v-8',
 soap:'M6 9h12v13H6ZM10 9V5h4v4M12 5V2h7M19 2v3',
 moon:'M19 16A9 9 0 0 1 8 3a9 9 0 1 0 11 13ZM17 3v6M14 6h6',
 clock:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 6v7l4 2',
 hanger:'M10 5q0-4 4-2t-1 5v2l9 8H2l11-8',
 lounger:'M3 3l5 11h13M8 14l-3 7M18 14l3 7M5 7h5l5 7',
 awning:'M3 3h18l2 6H1ZM3 9v13M21 9v13M6 3l-1 6M12 3v6M18 3l1 6',
 bug:'M8 9h8v9q-4 6-8 0ZM8 12H3M16 12h5M8 16H2M16 16h6M9 9V5h6v4M9 5L6 2M15 5l3-3',
 broom:'M15 2L9 14M6 12l7 3-4 7H2ZM6 15l-2 5',
 book:'M12 5Q6 1 2 4v16q5-3 10 0q5-3 10 0V4q-5-3-10 1ZM12 5v15',
 torch:'M6 2h12l-3 7v13H9V9ZM9 9h6M9 13h6',
 scale:'M3 5h18v17H3ZM8 5V2h8v3M8 9h8v5H8ZM12 12l2-2',
 check:'M4 12l5 5L20 6'
};
function studioIcon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('class','studio-icon');svg.setAttribute('aria-hidden','true');
 const use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href','#studio-'+name);svg.append(use);return svg;
}
const iconSheet=document.createElementNS('http://www.w3.org/2000/svg','svg');
iconSheet.setAttribute('aria-hidden','true');iconSheet.style.display='none';
for(const [name,path] of Object.entries(studioIconPaths)){
 const symbol=document.createElementNS(iconSheet.namespaceURI,'symbol');symbol.id='studio-'+name;symbol.setAttribute('viewBox','0 0 24 24');
 const line=document.createElementNS(iconSheet.namespaceURI,'path');line.setAttribute('d',path);symbol.append(line);iconSheet.append(symbol);
}
document.body.append(iconSheet);
const applyStudioContent=cmsApplyContent;
cmsApplyContent=function(){
 applyStudioContent();
 document.querySelectorAll('.studios-page .equip > li').forEach(li=>{
  const text=li.querySelector('[data-i18n]');if(text)li.classList.toggle('equipment-empty',!text.textContent.trim());
 });
 const list=document.querySelector('[data-extra-equipment]');
 if(list){list.replaceChildren();const lines=(cmsPublicContent?.cs?.studio_equipment_extra||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  for(const text of lines){const li=document.createElement('li'),span=document.createElement('span');span.textContent=text;li.append(studioIcon('check'),span);list.append(li);}
 }
};
document.querySelectorAll('[data-decoration-src]').forEach(img=>{
 img.addEventListener('load',()=>{img.hidden=false;});
 img.addEventListener('error',()=>{img.hidden=true;});
 img.src=img.dataset.decorationSrc;
});
