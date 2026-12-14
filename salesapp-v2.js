(()=>{"use strict";
const C=window.SALESAPP_CONFIG||{},$=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let sb,me,rows=[],staff=[],current=null,activePage="dashboard";
// Capture sidebar navigation at document level so it is independent of bind() initialization.
document.addEventListener("click",e=>{const item=e.target.closest("#mainNav [data-page]");if(!item)return;e.preventDefault();const target=item.dataset.page;if(target)page(target);},true);
const roles=()=>me?.role||"",manager=()=>["ADMIN","MANAGEMENT","DIRECTOR"].includes(roles());
const msg=(s,bad=false)=>{const n=$("appNotice");n.hidden=!s;n.textContent=s;n.className="notice"+(bad?" error":"");};
const pill=s=>'<span class="status-pill status-'+esc(s)+'">'+esc(({PROSPECT:"Prospect",IN_PROGRESS:"In Progress",QUOTATION_SENT:"Quotation Sent",AWAITING_CUSTOMER:"Awaiting Customer",NEW_ORDER:"New Order",REPEAT_ORDER:"Repeat Order",LOSS_ORDER:"Loss Order"})[s]||s)+'</span>';
const date=s=>s?new Date(s+"T00:00:00").toLocaleDateString("id-ID"):"—";
const empty=(id,n)=>$(id).innerHTML='<tr><td class="empty" colspan="'+n+'">Belum ada data.</td></tr>';
const opt=(id,arr,selected)=>{const e=$(id);if(e)e.innerHTML='<option value="">— Pilih —</option>'+arr.map(p=>'<option value="'+p.id+'" '+(p.id===selected?"selected":"")+'>'+esc(p.full_name)+" · "+esc(p.division)+"</option>").join("");};
async function loadStaff(){let r=await sb.from("profiles").select("id,full_name,role,division,is_active").eq("is_active",true).order("full_name");if(r.error)throw r.error;staff=r.data||[];["salesPicSelect","maintenancePicSelect","detailSalesPic","detailMaintenancePic","detailEngineeringPic","detailPlannerPic"].forEach(id=>opt(id,staff,id==="salesPicSelect"?me.id:null));}
async function loadRows(){let query=sb.from("inquiries").select("*,creator:profiles!inquiries_created_by_fkey(full_name,division),sales_pic:profiles!inquiries_sales_pic_id_fkey(full_name),maintenance_pic:profiles!inquiries_maintenance_pic_id_fkey(full_name)").order("updated_at",{ascending:false}).limit(1000);const yearFilter=$("recordYearFilter")?.value||"current";if(yearFilter==="current")query=query.eq("record_year",new Date().getFullYear());if($("inquiryDateFrom")?.value)query=query.gte("received_date",$("inquiryDateFrom").value);if($("inquiryDateTo")?.value)query=query.lte("received_date",$("inquiryDateTo").value);let r=await query;if(r.error)throw r.error;rows=r.data||[];renderAll();}
function chart(id,list){let counts={};list.forEach(x=>counts[x.status||x.inquiry_type]=(counts[x.status||x.inquiry_type]||0)+1);let max=Math.max(1,...Object.values(counts));$(id).innerHTML=Object.entries(counts).map(([k,n])=>'<div class="chart-row"><span>'+esc(k)+'</span><div class="chart-track"><div class="chart-fill" style="width:'+(n/max*100)+'%"></div></div><b class="chart-value">'+n+'</b></div>').join("")||'<div class="empty">Belum ada data.</div>';}
function tr(x){return '<tr data-open="'+x.id+'" title="Klik dua kali untuk membuka detail"><td>'+esc(x.project_no||x.loss_no||x.prospect_no)+'</td><td>'+esc(x.customer)+'</td><td>'+esc(x.project_name)+'</td><td>'+esc(x.creator?.full_name||"—")+'<small class="cell-sub">'+esc(x.requester_department||"—")+'</small></td><td>'+esc(x.work_type||"—")+'</td><td>'+esc(x.inquiry_rank||"—")+' / '+esc(x.project_rank||"—")+'</td><td>'+pill(x.status)+'</td><td>'+date(x.deadline)+'</td></tr>';}
function money(v){return "Rp "+Number(v||0).toLocaleString("id-ID",{maximumFractionDigits:0});}
function barChart(id,items,isMoney=false){const el=$(id);if(!el)return;const max=Math.max(1,...items.map(x=>Number(x.value)||0));el.innerHTML=items.map(x=>'<div class="chart-row analytics-row"><span>'+esc(x.label)+'</span><div class="chart-track"><div class="chart-fill" style="width:'+Math.max(0,(Number(x.value)||0)/max*100)+'%"></div></div><b class="chart-value">'+(isMoney?money(x.value):Number(x.value||0).toLocaleString("id-ID"))+'</b></div>').join("")||'<div class="empty">Belum ada data.</div>';}
function aggregate(field,source=rows){const c={};source.forEach(x=>{const k=x[field]||"Belum ditentukan";c[k]=(c[k]||0)+1;});return Object.entries(c).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);}
function pieChart(id,items){
 const el=$(id);if(!el)return;
 const palette=["#4385e8","#ed6a67","#f4bd45","#24a88a","#8b72cf","#59b6d2","#e28b45","#8b98a8","#b5c76a"];
 const total=items.reduce((s,x)=>s+Number(x.value||0),0);
 if(!total){el.innerHTML='<div class="empty">Belum ada data untuk kategori ini.</div>';return;}
 let cursor=0;const slices=items.filter(x=>x.value>0).map((x,i)=>{const from=cursor;cursor+=x.value/total*100;return palette[i%palette.length]+' '+from.toFixed(2)+'% '+cursor.toFixed(2)+'%';});
 const legend=items.filter(x=>x.value>0).map((x,i)=>'<div class="pie-legend-item"><span class="pie-legend-dot" style="background:'+palette[i%palette.length]+'"></span><span>'+esc(x.label)+'</span><b>'+x.value+' <small>('+((x.value/total)*100).toFixed(1)+'%)</small></b></div>').join('');
 el.innerHTML='<div class="pie-visual" style="background:conic-gradient('+slices.join(',')+')"><div class="pie-hole"><strong>'+total+'</strong><small>Inquiry</small></div></div><div class="pie-legend">'+legend+'</div>';
}
function verticalRankChart(id,labels){
 const el=$(id);if(!el)return;const total=rows.length||1;
 el.innerHTML='<div class="vertical-chart-bars">'+labels.map((label,i)=>{const count=rows.filter(x=>x.inquiry_rank===label).length;const pct=count/total*100;return '<div class="vertical-chart-item"><strong>'+pct.toFixed(1)+'%</strong><div class="vertical-chart-track"><div class="vertical-chart-fill" style="height:'+pct+'%"></div></div><b>'+label+'</b><small>'+count+'</small></div>';}).join('')+'</div><div class="vertical-chart-total">Total inquiry: '+rows.length+'</div>';
}
function renderDashboardCharts(){
 const countBy=(field,labels)=>labels.map(([key,label])=>({label,value:rows.filter(x=>(x[field]||"")===key).length}));
 const workTypes=["Melting Furnace","Holding Furnace","HT Furnace","Other Furnace","Dust Collector","Repair Works","Modification/Upgrade","Fuel Efficiency","Others"];
 pieChart("dashboardWorkTypeChart",workTypes.map(label=>({label,value:rows.filter(x=>x.work_type===label).length})).concat([{label:"Uncategorized",value:rows.filter(x=>!x.work_type).length}]));
 pieChart("dashboardRequesterChart",countBy("requester_department",[["SALES","Sales department"],["MAINTENANCE","Maintenance department"],["ENGINEERING","Engineering department"],["OTHERS","Others"]]));
 verticalRankChart("dashboardInquiryRankChart",["AA","AB","BA","BB"]);
 const planningLabels=[["FINISHED","Finished"],["ON_HOLD","On hold"],["ON_PROGRESS","On progress"],["PENDING_APPROVAL","Pending approval"],["PENDING_REVIEW","Pending review"],["DISCUSSED_WITH_CUSTOMER","Discussed with customer"],["NOT_STARTED","Not started"],["CANCEL","Cancel"]];
 const planningItems=planningLabels.map(([key,label])=>({label,value:rows.filter(x=>x.planning_status===key).length}));
 const otherPlanning=rows.filter(x=>x.planning_status&&!planningLabels.some(([key])=>key===x.planning_status)).length;
 if(otherPlanning)planningItems.push({label:"Other status",value:otherPlanning});
 planningItems.push({label:"Not categorized",value:rows.filter(x=>!x.planning_status).length});
 pieChart("dashboardPlanningStatusChart",planningItems);
 const finished=rows.filter(x=>x.planning_status==="FINISHED").length,released=rows.filter(x=>x.quotation_status==="RELEASED").length;
 const compare=[{label:"Finished planning",value:finished},{label:"Quotation released",value:released}],max=Math.max(1,...compare.map(x=>x.value));
 const compareEl=$("dashboardPlanningQuotationChart");if(compareEl)compareEl.innerHTML=compare.map((x,i)=>'<div class="comparison-item"><div><span>'+esc(x.label)+'</span><b>'+x.value+'</b></div><div class="chart-track"><div class="chart-fill '+(i?"comparison-fill-alt":"")+'" style="width:'+(x.value/max*100)+'%"></div></div></div>').join('');
 const projectLabels=[["UNDER_CUSTOMER_REVIEW","Under customer review"],["GET_ORDER","Get order"],["LOST","Lost"],["PROJECT_CANCELLED","Project canceled"],["UNKNOWN_RESPONSE","Unknown"]];
 const projectItems=projectLabels.map(([key,label])=>({label,value:rows.filter(x=>x.project_status===key).length}));
 const otherProject=rows.filter(x=>x.project_status&&!projectLabels.some(([key])=>key===x.project_status)).length;
 if(otherProject)projectItems.push({label:"Other status",value:otherProject});
 pieChart("dashboardProjectStatusChart",projectItems);
 const docs=$("dashboardCustomerDocsChart");
 if(docs)docs.innerHTML='<div class="empty dashboard-data-note">Data kelengkapan dokumen customer belum tersedia pada kolom yang tersimpan di Supabase. Grafik ini tidak dihitung dari kolom lain agar hasilnya tidak menyesatkan.</div>';
}
function renderAll(){
 const active=rows.filter(x=>!["NEW_ORDER","REPEAT_ORDER","LOSS_ORDER"].includes(x.status)),q=rows.filter(x=>x.quotation_status==="RELEASED"),o=rows.filter(x=>["NEW_ORDER","REPEAT_ORDER"].includes(x.status)),l=rows.filter(x=>x.project_status==="LOST"||x.project_status==="PROJECT_CANCELLED"||x.status==="LOSS_ORDER");
 $("kpiProspect").textContent=active.length;$("kpiQuotation").textContent=q.length;$("kpiOrders").textContent=o.length;$("kpiLoss").textContent=l.length;
 if(activePage==="analytics")renderDashboardCharts();
 $("dashboardInquiryRows").innerHTML=rows.slice(0,7).map(x=>'<tr data-open="'+x.id+'"><td>'+esc(x.project_no||x.loss_no||x.prospect_no)+'</td><td>'+esc(x.customer)+'</td><td>'+esc(x.project_name)+'</td><td>'+esc(x.requester_department)+'</td><td>'+esc(x.inquiry_rank||"—")+' / '+esc(x.project_rank||"—")+'</td><td>'+pill(x.status)+'</td><td>'+date(x.deadline)+'</td></tr>').join("")||'<tr><td colspan=7 class=empty>Belum ada inquiry.</td></tr>';
 renderInquiries();
 if(activePage==="analytics"){renderDashboardCharts();renderAnalytics();}
}
function renderAnalytics(){
 const q=rows.filter(x=>x.quotation_status==="RELEASED"),o=rows.filter(x=>["NEW_ORDER","REPEAT_ORDER"].includes(x.status)),l=rows.filter(x=>x.project_status==="LOST"||x.project_status==="PROJECT_CANCELLED"||x.status==="LOSS_ORDER");
 chart("analyticsStatusChart",rows);chart("analyticsTypeChart",rows.map(x=>({inquiry_type:x.requester_department})));
 const win=o.length/(o.length+l.length||1);$("analyticsProspects").textContent=rows.length;$("analyticsQuotation").textContent=q.length;$("analyticsOrder").textContent=o.length;$("analyticsWinRate").textContent=Math.round(win*100)+"%";
 const customers={};rows.forEach(x=>{let c=customers[x.customer]||(customers[x.customer]={open:0,order:0,value:0});if(["NEW_ORDER","REPEAT_ORDER"].includes(x.status))c.order++;else if(x.status!=="LOSS_ORDER")c.open++;c.value+=Number(x.estimated_value||0);});
 $("topCustomerRows").innerHTML=Object.entries(customers).sort((a,b)=>b[1].value-a[1].value).slice(0,10).map(([n,v])=>'<tr><td>'+esc(n)+'</td><td>'+v.open+'</td><td>'+v.order+'</td><td>'+money(v.value)+"</td></tr>").join("")||'<tr><td colspan=4 class=empty>Belum ada data.</td></tr>';
}
let inquiryView="list";function renderInquiries(){const q=($("inquirySearch").value||"").trim().toLowerCase(),s=$("statusFilter").value,t=$("typeFilter").value;const list=rows.filter(x=>(!s||x.status===s)&&(!t||x.requester_department===t)&&[x.prospect_no,x.project_no,x.lead_reference_id,x.customer,x.project_name,x.contact_person].some(v=>String(v||"").toLowerCase().includes(q)));const active=list.filter(x=>!["NEW_ORDER","REPEAT_ORDER","LOSS_ORDER"].includes(x.status));const quotation=list.filter(x=>x.quotation_status==="RELEASED");const orders=list.filter(x=>["NEW_ORDER","REPEAT_ORDER"].includes(x.status));$("inquiryCount").textContent=list.length;$("inquiryActiveCount").textContent=active.length;$("inquiryQuotationCount").textContent=quotation.length;$("inquiryOrderCount").textContent=orders.length;$("inquiryResultCount").textContent=list.length+" records";$("inquiryRows").innerHTML=list.map(tr).join("")||'<tr><td colspan="9" class="empty">Tidak ada inquiry yang cocok dengan filter.</td></tr>';const listView=$("inquiryListView"),timeline=$("inquiryTimelineView");listView.hidden=inquiryView!=="list";timeline.hidden=inquiryView!=="timeline";document.querySelectorAll("[data-inquiry-view]").forEach(b=>{const active=b.dataset.inquiryView===inquiryView;b.classList.toggle("active",active);b.setAttribute("aria-selected",String(active));});if(inquiryView==="timeline"){const ordered=[...list].sort((a,b)=>String(b.received_date||"").localeCompare(String(a.received_date||"")));timeline.innerHTML=ordered.length?ordered.map(x=>'<article class="inquiry-timeline-item"><div class="inquiry-timeline-date">'+date(x.received_date)+'</div><div class="inquiry-timeline-card" data-open="'+esc(x.id)+'"><div class="inquiry-timeline-card-head"><strong>'+esc(x.project_no||x.loss_no||x.prospect_no||"Inquiry")+'</strong>'+pill(x.status)+'</div><h4>'+esc(x.customer)+'</h4><p>'+esc(x.project_name)+'</p><div class="inquiry-timeline-meta"><span>'+esc(x.requester_department||"—")+'</span><span>'+esc(x.work_type||"—")+'</span><span>Lead: '+esc(x.lead_reference_id||"—")+'</span></div></div></article>').join(""):'<div class="empty">Tidak ada inquiry pada filter ini.</div>';}}
function renderAccount(){
 const el=$("accountSummary");if(!el||!me)return;
 const items=[
  ["Nama lengkap",me.full_name],
  ["Email",me.email],
  ["Employee ID",me.employee_code],
  ["Role",me.role],
  ["Division",me.division],
  ["Assigned PIC",me.assigned_pic_name]
 ];
 el.innerHTML=items.map(([label,value])=>'<div class="detail-item"><span class="detail-label">'+esc(label)+'</span><strong>'+esc(value||"—")+'</strong></div>').join("");
}
function page(p){if(p==="users"&&roles()!=="ADMIN"){msg("Akses User Management hanya untuk ADMIN.",true);return;}activePage=p;document.querySelectorAll(".page-view").forEach(x=>x.hidden=x.id!=="page-"+p);document.querySelectorAll("[data-page]").forEach(x=>x.classList.toggle("active",x.dataset.page===p));const names={dashboard:"Dashboard",inquiries:"Inquiry Register",visits:"Schedule & Vehicle",analytics:"Analytics & Reports",notifications:"Notifications",leads:"Leads Management",reminders:"Reminder Center",guide:"Credit & User Guide",users:"User Management",account:"My Account"};$("pageTitle").textContent=names[p]||"Dashboard";$("breadcrumb").textContent="WORKSPACE / "+p.toUpperCase();if(p==="analytics"){renderDashboardCharts();renderAnalytics();}if(p==="leads")window.KAIZEN_LEADS?.load?.();if(p==="visits"){const f=$("activityForm");if(!f.elements.visit_date.value)f.elements.visit_date.value=todayLocal();loadSalesActivities();}if(p==="notifications")loadNotifications();if(p==="users"&&roles()==="ADMIN")loadEmployees();if(p==="account")renderAccount();}function todayLocal(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function createForm(){const f=$("inquiryForm");f.reset();["po_number","conversion_reason","loss_reason","loss_remarks"].forEach(k=>{if(f.elements[k])f.elements[k].required=false;});$("createFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=false);$("editFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=true);$("conversionFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=true);$("lossFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=true);f.dataset.mode="create";f.elements.id.value="";$("newInquiryNumber").value="P"+String(new Date().getFullYear()).slice(-2)+"XXX";$("inquiryCreator").value=me.full_name;$("requesterDepartment").value=["SALES","MAINTENANCE","ENGINEERING"].includes(me.division)?me.division:"OTHERS";$("requesterDepartment").disabled=me.role!=="ADMIN";f.elements.received_date.value=todayLocal();if(f.elements.lead_reference_id)f.elements.lead_reference_id.value="";opt("maintenancePicSelect",staff);$("createFields").hidden=false;$("editFields").hidden=true;$("conversionFields").hidden=true;$("lossFields").hidden=true;$("editReasonWrap").hidden=true;$("inquiryModalTitle").textContent="Create New Inquiry";$("saveInquiryButton").textContent="Submit Inquiry";$("inquiryFormMessage").textContent="";$("inquiryDialog").showModal();}
function editForm(){
 const f=$("inquiryForm"),role=roles();["po_number","conversion_reason","loss_reason","loss_remarks"].forEach(k=>{if(f.elements[k])f.elements[k].required=false;});$("createFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=true);$("conversionFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=true);$("lossFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=true);
 const allowed=role==="ADMIN"?["customer","project_name","contact_person","work_type","inquiry_rank","project_rank","estimated_value","quotation_no","quotation_status","quotation_release_value","po_value","project_status","requester_department","maintenance_pic_id","engineering_cost_estimate","deadline","progress","planning_status","estimated_delivery_date","actual_delivery_date","technical_info","commercial_info"]:["SALES","MAINTENANCE"].includes(role)?["customer","project_name","contact_person","work_type","inquiry_rank","project_rank","estimated_value","quotation_no","quotation_status","quotation_release_value","po_value","project_status","commercial_info"]:role==="ENGINEERING"?["engineering_cost_estimate","equipment","technical_info"]:role==="PLANNER"?["progress","planning_status","estimated_delivery_date","actual_delivery_date","deadline"]:["MANAGEMENT","DIRECTOR"].includes(role)?["maintenance_pic_id","engineering_pic_id","planner_pic_id","management_pic_id","deadline","project_status","project_rank"]:[];
 const defs={technical_info:["Technical Information (JSON)","textarea"],commercial_info:["Commercial Information (JSON)","textarea"],lead_reference_id:["Lead Reference ID (optional)","text"],customer:["Customer","text"],project_name:["Nama product / project","text"],contact_person:["PIC Customer","text"],work_type:["Kind of Works","select",["Melting Furnace","Holding Furnace","HT Furnace","Other Furnace","Dust Collector","Repair Works","Modification/Upgrade","Fuel Efficiency","Others"]],inquiry_rank:["Inquiry Rank","select",["AA","AB","BA","BB"]],project_rank:["Project Rank","select",["AA","AB","BA","BB"]],estimated_value:["Estimated Value (IDR)","number"],quotation_no:["Quotation Number","text"],quotation_status:["Quotation Status","select",["NOT_YET_RELEASED","RELEASED"]],quotation_release_value:["Quotation Release Value (IDR)","number"],po_value:["PO Value (IDR)","number"],project_status:["Project Status","select",["UNDER_CUSTOMER_REVIEW","GET_ORDER","LOST","PROJECT_CANCELLED","UNKNOWN_RESPONSE"]],requester_department:["Requester Department","select",["SALES","MAINTENANCE","ENGINEERING","OTHERS"]],maintenance_pic_id:["Maintenance PIC","staff"],engineering_cost_estimate:["Engineering Cost Estimation (IDR)","number"],equipment:["Equipment / Product Detail","text"],deadline:["Deadline","date"],progress:["Progress %","number"],planning_status:["Planning Status","text"],estimated_delivery_date:["Estimated Delivery","date"],actual_delivery_date:["Actual Delivery","date"],engineering_pic_id:["Engineering PIC","staff"],planner_pic_id:["Planner PIC","staff"],management_pic_id:["Management PIC","staff"]};
 const target=$("editFields");target.innerHTML="";
 allowed.forEach(k=>{const d=defs[k];if(!d)return;const l=document.createElement("label");l.textContent=d[0];let e;if(d[1]==="textarea"){e=document.createElement("textarea");}else if(d[1]==="select"||d[1]==="staff"){e=document.createElement("select");e.innerHTML='<option value="">— Pilih —</option>'+(d[1]==="staff"?staff.map(p=>'<option value="'+p.id+'">'+esc(p.full_name)+" · "+esc(p.division)+"</option>").join(""):d[2].map(v=>'<option value="'+v+'">'+esc(v.replaceAll("_"," "))+"</option>").join(""));}else{e=document.createElement("input");e.type=d[1];}e.name=k;e.value=current[k]&&typeof current[k]==="object"?JSON.stringify(current[k],null,2):(current[k]??"");if(d[1]==="number")e.step="1000";l.append(e);target.append(l);});
 $("createFields").hidden=true;target.hidden=false;target.querySelectorAll("input,select,textarea").forEach(x=>x.disabled=false);$("conversionFields").hidden=true;$("lossFields").hidden=true;$("editReasonWrap").hidden=false;f.dataset.mode="edit";f.elements.id.value=current.id;$("inquiryModalTitle").textContent="Update "+current.prospect_no;$("saveInquiryButton").textContent="Simpan perubahan";$("inquiryDialog").showModal();
}
function detail(id){
 current=rows.find(x=>x.id===id);if(!current)return;
 $("detailHeading").textContent=current.project_no||current.loss_no||current.prospect_no;$("detailSubheading").textContent=current.customer+" · "+current.project_name;
 $("detailSummary").innerHTML=["Prospect "+current.prospect_no,current.project_no?"Project "+current.project_no:current.loss_no?"Loss "+current.loss_no:"Belum order",current.status].map(x=>'<span class=summary-chip>'+esc(x)+'</span>').join("");
 const fields={"Pembuat inquiry":current.creator?.full_name,"Requester department":current.requester_department,"Customer":current.customer,"Product / Project":current.project_name,"PIC Customer":current.contact_person,"Lead Reference ID":current.lead_reference_id,"Kind of Works":current.work_type,"Inquiry Rank":current.inquiry_rank,"Project Rank":current.project_rank,"Quotation Status":current.quotation_status,"Project Status":current.project_status,"Quotation No.":current.quotation_no,"PO Number":current.po_number,"Estimated Value":money(current.estimated_value),"Engineering Cost Estimate":money(current.engineering_cost_estimate),"Quotation Release Value":money(current.quotation_release_value),"PO Value":money(current.po_value),"Maintenance PIC":current.maintenance_pic?.full_name,"Deadline":current.deadline,"Progress":current.progress+"%","Loss reason":current.loss_reason};
 $("detailFields").innerHTML=Object.entries(fields).map(([k,v])=>'<div class=detail-field><small>'+esc(k)+'</small><strong>'+esc(v||"—")+'</strong></div>').join("");
 let actions='<button class="btn secondary" id="editAction">Edit / Update</button>';if(current.status==="PROSPECT")actions+='<button class="btn secondary" id="startAction">Start processing</button>';if(["PROSPECT","IN_PROGRESS"].includes(current.status))actions+='<button class="btn secondary" id="quotationAction">Quotation sent</button>';if(current.status==="QUOTATION_SENT")actions+='<button class="btn secondary" id="awaitingAction">Awaiting customer</button>';if(!current.project_no&&current.status!=="LOSS_ORDER")actions+='<button class="btn primary" id="convertAction">Convert N / R</button><button class="btn secondary" id="lossAction">Loss Order</button>';$("detailActions").innerHTML=actions;
 $("editAction")?.addEventListener("click",editForm);$("startAction")?.addEventListener("click",()=>statusChange("IN_PROGRESS"));$("quotationAction")?.addEventListener("click",()=>statusChange("QUOTATION_SENT"));$("awaitingAction")?.addEventListener("click",()=>statusChange("AWAITING_CUSTOMER"));
 $("convertAction")?.addEventListener("click",()=>{createForm();$("createFields").hidden=true;$("createFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=true);$("conversionFields").hidden=false;$("conversionFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=false);$("inquiryForm").dataset.mode="convert";$("inquiryForm").elements.po_number.required=true;$("inquiryForm").elements.conversion_reason.required=true;$("inquiryForm").elements.id.value=current.id;$("inquiryModalTitle").textContent="Convert Prospect to Order";});
 $("lossAction")?.addEventListener("click",()=>{createForm();$("createFields").hidden=true;$("createFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=true);$("lossFields").hidden=false;$("lossFields").querySelectorAll("input,select,textarea").forEach(x=>x.disabled=false);$("inquiryForm").dataset.mode="loss";$("inquiryForm").elements.loss_reason.required=true;$("inquiryForm").elements.loss_remarks.required=true;$("inquiryForm").elements.id.value=current.id;$("inquiryModalTitle").textContent="Close as Loss Order";});
 $("managementForm").elements.deadline.value=current.deadline||"";$("tab-management").hidden=!manager();document.querySelector(".tab[data-tab=management]").hidden=!manager();
 ["maintenance_pic_id","engineering_pic_id","planner_pic_id"].forEach(k=>{const id="detail"+k.split("_")[0][0].toUpperCase()+k.split("_")[0].slice(1)+"Pic";opt(id,staff,current[k]);});
 loadHistory();loadFiles();$("managementNotify").innerHTML=manager()?'<button class="btn secondary" id="notifyPicButton" type="button">Kirim reminder ke PIC</button>':"";$("notifyPicButton")?.addEventListener("click",notifyAssignees);
 document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.tab==="overview"));document.querySelectorAll(".tab-panel").forEach(x=>x.hidden=x.id!=="tab-overview");$("detailDialog").showModal();
}
async function notifyAssignees(){const ids=[current.sales_pic_id,current.maintenance_pic_id,current.engineering_pic_id,current.planner_pic_id].filter(Boolean);if(!ids.length){$("detailMessage").textContent="Belum ada PIC.";return;}const payload=ids.map(recipient_id=>({recipient_id,inquiry_id:current.id,title:"Reminder inquiry "+current.prospect_no,message:"Mohon periksa progress dan deadline inquiry "+current.customer,notification_type:"DEADLINE"}));const r=await sb.from("notifications").insert(payload);$("detailMessage").textContent=r.error?.message||"Reminder terkirim.";}
async function statusChange(status){const reason=prompt("Alasan perubahan status wajib diisi:");if(!reason?.trim())return;const {error}=await sb.rpc("set_inquiry_status",{p_id:current.id,p_status:status,p_reason:reason});if(error){$("detailMessage").textContent=error.message;return;}await refresh();detail(current.id);}
async function loadHistory(){const {data,error}=await sb.from("inquiry_history").select("*,actor:profiles!inquiry_history_actor_id_fkey(full_name)").eq("inquiry_id",current.id).order("created_at",{ascending:false});$("historyList").innerHTML=error?esc(error.message):(data||[]).map(h=>'<article class=history-item><strong>'+esc(h.event_type)+" · "+esc(h.actor?.full_name||"User")+'</strong><p>'+esc(h.change_reason||"")+'</p><small>'+new Date(h.created_at).toLocaleString("id-ID")+"</small></article>").join("")||'<div class=empty>Belum ada history.</div>';}
async function loadFiles(){
 const {data,error}=await sb.from("inquiry_files").select("*").eq("inquiry_id",current.id).order("created_at",{ascending:true});
 $("fileList").innerHTML=error?esc(error.message):(data||[]).map(f=>'<div class=file-item><span class="file-type-pill">'+(f.document_type==="QUOTATION"?"QUOTATION":f.document_type==="MOM"?"MOM":"FILE")+'</span><strong>'+esc(f.caption||f.file_name)+'</strong> · '+Math.ceil(f.file_size/1024)+' KB <button class=table-link data-file="'+esc(f.storage_path)+'">Lihat / Download</button></div>').join("")||'<div class=empty>Belum ada MOM atau dokumen quotation.</div>';
 $("fileList").querySelectorAll("[data-file]").forEach(b=>b.onclick=async()=>{const r=await sb.storage.from("salesapp-inquiry-files").createSignedUrl(b.dataset.file,60);if(r.error)alert(r.error.message);else window.open(r.data.signedUrl,"_blank","noopener");});
}
async function uploadQuotation(e){
 e.preventDefault();const input=$("quotationFile"),file=input.files?.[0];if(!file)return;
 const button=e.submitter||e.currentTarget.querySelector("button[type=submit]");button.disabled=true;
 try{
  if(file.type!=="application/pdf"||!file.name.toLowerCase().endsWith(".pdf"))throw new Error("File quotation harus PDF.");
  if(file.size>10485760)throw new Error("Ukuran PDF maksimal 10 MB.");
  const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
  const path=current.id+"/quotation-"+Date.now()+"-"+safeName;
  const up=await sb.storage.from("salesapp-inquiry-files").upload(path,file,{upsert:false,contentType:"application/pdf"});
  if(up.error)throw up.error;
  const ins=await sb.from("inquiry_files").insert({inquiry_id:current.id,storage_path:path,file_name:file.name,mime_type:"application/pdf",file_size:file.size,uploaded_by:me.id,document_type:"QUOTATION",caption:"Quotation · "+file.name});
  if(ins.error){await sb.storage.from("salesapp-inquiry-files").remove([path]);throw ins.error;}
  input.value="";await loadFiles();$("detailMessage").textContent="Quotation PDF berhasil diunggah sebagai Draft. Status quotation belum berubah.";
 }catch(err){$("detailMessage").textContent=err.message||String(err);}
 finally{button.disabled=false;}
}
async function uploadMomFiles(inquiryId,filePairs){const existing=await sb.from("inquiry_files").select("meeting_no").eq("inquiry_id",inquiryId);if(existing.error)throw existing.error;const used=new Set((existing.data||[]).map(x=>x.meeting_no).filter(Boolean));for(const [requested,file] of filePairs){if(!file)continue;if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("MOM hanya menerima foto JPG, PNG, atau WebP.");if(file.size>10485760)throw new Error("Setiap foto MOM maksimal 10 MB.");const meeting=requested||Array.from({length:5},(_,i)=>i+1).find(n=>!used.has(n));if(!meeting)throw new Error("Maksimal 5 foto MOM telah tercapai.");if(used.has(meeting))throw new Error("Nomor MOM "+meeting+" sudah terisi.");const path=inquiryId+"/mom-"+meeting+"-"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const up=await sb.storage.from("salesapp-inquiry-files").upload(path,file,{upsert:false});if(up.error)throw up.error;const ins=await sb.from("inquiry_files").insert({inquiry_id:inquiryId,storage_path:path,file_name:file.name,mime_type:file.type,file_size:file.size,uploaded_by:me.id,meeting_no:meeting,caption:"MOM / Meeting "+meeting});if(ins.error)throw ins.error;used.add(meeting);}}
async function submitInquiry(e){e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f).entries()),mode=f.dataset.mode,id=v.id;let result,error;const momPairs=[1,2,3,4,5].map(n=>[n,f.elements["mom_"+n]?.files?.[0]]).filter(x=>x[1]);$("saveInquiryButton").disabled=true;try{
 if(mode==="convert"){({error}=await sb.rpc("convert_prospect",{p_id:id,p_order_type:v.order_type,p_po_number:v.po_number,p_reason:v.conversion_reason}));}
 else if(mode==="loss"){({error}=await sb.rpc("mark_loss_order",{p_id:id,p_reason:v.loss_reason,p_remarks:v.loss_remarks}));}
 else if(mode==="edit"){const changes={};$("editFields").querySelectorAll("input,textarea,select").forEach(x=>{changes[x.name]=(x.name==="technical_info"||x.name==="commercial_info")?JSON.parse(x.value||"{}"):x.value;});({error}=await sb.rpc("update_inquiry",{p_id:id,p_changes:changes,p_reason:v.change_reason}));}
 else{const payload={requester_department:v.requester_department,received_date:v.received_date,lead_reference_id:v.lead_reference_id||null,customer:v.customer,project_name:v.project_name,contact_person:v.contact_person,work_type:v.work_type,inquiry_rank:v.inquiry_rank,estimated_value:v.estimated_value,maintenance_pic_id:v.maintenance_pic_id};({data:result,error}=await sb.rpc("create_inquiry",{p_data:payload}));}
 if(error)throw error;const inquiryId=mode==="create"?result?.id:id;f.dataset.mode="";$("inquiryDialog").close();await refresh();
 if(mode==="create"&&result){msg("Inquiry berhasil dibuat: "+result.prospect_no);await detail(inquiryId);if(momPairs.length){try{await uploadMomFiles(inquiryId,momPairs);await loadFiles();$("detailMessage").textContent="Inquiry dan foto MOM berhasil disimpan.";}catch(uploadError){$("detailMessage").textContent="Inquiry "+result.prospect_no+" sudah tersimpan, tetapi upload MOM perlu diulang: "+(uploadError.message||uploadError);}}}
 else if(inquiryId)detail(inquiryId);
 }catch(x){$("inquiryFormMessage").textContent=x.message||String(x);}finally{$("saveInquiryButton").disabled=false;}}
async function submitManagement(e){e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries()),reason=v.change_reason;delete v.change_reason;const {error}=await sb.rpc("update_inquiry",{p_id:current.id,p_changes:v,p_reason:reason});if(error){$("detailMessage").textContent=error.message;return;}await refresh();detail(current.id);}
async function upload(e){e.preventDefault();const files=[...$("inquiryFile").files];if(!files.length)return;try{await uploadMomFiles(current.id,files.map(file=>[null,file]));await loadFiles();$("detailMessage").textContent="Foto MOM berhasil ditambahkan.";}catch(err){$("detailMessage").textContent=err.message;}}
async function loadEmployees(){
 const body=$("employeeRows");if(!body)return;
 $("employeeMessage").textContent="Memuat daftar karyawan…";
 const {data,error}=await sb.from("profiles").select("id,full_name,email,role,division,assigned_pic_name,employee_code,is_active,created_at").order("full_name");
 if(error){$("employeeMessage").textContent=error.message;body.innerHTML='<tr><td colspan="8" class="empty">Gagal memuat data karyawan.</td></tr>';return;}
 const query=($("employeeSearch").value||"").trim().toLowerCase();
 const status=$("employeeStatusFilter").value,division=$("employeeDivisionFilter").value;
 const all=data||[];
 $("employeeTotal").textContent=all.length;
 $("employeeActive").textContent=all.filter(x=>x.is_active).length;
 $("employeePending").textContent=all.filter(x=>!x.is_active&&x.role==="PENDING").length;
 $("employeeInactive").textContent=all.filter(x=>!x.is_active&&x.role!=="PENDING").length;
 const filtered=all.filter(x=>{
  const hay=[x.employee_code,x.full_name,x.email,x.role,x.division].join(" ").toLowerCase();
  const state=x.is_active?"active":x.role==="PENDING"?"pending":"inactive";
  return (!query||hay.includes(query))&&(!status||status===state)&&(!division||x.division===division);
 });
 body.innerHTML=filtered.map(x=>'<tr data-employee-row="'+esc(x.id)+'"><td>'+esc(x.employee_code||"—")+'</td><td><input data-field="full_name" value="'+esc(x.full_name||"")+'"></td><td>'+esc(x.email||"—")+'</td><td><select data-field="role">'+["PENDING","ADMIN","SALES","MAINTENANCE","ENGINEERING","PLANNER","MANAGEMENT","DIRECTOR"].map(v=>'<option value="'+v+'"'+(x.role===v?" selected":"")+'>'+v+'</option>').join("")+'</select></td><td><select data-field="division">'+["UNASSIGNED","ADMIN","SALES","MAINTENANCE","ENGINEERING","PLANNER","MANAGEMENT"].map(v=>'<option value="'+v+'"'+(x.division===v?" selected":"")+'>'+v+'</option>').join("")+'</select></td><td><input data-field="assigned_pic_name" value="'+esc(x.assigned_pic_name||"")+'"></td><td>'+pill(x.is_active?"ACTIVE":x.role==="PENDING"?"PENDING":"INACTIVE")+'</td><td><div class="table-actions"><button type="button" class="btn small secondary" data-save-employee="'+esc(x.id)+'">Simpan</button><button type="button" class="btn small '+(x.is_active?"secondary":"primary")+'" data-toggle-employee="'+esc(x.id)+'" data-active="'+String(x.is_active)+'">'+(x.is_active?"Nonaktifkan":"Aktifkan")+'</button></div></td></tr>').join("")||'<tr><td colspan="8" class="empty">Tidak ada karyawan yang cocok.</td></tr>';
 $("employeeMessage").textContent=filtered.length+" dari "+all.length+" karyawan.";
}
async function saveEmployee(id){
 const row=document.querySelector('[data-employee-row="'+CSS.escape(id)+'"]');if(!row)return;
 const patch={full_name:row.querySelector('[data-field="full_name"]').value.trim(),role:row.querySelector('[data-field="role"]').value,division:row.querySelector('[data-field="division"]').value,assigned_pic_name:row.querySelector('[data-field="assigned_pic_name"]').value.trim()||null};
 if(!patch.full_name){$("employeeMessage").textContent="Nama karyawan wajib diisi.";return;}
 const {error}=await sb.from("profiles").update(patch).eq("id",id);
 if(error){$("employeeMessage").textContent=error.message;return;}
 $("employeeMessage").textContent="Data karyawan berhasil diperbarui.";await loadEmployees();await loadStaff();
}
async function toggleEmployee(id,currentlyActive){
 const next=!currentlyActive;
 const {error}=await sb.from("profiles").update({is_active:next}).eq("id",id);
 if(error){$("employeeMessage").textContent=error.message;return;}
 $("employeeMessage").textContent=next?"Akun berhasil diaktifkan.":"Akun berhasil dinonaktifkan.";await loadEmployees();await loadStaff();
}
async function createEmployee(e){
 e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f).entries());
 $("employeeFormMessage").textContent="Membuat akun…";f.querySelector("button[type=submit],button:not([type])").disabled=true;
 const {data,error}=await sb.functions.invoke("admin-create-employee",{body:v});
 f.querySelector("button[type=submit],button:not([type])").disabled=false;
 if(error||data?.error){$("employeeFormMessage").textContent=data?.error||error.message;return;}
 f.reset();$("employeeDialog").close();$("employeeMessage").textContent="Akun berhasil dibuat dan langsung aktif. Berikan password awal kepada karyawan melalui jalur aman.";await loadEmployees();await loadStaff();
}
async function registerEmployee(e){
 e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f).entries());
 if(v.password!==v.confirm_password){$("registerMessage").textContent="Konfirmasi password tidak sama.";return;}
 if(v.password.length<10){$("registerMessage").textContent="Password minimal 10 karakter.";return;}
 $("registerMessage").textContent="Mengirim pendaftaran…";
 const {data,error}=await sb.auth.signUp({email:v.email.trim().toLowerCase(),password:v.password,options:{data:{full_name:v.full_name.trim(),employee_code:v.employee_code.trim()}}});
 if(error){$("registerMessage").textContent=error.message;return;}
 $("registerMessage").textContent=data.session?"Pendaftaran berhasil. Akun menunggu persetujuan Admin.":"Pendaftaran diterima. Jika verifikasi email aktif, periksa email terlebih dahulu. Setelah itu akun menunggu persetujuan Admin.";
 f.reset();
}
async function changePassword(e){
 e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries());
 if(v.password!==v.confirm_password){$("passwordMessage").textContent="Konfirmasi password tidak sama.";return;}
 if(v.password.length<10){$("passwordMessage").textContent="Password minimal 10 karakter.";return;}
 const {error}=await sb.auth.updateUser({password:v.password});
 $("passwordMessage").textContent=error?.message||"Password berhasil diganti.";
 if(!error)e.currentTarget.reset();
}
async function loadSalesActivities(){
 const refreshButton=$("refreshActivities");
 if(refreshButton){refreshButton.disabled=true;refreshButton.textContent="Memuat…";}
 try{
  const [v,b]=await Promise.all([
   sb.from("vehicles").select("*").eq("is_active",true).order("plate_number"),
   (()=>{let q=sb.from("customer_visits").select("*,employee:profiles!customer_visits_employee_id_fkey(full_name),booking:vehicle_bookings!vehicle_bookings_customer_visit_id_fkey(id,status,start_photo_path,end_photo_path,borrower_id,vehicle:vehicles(plate_number,vehicle_name))").order("visit_date",{ascending:false}).limit(150);const y=$("visitYearFilter")?.value||"current";if(y==="current"){const n=new Date().getFullYear();q=q.gte("visit_date",n+"-01-01").lte("visit_date",n+"-12-31");}if($("visitDateFrom")?.value)q=q.gte("visit_date",$("visitDateFrom").value);if($("visitDateTo")?.value)q=q.lte("visit_date",$("visitDateTo").value);return q;})()
  ]);
  if(v.error||b.error){$("activityVehicleStatus").textContent=v.error?.message||b.error?.message;return;}
  $("activityVehicleSelect").innerHTML='<option value="">— Pilih kendaraan —</option>'+(v.data||[]).map(x=>'<option value="'+x.id+'">'+esc(x.plate_number+" · "+x.vehicle_name)+'</option>').join("");
  const bookingRows=(b.data||[]).filter(x=>x.booking),booked=bookingRows.map(x=>x.booking),activeBookings=booked.filter(x=>!["SELESAI","CANCELLED"].includes(String(x.status||"").toUpperCase()));
  const count=(id,value)=>{const el=$(id);if(el)el.textContent=String(value);};
  count("vehicleAvailableCount",Math.max(0,(v.data||[]).length-activeBookings.length));
  count("vehicleBookingCount",booked.filter(x=>String(x.status||"").toUpperCase()==="BOOKING").length);
  count("vehicleInUseCount",booked.filter(x=>String(x.status||"").toUpperCase()==="DIPAKAI").length);
  count("vehicleCompletedCount",bookingRows.filter(x=>x.visit_date===todayLocal()&&String(x.booking?.status||"").toUpperCase()==="SELESAI").length);
  $("activityVehicleStatus").innerHTML=(v.data||[]).map(x=>{const active=activeBookings.find(y=>y.vehicle?.plate_number===x.plate_number);return '<div class=vehicle-item><div><strong>'+esc(x.plate_number+" · "+x.vehicle_name)+'</strong><small>'+(active?"Sedang "+String(active.status||"booking").toLowerCase():"Tersedia")+'</small></div><span class=status-pill>'+(active?esc(active.status):"AVAILABLE")+'</span></div>';}).join("")||'<div class=empty>Belum ada kendaraan master.</div>';
  $("activityRows").innerHTML=currentSalesActivities.map(x=>{
   const k=x.booking,vehicle=x.vehicle_type==="PRIVATE"?"Mobil pribadi":k?.vehicle?.plate_number||"—";
   const owner=x.employee_id===me.id&&(!k||k.borrower_id===me.id);
   const canUpload=k&&(owner||me.role==="ADMIN");
   const photos=k?(canUpload?'<div class="odometer-actions"><label class="photo-action">KM awal<input type=file accept="image/jpeg,image/png,image/webp" data-odometer="start" data-booking="'+k.id+'"></label>'+(k.start_photo_path?'<small>tersimpan</small>':"")+'<label class="photo-action">KM akhir<input type=file accept="image/jpeg,image/png,image/webp" data-odometer="end" data-booking="'+k.id+'"></label>'+(k.end_photo_path?'<small>tersimpan</small>':"")+'</div>':'<small>Foto KM dikelola peminjam.</small>'):'—';
   const status=x.vehicle_type==="PRIVATE"?"Mobil pribadi":k?.status||"BOOKING";
   const editable=owner&&(!k||(k.status==="BOOKING"&&!k.start_photo_path&&!k.end_photo_path&&!k.start_odometer&&!k.end_odometer));
   const actions=editable?'<div class="vehicle-row-actions"><button type="button" class="table-action-link" data-edit-activity="'+x.id+'">Edit</button><button type="button" class="table-action-link danger" data-delete-activity="'+x.id+'">Hapus</button></div>':'<span class="muted">Terkunci</span>';
   return '<tr><td>'+date(x.visit_date)+'</td><td>'+esc(x.employee?.full_name||"—")+'</td><td>'+esc(x.customer||"—")+'</td><td>'+esc(x.purpose)+'</td><td>'+esc(vehicle)+'</td><td><span class="vehicle-state-pill '+(k?.status==="DIPAKAI"?"in-use":k?.status==="SELESAI"?"done":"")+'">'+esc(status)+'</span></td><td>'+photos+'</td><td>'+actions+'</td></tr>';
  }).join("")||'<tr><td colspan=8 class=empty>Belum ada jadwal.</td></tr>';
 }finally{
  if(refreshButton){refreshButton.disabled=false;refreshButton.textContent="↻ Refresh data";}
 }
}
async function uploadOdometerPhoto(input){const file=input.files?.[0],bookingId=input.dataset.booking,kind=input.dataset.odometer;if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)){msg("Foto odometer harus JPG, PNG, atau WebP.",true);return;}if(file.size>10485760){msg("Foto odometer maksimal 10 MB.",true);return;}const path=bookingId+"/"+kind+"-"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const up=await sb.storage.from("salesapp-vehicle-files").upload(path,file,{upsert:false});if(up.error){msg(up.error.message,true);return;}const {error}=await sb.rpc("update_sales_activity_odometer",{p_booking_id:bookingId,p_start_path:kind==="start"?path:"",p_end_path:kind==="end"?path:""});if(error){msg(error.message,true);return;}msg("Foto KM "+(kind==="start"?"awal":"akhir")+" berhasil disimpan.");await loadSalesActivities();}
async function loadNotifications(){let {data,error}=await sb.from("notifications").select("*").eq("recipient_id",me.id).order("created_at",{ascending:false});$("notificationList").innerHTML=error?esc(error.message):(data||[]).map(n=>'<article class=notification-item><strong>'+esc(n.title)+'</strong><p>'+esc(n.message)+'</p><small>'+new Date(n.created_at).toLocaleString("id-ID")+"</small></article>").join("")||'<div class=empty>Tidak ada notifikasi.</div>';$("notificationBadge").textContent=(data||[]).filter(x=>!x.read_at).length||"";}
async function refresh(){setConnectionStatus("checking","Menghubungkan ke database…");msg("Memuat data…");try{await loadStaff();await loadRows();setConnectionStatus("connected","Database terhubung · sync "+new Date().toLocaleTimeString("id-ID"));msg("Data berhasil diperbarui.");}catch(e){setConnectionStatus("error","Koneksi database gagal");msg(e.message||"Tidak dapat memuat data dari Supabase.",true);}}
async function start(){let {data:{session},error:sessionError}=await sb.auth.getSession();if(sessionError)throw sessionError;if(!session){setConnectionStatus("ready","Supabase siap · belum login");return;}let {data,error}=await sb.from("profiles").select("id,full_name,email,role,division,is_active,employee_code,assigned_pic_name,manager_id").eq("id",session.user.id).single();if(error||!data?.is_active){await sb.auth.signOut();$("loginMessage").textContent=error?.message||"Profil belum aktif. Hubungi Admin.";setConnectionStatus("error","Profil tidak dapat diverifikasi");return;}me=data;$("adminUsersNav").hidden=me.role!=="ADMIN";$("loginView").hidden=true;$("appView").hidden=false;$("userName").textContent=me.full_name;$("userRole").textContent=me.role+" · "+me.division;$("userAvatar").textContent=me.full_name.slice(0,1).toUpperCase();await refresh();page("dashboard");}
function setConnectionStatus(state,label){["connectionStatus","connectionStatusLogin"].forEach(id=>{const el=$(id);if(el){el.dataset.state=state;el.textContent=label;}});}
function exposeAppApi(){window.KAIZEN_APP={getClient:()=>sb,getProfile:()=>me,getRows:()=>rows,openInquiry:id=>detail(id),createInquiryFromLead:lead=>{createForm();const f=$("inquiryForm");f.elements.lead_reference_id.value=lead["Lead Reference ID"]||"";f.elements.customer.value=lead["Visitor Company"]||"";f.elements.contact_person.value=lead["Visitor Name"]||"";f.elements.project_name.value="";$("inquiryModalTitle").textContent="Create Inquiry from Lead";$("inquiryFormMessage").textContent="Lead Reference ID terhubung: "+(lead["Lead Reference ID"]||"—");}};}
async function probeConnection(){
if(!C.SUPABASE_URL||!C.SUPABASE_PUBLISHABLE_KEY){setConnectionStatus("error","Konfigurasi Supabase tidak tersedia");return false;}setConnectionStatus("checking","Memeriksa Supabase…");let timeout;try{const controller=new AbortController();timeout=setTimeout(()=>controller.abort(),8000);const response=await fetch(C.SUPABASE_URL+"/auth/v1/health",{headers:{apikey:C.SUPABASE_PUBLISHABLE_KEY},signal:controller.signal,cache:"no-store"});clearTimeout(timeout);if(!response.ok)throw new Error("HTTP "+response.status);if(!me)setConnectionStatus("ready","Supabase dapat dijangkau · belum login");return true;}catch(e){if(!me)setConnectionStatus("error","Supabase belum dapat dijangkau");return false;}finally{clearTimeout(timeout);}}
async function reconnect(){const ok=await probeConnection();if(ok&&me){try{await refresh();}catch(e){/* refresh displays its error */}}}
function bind(){
 if($("recordYearFilter"))$("recordYearFilter").onchange=refresh;
 $("retryConnectionLogin").onclick=reconnect;$("retryConnection").onclick=reconnect;
 $("loginForm").onsubmit=async e=>{e.preventDefault();$("loginMessage").textContent="Memeriksa akun…";setConnectionStatus("checking","Memeriksa akun…");let r=await sb.auth.signInWithPassword({email:$("loginEmail").value,password:$("loginPassword").value});if(r.error){$("loginMessage").textContent=r.error.message;setConnectionStatus("error","Login gagal");return;}try{await start();}catch(err){$("loginMessage").textContent=err.message;setConnectionStatus("error","Koneksi database gagal");}};
 $("logoutButton").onclick=async()=>{await sb.auth.signOut();location.reload();};
 $("openRegister").onclick=()=>{$("registerMessage").textContent="";$("registerDialog").showModal();};
 $("registerForm").onsubmit=registerEmployee;
 $("openCreateEmployee").onclick=()=>{$("employeeForm").reset();$("employeeFormMessage").textContent="";$("employeeDialog").showModal();};
 $("employeeForm").onsubmit=createEmployee;
 $("employeeSearch").oninput=loadEmployees;$("employeeStatusFilter").onchange=loadEmployees;$("employeeDivisionFilter").onchange=loadEmployees;
 $("employeeRows").onclick=e=>{const save=e.target.closest("[data-save-employee]");const toggle=e.target.closest("[data-toggle-employee]");if(save)saveEmployee(save.dataset.saveEmployee);if(toggle)toggleEmployee(toggle.dataset.toggleEmployee,toggle.dataset.active==="true");};
 $("changePasswordForm").onsubmit=changePassword;

 document.addEventListener("dblclick",e=>{const row=e.target.closest("tr[data-open]");if(row)detail(row.dataset.open);});
 document.addEventListener("click",e=>{const tab=e.target.closest("[data-inquiry-view]");if(tab){inquiryView=tab.dataset.inquiryView;renderInquiries();}});
 document.addEventListener("click",e=>{const card=e.target.closest(".inquiry-timeline-card[data-open]");if(card)detail(card.dataset.open);});
 document.addEventListener("click",e=>{let b=e.target.closest("[data-action=new-inquiry]");if(b)createForm();let c=e.target.closest("[data-close]");if(c)$(c.dataset.close).close();});
 $("inquiryForm").onsubmit=submitInquiry;$("inquirySearch").oninput=renderInquiries;$("statusFilter").onchange=renderInquiries;$("typeFilter").onchange=renderInquiries;$("inquiryDateFrom").onchange=refresh;$("inquiryDateTo").onchange=refresh;$("managementForm").onsubmit=submitManagement;$("fileUploadForm").onsubmit=upload;$("quotationUploadForm").onsubmit=uploadQuotation;
 document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===b));document.querySelectorAll(".tab-panel").forEach(p=>p.hidden=p.id!=="tab-"+b.dataset.tab);});
 $("refreshDashboard").onclick=async()=>{try{await refresh();}catch(e){/* refresh displays its error */}};$("refreshActivities").onclick=loadSalesActivities;["visitYearFilter","visitDateFrom","visitDateTo"].forEach(id=>$(id)?.addEventListener("change",loadSalesActivities));$("activityVehicleType").onchange=e=>{const company=e.target.value==="COMPANY";$("companyVehicleFields").hidden=!company;$("activityVehicleSelect").required=company;};
 $("activityForm").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),original=button?.textContent||"＋ Booking Kendaraan";const v=Object.fromEntries(new FormData(form).entries());if(v.vehicle_type==="PRIVATE")v.vehicle_id=null;if(button){button.disabled=true;button.innerHTML='<span class="leads-spinner" aria-hidden="true"></span> Menyimpan…';}$("activityMessage").textContent="Menyimpan jadwal dan memproses booking…";try{const {data,error}=await sb.rpc("create_sales_activity",{p_data:v});if(error)throw error;$("activityMessage").textContent=data?.booking_id?"Jadwal tersimpan dan kendaraan berhasil dibooking.":"Jadwal aktivitas tersimpan.";form.reset();form.elements.visit_date.value=todayLocal();$("activityVehicleType").value="COMPANY";$("companyVehicleFields").hidden=false;$("activityVehicleSelect").required=true;await loadSalesActivities();}catch(err){$("activityMessage").textContent=err.message||"Gagal menyimpan booking.";}finally{if(button){button.disabled=false;button.textContent=original;}}};
 $("activityRows").addEventListener("change",e=>{if(e.target.matches("[data-odometer]"))uploadOdometerPhoto(e.target);});
 $("exportCsv").onclick=()=>{let csv=[["Prospect","Project","Customer","Product / Project","Requester Department","Kind of Works","Inquiry Rank","Project Rank","Quotation Status","Project Status","Engineering Cost Estimate IDR","Quotation Release Value IDR","PO Value IDR","Deadline","Estimated Value IDR"],...rows.map(x=>[x.prospect_no,x.project_no||"",x.customer,x.project_name,x.requester_department,x.work_type,x.inquiry_rank||"",x.project_rank||"",x.quotation_status,x.project_status,x.engineering_cost_estimate||"",x.quotation_release_value||"",x.po_value||"",x.deadline||"",x.estimated_value||""])].map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");let a=document.createElement("a"),url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.href=url;a.download="salesapp-report.csv";a.click();URL.revokeObjectURL(url);};
}
if(!C.SUPABASE_URL||!C.SUPABASE_PUBLISHABLE_KEY){$("loginMessage").textContent="Konfigurasi belum tersedia. Muat ulang halaman atau periksa deployment GitHub Pages.";setConnectionStatus("error","Konfigurasi Supabase tidak tersedia");}
else if(!window.supabase?.createClient){$("loginMessage").textContent="Library Supabase gagal dimuat. Periksa koneksi internet lalu muat ulang.";setConnectionStatus("error","Library Supabase gagal dimuat");}
else{sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});exposeAppApi();bind();probeConnection();start().catch(e=>{$("loginMessage").textContent=e.message;setConnectionStatus("error","Gagal memulihkan sesi");});}
})();