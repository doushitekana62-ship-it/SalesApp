/* SalesApp UI layer — Figma design implementation.
   Progressive enhancement only: never replaces data logic, keeps every legacy id,
   data-page/data-* hook and event handler owned by salesapp-v2.js and the modules. */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* ---------- Icons (Lucide, ISC licence) ---------- */
const I={
 dashboard:'<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
 inquiry:'<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
 users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
 calendar:'<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
 clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
 chart:'<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
 bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
 shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>',
 account:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
 help:'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
 package:'<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
 file:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
 plus:'<path d="M5 12h14"/><path d="M12 5v14"/>',
 search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
 chevronRight:'<path d="m9 18 6-6-6-6"/>',
 chevronDown:'<path d="m6 9 6 6 6-6"/>',
 x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
 logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
 refresh:'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
 check:'<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
 xcircle:'<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
 alert:'<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
 sparkles:'<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
 globe:'<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
 command:'<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>',
 car:'<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
 arrowUpRight:'<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
 settings:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
 flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
 pin:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
 download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
 send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
 money:'<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
 trending:'<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>'
};
const icon=(k,size=18,cls="")=>'<svg class="ui-icon '+cls+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(I[k]||"")+'</svg>';
window.KAIZEN_UI_ICON=icon;

const PAGE_ICON={dashboard:"dashboard",inquiries:"inquiry",leads:"users",visits:"calendar",reminders:"clock",analytics:"chart",notifications:"bell",inventory:"package",quotation:"file",users:"shield",account:"account",guide:"help"};
const GROUPS=[["WORKSPACE",["dashboard","inquiries","leads","visits","reminders"]],["INSIGHTS",["analytics","notifications"]],["OPERATIONS",["inventory","quotation"]],["SETTINGS",["users","account","guide"]]];
const GLYPH=/^[\s\u2190-\u21FF\u2295-\u23FF\u2460-\u24FF\u25A0-\u27BF\uFF0B+]+/;

/* Strip legacy glyph prefixes (▦ ♧ ⌖ …) from the first text node of an element. */
function stripGlyph(el){const t=[...el.childNodes].find(n=>n.nodeType===3&&n.nodeValue.trim());if(t){const v=t.nodeValue.replace(GLYPH,"");if(v!==t.nodeValue)t.nodeValue=v;}}

/* ---------- Sidebar ---------- */
let navBusy=false;
function buildNav(){
 const nav=$("mainNav");if(!nav||navBusy)return;navBusy=true;
 try{
  nav.querySelectorAll(".nav-item[data-page]").forEach(b=>{
   stripGlyph(b);
   if(!b.querySelector(".ui-icon")){b.insertAdjacentHTML("afterbegin",icon(PAGE_ICON[b.dataset.page]||"dashboard",18,"nav-icon"));}
   if(!b.querySelector(".nav-label")){const label=document.createElement("span");label.className="nav-label";[...b.childNodes].filter(n=>n.nodeType===3).forEach(n=>label.appendChild(n));const badge=b.querySelector("b");b.insertBefore(label,badge||null);}
  });
  GROUPS.forEach(([name,pages])=>{
   let g=nav.querySelector('.nav-group[data-group="'+name+'"]');
   if(!g){g=document.createElement("div");g.className="nav-group";g.dataset.group=name;g.innerHTML='<p class="nav-group-label">'+name+'</p>';nav.appendChild(g);}
   pages.forEach(p=>{const b=nav.querySelector('.nav-item[data-page="'+p+'"]');if(b&&b.parentElement!==g)g.appendChild(b);});
  });
  /* any unknown future nav item stays visible in WORKSPACE */
  [...nav.children].filter(x=>x.classList?.contains("nav-item")).forEach(b=>nav.querySelector('.nav-group[data-group="WORKSPACE"]').appendChild(b));
  nav.querySelectorAll(".nav-group").forEach(g=>setHidden(g,![...g.querySelectorAll(".nav-item")].some(b=>!b.hidden)));
  if(!nav.querySelector(".nav-indicator")){const ind=document.createElement("span");ind.className="nav-indicator";ind.setAttribute("aria-hidden","true");nav.prepend(ind);}
  moveIndicator();
 }finally{navBusy=false;}
}
function moveIndicator(){
 const nav=$("mainNav"),ind=nav?.querySelector(".nav-indicator"),act=nav?.querySelector(".nav-item.active:not([hidden])");if(!ind)return;
 nav.querySelectorAll(".nav-item").forEach(b=>setAttr(b,"aria-current",b.classList.contains("active")?"page":null));
 if(!act){if(ind.style.opacity!=="0")ind.style.opacity="0";return;}
 /* position relative to #mainNav (items live inside .nav-group, so offsetTop would be group-relative) */
 const y=Math.round(act.getBoundingClientRect().top-nav.getBoundingClientRect().top);
 const t="translateY("+y+"px)",h=act.offsetHeight+"px";
 if(ind.style.opacity!=="1")ind.style.opacity="1";if(ind.style.transform!==t)ind.style.transform=t;if(ind.style.height!==h)ind.style.height=h;
}
function buildSidebarChrome(){
 const sb=document.querySelector(".sidebar");if(!sb||sb.dataset.ui)return;sb.dataset.ui="1";
 const brand=sb.querySelector(".brand-lockup");
 if(brand){const strong=brand.querySelector("strong"),small=brand.querySelector("small");if(strong)strong.textContent="Inquiry & Project";if(small)small.textContent="Monitor · Sales App";
  brand.insertAdjacentHTML("afterend",'<div class="workspace-chip" role="note"><span class="workspace-mark">S</span><span class="workspace-name">SWIF ASIA · Workspace</span></div>');}
 const cap=sb.querySelector(":scope > .nav-caption");if(cap)cap.hidden=true;
 const bottom=sb.querySelector(".sidebar-bottom");
 if(bottom)bottom.innerHTML='<div class="sidebar-bottom-title">'+icon("sparkles",16)+'<span>Exhibition 2026</span></div><p>MFI Exhibition leads tersinkron dari Google Sheets.</p>';
}

/* ---------- Topbar ---------- */
function buildTopbar(){
 const tb=document.querySelector(".topbar");if(!tb||tb.dataset.ui)return;tb.dataset.ui="1";
 const titleBlock=tb.firstElementChild;if(titleBlock)titleBlock.classList.add("topbar-title");
 const form=document.createElement("form");form.className="topbar-search";form.setAttribute("role","search");
 form.innerHTML=icon("search",18)+'<input id="globalSearch" type="search" placeholder="Cari inquiry, customer…" aria-label="Cari inquiry"><kbd>'+icon("command",12)+'K</kbd>';
 tb.insertBefore(form,tb.querySelector(".topbar-actions"));
 form.addEventListener("submit",e=>{e.preventDefault();const q=$("globalSearch").value.trim();const nav=document.querySelector('.nav-item[data-page="inquiries"]');nav?.click();const s=$("inquirySearch");if(s){s.value=q;s.dispatchEvent(new Event("input",{bubbles:true}));}});
 document.addEventListener("keydown",e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"&&!$("appView")?.hidden){e.preventDefault();$("globalSearch")?.focus();}});
 const actions=tb.querySelector(".topbar-actions");if(!actions)return;
 const year=actions.querySelector(".record-year-control"),lang=actions.querySelector(".language-control");
 [year,lang].forEach((l,i)=>{if(!l)return;l.classList.add("select-chip");[...l.childNodes].filter(n=>n.nodeType===3&&n.nodeValue.trim()).forEach(n=>{const s=document.createElement("span");s.className="sr-only";s.textContent=n.nodeValue.trim();n.replaceWith(s);});l.insertAdjacentHTML("afterbegin",icon(i?"globe":"calendar",16));});
 const bell=document.createElement("button");bell.type="button";bell.className="icon-btn topbar-bell";bell.dataset.page="notifications";bell.setAttribute("aria-label","Notifikasi");bell.innerHTML=icon("bell",18)+'<span class="bell-dot" hidden></span>';
 const user=actions.querySelector(".user-chip");actions.insertBefore(bell,user||null);
 const logout=$("logoutButton");if(logout){logout.classList.add("icon-btn","topbar-logout");logout.classList.remove("btn","secondary");const t=[...logout.childNodes].find(n=>n.nodeType===3);const s=document.createElement("span");s.className="sr-only";s.textContent=t?t.nodeValue:"Keluar";if(t)t.replaceWith(s);else logout.appendChild(s);logout.insertAdjacentHTML("afterbegin",icon("logout",18));logout.title="Keluar";}
 syncBell();
}
function syncBell(){const src=$("notificationBadge"),dot=document.querySelector(".topbar-bell .bell-dot");if(!src||!dot)return;const n=parseInt(src.textContent,10);setHidden(dot,!(n>0));const t=n>0?(n>9?"9+":String(n)):"";if(dot.textContent!==t)dot.textContent=t;}

/* ---------- Toast (#appNotice) ---------- */
/* Mutation-safe helpers: only touch the DOM when the value really changes, otherwise
   our own MutationObservers (and i18n.js's body-wide observer) would re-trigger forever. */
const setClass=(el,c,on)=>{if(el&&el.classList.contains(c)!==on)el.classList.toggle(c,on);};
const setAttr=(el,a,v)=>{if(!el)return;if(v==null){if(el.hasAttribute(a))el.removeAttribute(a);}else if(el.getAttribute(a)!==v)el.setAttribute(a,v);};
const setHidden=(el,h)=>{if(el&&el.hidden!==h)el.hidden=h;};
let toastTimer=null,toastText="";
function syncToast(){
 const n=$("appNotice");if(!n)return;
 const text=n.textContent.trim(),show=!n.hidden&&!!text;
 if(!show){clearTimeout(toastTimer);toastText="";setClass(n,"is-visible",false);return;}
 setAttr(n,"role",n.classList.contains("error")?"alert":"status");
 if(text===toastText)return;
 toastText=text;clearTimeout(toastTimer);setClass(n,"is-visible",true);
 if(!n.classList.contains("error"))toastTimer=setTimeout(()=>setClass(n,"is-visible",false),4200);
}

/* ---------- Icons in static content ---------- */
const KPI_ICON={"kpi-active":"inquiry","kpi-quotation":"file","kpi-order":"package","kpi-loss":"xcircle"};
const SHORTCUT_ICON={inquiries:"inquiry",visits:"car",reminders:"clock",analytics:"chart"};
function decorateStatic(){
 document.querySelectorAll(".dashboard-kpi-card").forEach(c=>{const k=Object.keys(KPI_ICON).find(x=>c.classList.contains(x));const el=c.querySelector(".dashboard-kpi-icon");if(k&&el&&!el.querySelector("svg"))el.innerHTML=icon(KPI_ICON[k],18);});
 document.querySelectorAll(".dashboard-shortcut").forEach(b=>{const el=b.querySelector(".shortcut-icon"),ar=b.querySelector(".shortcut-arrow");if(el&&!el.querySelector("svg"))el.innerHTML=icon(SHORTCUT_ICON[b.dataset.page]||"dashboard",18);if(ar&&!ar.querySelector("svg"))ar.innerHTML=icon("chevronRight",16);});
 document.querySelectorAll("[data-inquiry-view]").forEach(b=>{if(!b.querySelector("svg"))b.insertAdjacentHTML("afterbegin",icon(b.dataset.inquiryView==="timeline"?"calendar":"inquiry",16));});
 document.querySelectorAll('[data-action="new-inquiry"]').forEach(b=>{if(b.querySelector("svg"))return;const g=[...b.childNodes].find(n=>(n.nodeType===1&&/[＋+]/.test(n.textContent))||(n.nodeType===3&&/^\s*[＋+]/.test(n.nodeValue)));if(g){if(g.nodeType===1)g.remove();else g.nodeValue=g.nodeValue.replace(/^\s*[＋+]\s*/,"");}b.insertAdjacentHTML("afterbegin",icon("plus",18));});
}

/* ---------- Module decoration: glyph buttons/tabs, KPI chips, employee avatars ---------- */
const LEAD_GLYPHS=[[/^\s*[↻⟳]\s*/,"refresh"],[/^\s*[＋+]\s*/,"plus"],[/^\s*[▦▤▣▥]\s*/,null],[/^\s*[♧♙⌖ⓘ◷⚙]\s*/,null]];
const TAB_ICON={overview:"users",activity:"car",list:"bell",calendar:"calendar",settings:"settings"};
function firstText(el){return [...el.childNodes].find(n=>n.nodeType===3&&n.nodeValue.trim());}
function decorateGlyphs(root){
 root.querySelectorAll(".btn,.schedule-tab,.reminder-tab,.quotation-subnav button").forEach(b=>{
  const t=firstText(b);let ic=null;
  if(t){for(const [re,name] of LEAD_GLYPHS){if(re.test(t.nodeValue)){t.nodeValue=t.nodeValue.replace(re,"");ic=name;break;}}}
  const tab=b.dataset.scheduleView||b.dataset.reminderView;if(tab)ic=TAB_ICON[tab]||ic;
  if(ic&&!b.querySelector(":scope > svg.ui-icon:not(.ui-icon-trail)"))b.insertAdjacentHTML("afterbegin",icon(ic,16));
  const last=[...b.childNodes].reverse().find(n=>n.nodeType===3&&n.nodeValue.trim());
  if(last&&/\s*[↗→]\s*$/.test(last.nodeValue)){last.nodeValue=last.nodeValue.replace(/\s*[↗→]\s*$/,"");if(!b.querySelector(".ui-icon-trail"))b.insertAdjacentHTML("beforeend",icon("arrowUpRight",14,"ui-icon-trail"));}
 });
}
const KPI_SETS=[[".leads-kpi-card",["users","sparkles","flame","clock"],["brand","violet","danger","warning"]],["#page-analytics .kpi",["users","inquiry","package","money"],["brand","info","success","violet"]],["#page-users .kpi",["users","check","clock","xcircle"],["brand","success","warning","danger"]],[".vehicle-status-card",["car","calendar","pin","check"],["success","brand","warning","info"]]];
function decorateKpis(){
 KPI_SETS.forEach(([sel,icons,tones])=>document.querySelectorAll(sel).forEach((c,i)=>{if(c.querySelector(".kpi-chip"))return;c.classList.add("tone-"+tones[i%tones.length]);c.insertAdjacentHTML("afterbegin",'<span class="kpi-chip" aria-hidden="true">'+icon(icons[i%icons.length],18)+'</span>');}));
}
function decorateEmployees(root){
 root.querySelectorAll(".employee-card-avatar:not([data-ui])").forEach(a=>{const name=a.parentElement?.querySelector(".employee-card-identity strong")?.textContent||"";a.dataset.ui="1";a.textContent=initials(name);a.classList.add("tone-"+toneFor(name));});
}
let modScheduled=false;
function decorateModules(){if(modScheduled)return;modScheduled=true;requestAnimationFrame(()=>{modScheduled=false;const main=document.querySelector(".main-area");if(!main)return;decorateGlyphs(main);decorateKpis();decorateEmployees(main);});}

/* ---------- Tables: code, customer avatar, chevron ---------- */
const TONES=["violet","info","brand","warning","success","danger"];
function initials(name){const w=String(name||"").replace(/^(PT|CV|UD)\.?\s+/i,"").split(/\s+/).filter(Boolean);return ((w[0]||"?")[0]+(w[1]?w[1][0]:"")).toUpperCase();}
function toneFor(s){let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return TONES[h%TONES.length];}
function enhanceRows(tbody){
 if(!tbody)return;
 tbody.querySelectorAll("tr[data-open]:not([data-ui])").forEach(tr=>{
  tr.dataset.ui="1";const c=tr.cells;if(c.length<3)return;
  c[0].classList.add("cell-code");
  const name=c[1].textContent.trim();
  c[1].innerHTML='<span class="cell-customer"><span class="avatar-initials tone-'+toneFor(name)+'">'+esc(initials(name))+'</span><span class="cell-customer-name">'+esc(name)+'</span></span>';
  c[c.length-1].insertAdjacentHTML("beforeend",'<span class="row-chevron">'+icon("chevronRight",16)+'</span>');
 });
}

/* ---------- Dashboard pipeline (same definitions as the KPI cards) ---------- */
function renderPipeline(){
 const grid=document.querySelector(".dashboard-content-grid");const rows=window.KAIZEN_APP?.getRows?.();if(!grid||!rows)return;
 let card=$("dashboardPipeline");
 if(!card){card=document.createElement("article");card.id="dashboardPipeline";card.className="panel dashboard-pipeline";grid.prepend(card);}
 const closed=["NEW_ORDER","REPEAT_ORDER","LOSS_ORDER"];
 const stages=[["Total Inquiry",rows.length,"brand"],["Prospect & In Progress",rows.filter(x=>!closed.includes(x.status)).length,"info"],["Quotation Terbit",rows.filter(x=>x.quotation_status==="RELEASED").length,"violet"],["Purchase Order",rows.filter(x=>["NEW_ORDER","REPEAT_ORDER"].includes(x.status)).length,"success"],["Loss / Dibatalkan",rows.filter(x=>x.status==="LOSS_ORDER").length,"danger"]];
 const max=Math.max(1,rows.length);
 const html='<div class="dashboard-section-heading"><div><h3>Sales Pipeline</h3><p class="muted">Konversi inquiry → quotation → purchase order</p></div></div><div class="pipeline-stages">'+stages.map(([l,v,t])=>'<div class="pipeline-stage"><span class="pipeline-label">'+l+'</span><span class="pipeline-track"><span class="pipeline-fill tone-'+t+'" style="width:'+Math.max(v?2:0,v/max*100)+'%"></span></span><strong>'+v+'</strong></div>').join("")+'</div>';
 if(card.innerHTML!==html)card.innerHTML=html;
}

/* ---------- Inquiry timeline (Gantt). Called by salesapp-v2.js renderInquiries(). ---------- */
const STATUS_TONE={PROSPECT:"info",IN_PROGRESS:"brand",QUOTATION_SENT:"violet",AWAITING_CUSTOMER:"warning",NEW_ORDER:"success",REPEAT_ORDER:"success",LOSS_ORDER:"danger"};
const STATUS_LABEL={PROSPECT:"Prospect",IN_PROGRESS:"In Progress",QUOTATION_SENT:"Quotation Sent",AWAITING_CUSTOMER:"Awaiting Customer",NEW_ORDER:"New Order",REPEAT_ORDER:"Repeat Order",LOSS_ORDER:"Loss Order"};
const parseDate=s=>{if(!s)return null;const d=new Date(String(s).slice(0,10)+"T00:00:00");return isNaN(d)?null:d;};
function renderTimeline(el,list){
 if(!el)return;
 const today=new Date();today.setHours(0,0,0,0);
 const start=new Date(today.getFullYear(),today.getMonth()-5,1),end=new Date(today.getFullYear(),today.getMonth()+7,1),span=end-start;
 const months=[];for(let i=0;i<12;i++){const m=new Date(start.getFullYear(),start.getMonth()+i,1);months.push(m);}
 const pct=d=>Math.min(100,Math.max(0,(d-start)/span*100));
 const items=[...list].sort((a,b)=>String(b.received_date||"").localeCompare(String(a.received_date||"")));
 if(!items.length){el.innerHTML='<div class="empty">Tidak ada inquiry pada filter ini.</div>';return;}
 const head='<div class="gantt-row gantt-head"><div class="gantt-label">PROJECT</div><div class="gantt-track">'+months.map(m=>'<span class="gantt-month'+(m.getMonth()===today.getMonth()&&m.getFullYear()===today.getFullYear()?" is-current":"")+'">'+m.toLocaleDateString("id-ID",{month:"short"})+" ’"+String(m.getFullYear()).slice(2)+'</span>').join("")+'</div></div>';
 const body=items.map(x=>{
  const code=x.project_no||x.loss_no||x.prospect_no||"Inquiry",tone=STATUS_TONE[x.status]||"neutral";
  const s=parseDate(x.received_date)||parseDate(x.created_at)||today;let e=parseDate(x.deadline);const open=!e;if(!e){e=new Date(s);e.setDate(e.getDate()+30);}
  if(e<s)e=new Date(s);
  const left=pct(s),right=pct(e),visible=right>0&&left<100,w=Math.max(1.5,right-left),narrow=w<9;
  const bar=visible?'<button type="button" class="gantt-bar inquiry-timeline-card tone-'+tone+(open?" is-open-ended":"")+(narrow?" is-narrow":"")+'" data-open="'+esc(x.id)+'" style="left:'+left+'%;width:'+w+'%" title="'+esc(code+" · "+(x.project_name||""))+'"><span class="gantt-dot"></span><span class="gantt-bar-label">'+esc(STATUS_LABEL[x.status]||x.status||"")+'</span></button>':'<span class="gantt-out">di luar rentang</span>';
  return '<div class="gantt-row"><div class="gantt-label"><strong>'+esc(code)+'</strong><small>'+esc(x.project_name||x.customer||"")+'</small></div><div class="gantt-track">'+bar+'</div></div>';
 }).join("");
 const todayLine='<span class="gantt-today" style="left:'+pct(today)+'%"><em>Hari ini · '+today.toLocaleDateString("id-ID",{day:"numeric",month:"short"})+'</em></span>';
 el.innerHTML='<div class="gantt"><div class="gantt-grid">'+head+body+'<div class="gantt-overlay"><div class="gantt-label"></div><div class="gantt-track">'+months.map((_,i)=>'<span class="gantt-gridline" style="left:'+(i/12*100)+'%"></span>').join("")+todayLine+'</div></div></div><p class="gantt-note">Bar dimulai dari tanggal diterima hingga tenggat. Bar transparan = belum ada tenggat (ditampilkan 30 hari).</p></div>';
}

/* ---------- Boot ---------- */
let scheduled=false;
function refresh(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;buildNav();syncBell();});}
function init(){
 buildSidebarChrome();buildTopbar();buildNav();decorateStatic();syncToast();
 const nav=$("mainNav");
 if(nav)new MutationObserver(m=>{if(m.some(r=>r.type==="childList"&&[...r.addedNodes].some(n=>n.classList?.contains("nav-item"))))refresh();else moveIndicator();}).observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:["class","hidden"]});
 const badge=$("notificationBadge");if(badge)new MutationObserver(syncBell).observe(badge,{childList:true,characterData:true,subtree:true});
 const notice=$("appNotice");if(notice)new MutationObserver(syncToast).observe(notice,{attributes:true,attributeFilter:["hidden","class"],childList:true,characterData:true,subtree:true});
 window.addEventListener("resize",moveIndicator);
 ["inquiryRows","dashboardInquiryRows"].forEach(id=>{const tb=$(id);if(tb){enhanceRows(tb);new MutationObserver(()=>enhanceRows(tb)).observe(tb,{childList:true});}});
 const kpi=$("kpiProspect");if(kpi)new MutationObserver(renderPipeline).observe(kpi,{childList:true,characterData:true,subtree:true});
 renderPipeline();
 decorateModules();
 /* Dynamic module content (team cards, kaizen pages, dialogs): decoration is idempotent and only
    rewrites elements that still carry legacy glyphs, so this observer converges after one pass. */
 const main=document.querySelector(".main-area");if(main)new MutationObserver(m=>{if(m.some(r=>r.addedNodes.length))decorateModules();}).observe(main,{childList:true,subtree:true});
 window.KAIZEN_UI={icon,renderTimeline,refresh:()=>{buildNav();decorateStatic();renderPipeline();decorateModules();}};
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
