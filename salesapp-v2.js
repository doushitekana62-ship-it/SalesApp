(()=>{"use strict";
const C=window.SALESAPP_CONFIG||{},$=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let sb,me,rows=[],staff=[],current=null;
const roles=()=>me?.role||"",manager=()=>["ADMIN","MANAGEMENT","DIRECTOR"].includes(roles());
const msg=(s,bad=false)=>{const n=$("appNotice");n.hidden=!s;n.textContent=s;n.className="notice"+(bad?" error":"");};
const pill=s=>'<span class="status-pill status-'+esc(s)+'">'+esc(({PROSPECT:"Prospect",IN_PROGRESS:"In Progress",QUOTATION_SENT:"Quotation Sent",AWAITING_CUSTOMER:"Awaiting Customer",NEW_ORDER:"New Order",REPEAT_ORDER:"Repeat Order",LOSS_ORDER:"Loss Order"})[s]||s)+'</span>';
const date=s=>s?new Date(s+"T00:00:00").toLocaleDateString("id-ID"):"—";
const empty=(id,n)=>$(id).innerHTML='<tr><td class="empty" colspan="'+n+'">Belum ada data.</td></tr>';
const opt=(id,arr,selected)=>{const e=$(id);if(e)e.innerHTML='<option value="">— Pilih —</option>'+arr.map(p=>'<option value="'+p.id+'" '+(p.id===selected?"selected":"")+'>'+esc(p.full_name)+" · "+esc(p.division)+"</option>").join("");};
async function loadStaff(){let r=await sb.from("profiles").select("id,full_name,role,division,is_active").eq("is_active",true).order("full_name");if(r.error)throw r.error;staff=r.data||[];["salesPicSelect","maintenancePicSelect","detailSalesPic","detailMaintenancePic","detailEngineeringPic","detailPlannerPic"].forEach(id=>opt(id,staff,id==="salesPicSelect"?me.id:null));}
async function loadRows(){let r=await sb.from("inquiries").select("*,creator:profiles!inquiries_created_by_fkey(full_name,division),sales_pic:profiles!inquiries_sales_pic_id_fkey(full_name),maintenance_pic:profiles!inquiries_maintenance_pic_id_fkey(full_name)").order("updated_at",{ascending:false}).limit(1000);if(r.error)throw r.error;rows=r.data||[];renderAll();}
function chart(id,list){let counts={};list.forEach(x=>counts[x.status||x.inquiry_type]=(counts[x.status||x.inquiry_type]||0)+1);let max=Math.max(1,...Object.values(counts));$(id).innerHTML=Object.entries(counts).map(([k,n])=>'<div class="chart-row"><span>'+esc(k)+'</span><div class="chart-track"><div class="chart-fill" style="width:'+(n/max*100)+'%"></div></div><b class="chart-value">'+n+'</b></div>').join("")||'<div class="empty">Belum ada data.</div>';}
function tr(x){return '<tr data-open="'+x.id+'" title="Klik dua kali untuk membuka detail"><td>'+esc(x.project_no||x.loss_no||x.prospect_no)+'</td><td>'+esc(x.customer)+'</td><td>'+esc(x.project_name)+'</td><td>'+esc(x.creator?.full_name||"—")+'<small class="cell-sub">'+esc(x.requester_department||"—")+'</small></td><td>'+esc(x.work_type||"—")+'</td><td>'+esc(x.inquiry_rank||"—")+' / '+esc(x.project_rank||"—")+'</td><td>'+pill(x.status)+'</td><td>'+date(x.deadline)+'</td></tr>';}
function money(v){return "Rp "+Number(v||0).toLocaleString("id-ID",{maximumFractionDigits:0});}
function barChart(id,items,isMoney=false){const el=$(id);if(!el)return;const max=Math.max(1,...items.map(x=>Number(x.value)||0));el.innerHTML=items.map(x=>'<div class="chart-row analytics-row"><span>'+esc(x.label)+'</span><div class="chart-track"><div class="chart-fill" style="width:'+Math.max(0,(Number(x.value)||0)/max*100)+'%"></div></div><b class="chart-value">'+(isMoney?money(x.value):Number(x.value||0).toLocaleString("id-ID"))+'</b></div>').join("")||'<div class="empty">Belum ada data.</div>';}
function aggregate(field,source=rows){const c={};source.forEach(x=>{const k=x[field]||"Belum ditentukan";c[k]=(c[k]||0)+1;});return Object.entries(c).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);}
function renderDashboardCharts(){
 const workTypes=["Melting Furnace","Holding Furnace","HT Furnace","Other Furnace","Dust Collector","Repair Works","Modification/Upgrade","Fuel Efficiency","Others"];
 const workProduct={};rows.forEach(x=>{const label=(x.work_type||"Others")+" · "+(x.project_name||"Product belum diisi");workProduct[label]=(workProduct[label]||0)+1;});barChart("dashboardWorkTypeChart",Object.entries(workProduct).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value).slice(0,15));
 barChart("dashboardInquiryRankChart",["AA","AB","BA","BB"].map(label=>({label,value:rows.filter(x=>x.inquiry_rank===label).length})));
 const released=rows.filter(x=>x.quotation_status==="RELEASED"),po=rows.filter(x=>["NEW_ORDER","REPEAT_ORDER"].includes(x.status)||x.project_status==="GET_ORDER");
 barChart("dashboardQuotationPoChart",[{label:"Quotation released · "+released.length+" inquiry",value:released.reduce((s,x)=>s+Number(x.quotation_release_value||0),0)},{label:"Purchase Order · "+po.length+" project",value:po.reduce((s,x)=>s+Number(x.po_value||x.quotation_release_value||x.estimated_value||0),0)}],true);
 const products={};rows.filter(x=>x.project_no).forEach(x=>{const label=(x.project_name||"Product tidak diketahui")+" · "+(x.project_rank||"No Rank");products[label]=(products[label]||0)+1;});
 barChart("dashboardProjectRankChart",Object.entries(products).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value).slice(0,15));
 barChart("dashboardRequesterChart",["SALES","MAINTENANCE","ENGINEERING","OTHERS"].map(label=>({label,value:rows.filter(x=>x.requester_department===label).length})));
 const statuses=[["UNDER_CUSTOMER_REVIEW","Under Customer Review"],["GET_ORDER","Get Order"],["LOST","Lost"],["PROJECT_CANCELLED","Project Cancelled"],["UNKNOWN_RESPONSE","Unknown Response"]];
 const statusItems=statuses.map(([key,label])=>({label,value:rows.filter(x=>x.project_status===key).reduce((s,x)=>s+Number(x.po_value||x.quotation_release_value||x.estimated_value||0),0),count:rows.filter(x=>x.project_status===key).length}));
 const qStatus=$("dashboardQuotationStatusChart");if(qStatus){const qItems=[["RELEASED","Released"],["NOT_YET_RELEASED","Not Yet Released"]].map(([key,label])=>({label,value:rows.filter(x=>x.quotation_status===key).length}));qStatus.innerHTML=qItems.map(x=>'<div class="chart-row"><span>'+esc(x.label)+'</span><div class="chart-track"><div class="chart-fill" style="width:'+(x.value/Math.max(1,...qItems.map(y=>y.value))*100)+'%"></div></div><b class="chart-value">'+x.value+'</b></div>').join("");}
 const se=$("dashboardProjectStatusChart");if(se)se.innerHTML=statusItems.map(x=>'<div class="status-amount-row"><div><strong>'+esc(x.label)+'</strong><small>'+x.count+' inquiry / project</small></div><b>'+money(x.value)+'</b></div>').join("");
 const costs={};rows.forEach(x=>{const k=x.work_type||"Others";const c=costs[k]||(costs[k]={engineering:0,quotation:0});c.engineering+=Number(x.engineering_cost_estimate||0);c.quotation+=Number(x.quotation_release_value||0);});
 const ce=$("dashboardCostQuoteChart");if(ce)ce.innerHTML=Object.entries(costs).map(([k,v])=>'<div class="cost-compare-row"><strong>'+esc(k)+'</strong><div><span>Engineering estimate</span><b>'+money(v.engineering)+'</b></div><div><span>Sales quotation release</span><b>'+money(v.quotation)+'</b></div></div>').join("")||'<div class="empty">Belum ada data.</div>';
 const totalEng=rows.reduce((s,x)=>s+Number(x.engineering_cost_estimate||0),0),totalQuote=rows.reduce((s,x)=>s+Number(x.quotation_release_value||0),0);
 if($("dashboardCostQuoteTotals"))$("dashboardCostQuoteTotals").innerHTML='<span>Total Engineering: <strong>'+money(totalEng)+'</strong></span><span>Total Quotation: <strong>'+money(totalQuote)+'</strong></span>';
}
function renderAll(){
 const active=rows.filter(x=>!["NEW_ORDER","REPEAT_ORDER","LOSS_ORDER"].includes(x.status)),q=rows.filter(x=>x.quotation_status==="RELEASED"),o=rows.filter(x=>["NEW_ORDER","REPEAT_ORDER"].includes(x.status)),l=rows.filter(x=>x.project_status==="LOST"||x.project_status==="PROJECT_CANCELLED"||x.status==="LOSS_ORDER");
 $("kpiProspect").textContent=active.length;$("kpiQuotation").textContent=q.length;$("kpiOrders").textContent=o.length;$("kpiLoss").textContent=l.length;
 renderDashboardCharts();chart("analyticsStatusChart",rows);chart("analyticsTypeChart",rows.map(x=>({inquiry_type:x.requester_department})));
 const near=rows.filter(x=>x.deadline&&!x.actual_delivery_date&&new Date(x.deadline+"T23:59:59")>=new Date()).sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,6);
 const dl=$("deadlineList");if(dl)dl.innerHTML=near.map(x=>'<div class=deadline-item><div><strong>'+esc(x.prospect_no)+' · '+esc(x.customer)+'</strong><small>'+esc(x.project_name)+'</small></div><span class=deadline-state>'+date(x.deadline)+'</span></div>').join("")||'<div class=empty>Tidak ada deadline terdekat.</div>';
 $("dashboardInquiryRows").innerHTML=rows.slice(0,7).map(x=>'<tr data-open="'+x.id+'"><td>'+esc(x.project_no||x.loss_no||x.prospect_no)+'</td><td>'+esc(x.customer)+'</td><td>'+esc(x.project_name)+'</td><td>'+esc(x.requester_department)+'</td><td>'+esc(x.inquiry_rank||"—")+' / '+esc(x.project_rank||"—")+'</td><td>'+pill(x.status)+'</td><td>'+date(x.deadline)+'</td></tr>').join("")||'<tr><td colspan=7 class=empty>Belum ada inquiry.</td></tr>';
 renderInquiries();
 const win=o.length/(o.length+l.length||1);$("analyticsProspects").textContent=rows.length;$("analyticsQuotation").textContent=q.length;$("analyticsOrder").textContent=o.length;$("analyticsWinRate").textContent=Math.round(win*100)+"%";
 const customers={};rows.forEach(x=>{let c=customers[x.customer]||(customers[x.customer]={open:0,order:0,value:0});if(["NEW_ORDER","REPEAT_ORDER"].includes(x.status))c.order++;else if(x.status!=="LOSS_ORDER")c.open++;c.value+=Number(x.estimated_value||0);});
 $("topCustomerRows").innerHTML=Object.entries(customers).sort((a,b)=>b[1].value-a[1].value).slice(0,10).map(([n,v])=>'<tr><td>'+esc(n)+'</td><td>'+v.open+'</td><td>'+v.order+'</td><td>'+money(v.value)+"</td></tr>").join("")||'<tr><td colspan=4 class=empty>Belum ada data.</td></tr>';
}
function renderInquiries(){let q=($("inquirySearch").value||"").toLowerCase(),s=$("statusFilter").value,t=$("typeFilter").value;let list=rows.filter(x=>(!s||x.status===s)&&(!t||x.requester_department===t)&&[x.prospect_no,x.project_no,x.customer,x.project_name].some(v=>String(v||"").toLowerCase().includes(q)));$("inquiryRows").innerHTML=list.map(tr).join("")||'<tr><td colspan=8 class=empty>Tidak ada data.</td></tr>';}
function page(p){document.querySelectorAll(".page-view").forEach(x=>x.hidden=x.id!=="page-"+p);document.querySelectorAll("[data-page]").forEach(x=>x.classList.toggle("active",x.dataset.page===p));const names={dashboard:"Dashboard",inquiries:"Inquiry Register",visits:"Schedule & Vehicle",analytics:"Analytics & Reports",notifications:"Notifications",users:"User Management",account:"My Account"};$("pageTitle").textContent=names[p]||"Dashboard";$("breadcrumb").textContent="WORKSPACE / "+p.toUpperCase();if(p==="visits"){const f=$("activityForm");if(!f.elements.visit_date.value)f.elements.visit_date.value=todayLocal();loadSalesActivities();}if(p==="notifications")loadNotifications();if(p==="users"&&roles()==="ADMIN")loadEmployees();if(p==="account")renderAccount();}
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
 const [v,b]=await Promise.all([
  sb.from("vehicles").select("*").eq("is_active",true).order("plate_number"),
  sb.from("customer_visits").select("*,employee:profiles!customer_visits_employee_id_fkey(full_name),booking:vehicle_bookings!vehicle_bookings_customer_visit_id_fkey(id,status,start_photo_path,end_photo_path,vehicle:vehicles(plate_number,vehicle_name))").order("visit_date",{ascending:false}).limit(150)
 ]);
 if(v.error||b.error){$("activityVehicleStatus").textContent=v.error?.message||b.error?.message;return;}
 $("activityVehicleSelect").innerHTML='<option value="">— Pilih kendaraan —</option>'+(v.data||[]).map(x=>'<option value="'+x.id+'">'+esc(x.plate_number+" · "+x.vehicle_name)+'</option>').join("");
 const booked=(b.data||[]).filter(x=>x.booking).map(x=>x.booking);
 $("activityVehicleStatus").innerHTML=(v.data||[]).map(x=>{const active=booked.find(y=>y.vehicle?.plate_number===x.plate_number&&y.status!=="SELESAI");return '<div class=vehicle-item><div><strong>'+esc(x.plate_number+" · "+x.vehicle_name)+'</strong><small>'+(active?"Dipakai / booking":"Available")+'</small></div><span class=status-pill>'+(active?esc(active.status):"AVAILABLE")+'</span></div>';}).join("")||'<div class=empty>Belum ada kendaraan master.</div>';
 $("activityRows").innerHTML=(b.data||[]).map(x=>{const k=x.booking;const vehicle=x.vehicle_type==="PRIVATE"?"Mobil pribadi":k?.vehicle?.plate_number||"—";const photos=k?'<label class="photo-action">KM awal<input type=file accept="image/jpeg,image/png,image/webp" data-odometer="start" data-booking="'+k.id+'"></label>'+(k.start_photo_path?'<small>tersimpan</small>':"")+'<label class="photo-action">KM akhir<input type=file accept="image/jpeg,image/png,image/webp" data-odometer="end" data-booking="'+k.id+'"></label>'+(k.end_photo_path?'<small>tersimpan</small>':""):'—';return '<tr><td>'+date(x.visit_date)+'</td><td>'+esc(x.employee?.full_name||"—")+'</td><td>'+esc(x.customer||"—")+'</td><td>'+esc(x.purpose)+'</td><td>'+esc(vehicle)+'</td><td>'+esc(k?.status||"PRIVATE")+'</td><td>'+photos+'</td></tr>';}).join("")||'<tr><td colspan=7 class=empty>Belum ada jadwal.</td></tr>';
}
async function uploadOdometerPhoto(input){const file=input.files?.[0],bookingId=input.dataset.booking,kind=input.dataset.odometer;if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)){msg("Foto odometer harus JPG, PNG, atau WebP.",true);return;}if(file.size>10485760){msg("Foto odometer maksimal 10 MB.",true);return;}const path=bookingId+"/"+kind+"-"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const up=await sb.storage.from("salesapp-vehicle-files").upload(path,file,{upsert:false});if(up.error){msg(up.error.message,true);return;}const {error}=await sb.rpc("update_sales_activity_odometer",{p_booking_id:bookingId,p_start_path:kind==="start"?path:"",p_end_path:kind==="end"?path:""});if(error){msg(error.message,true);return;}msg("Foto KM "+(kind==="start"?"awal":"akhir")+" berhasil disimpan.");await loadSalesActivities();}
async function loadNotifications(){let {data,error}=await sb.from("notifications").select("*").eq("recipient_id",me.id).order("created_at",{ascending:false});$("notificationList").innerHTML=error?esc(error.message):(data||[]).map(n=>'<article class=notification-item><strong>'+esc(n.title)+'</strong><p>'+esc(n.message)+'</p><small>'+new Date(n.created_at).toLocaleString("id-ID")+"</small></article>").join("")||'<div class=empty>Tidak ada notifikasi.</div>';$("notificationBadge").textContent=(data||[]).filter(x=>!x.read_at).length||"";}
async function refresh(){msg("Memuat data…");try{await loadStaff();await loadRows();msg("Data berhasil diperbarui.");}catch(e){msg(e.message,true);}}
async function start(){let {data:{session}}=await sb.auth.getSession();if(!session)return;let {data,error}=await sb.from("profiles").select("id,full_name,email,role,division,is_active,employee_code,assigned_pic_name").eq("id",session.user.id).single();if(error||!data?.is_active){await sb.auth.signOut();$("loginMessage").textContent="Profil belum aktif. Hubungi Admin.";return;}me=data;$("adminUsersNav").hidden=me.role!=="ADMIN";$("loginView").hidden=true;$("appView").hidden=false;$("userName").textContent=me.full_name;$("userRole").textContent=me.role+" · "+me.division;$("userAvatar").textContent=me.full_name.slice(0,1).toUpperCase();await refresh();page("dashboard");}
function bind(){
 $("loginForm").onsubmit=async e=>{e.preventDefault();$("loginMessage").textContent="Memeriksa akun…";let r=await sb.auth.signInWithPassword({email:$("loginEmail").value,password:$("loginPassword").value});if(r.error){$("loginMessage").textContent=r.error.message;return;}await start();};
 $("logoutButton").onclick=async()=>{await sb.auth.signOut();location.reload();};
 $("openRegister").onclick=()=>{$("registerMessage").textContent="";$("registerDialog").showModal();};
 $("registerForm").onsubmit=registerEmployee;
 $("openCreateEmployee").onclick=()=>{$("employeeForm").reset();$("employeeFormMessage").textContent="";$("employeeDialog").showModal();};
 $("employeeForm").onsubmit=createEmployee;
 $("employeeSearch").oninput=loadEmployees;$("employeeStatusFilter").onchange=loadEmployees;$("employeeDivisionFilter").onchange=loadEmployees;
 $("employeeRows").onclick=e=>{const save=e.target.closest("[data-save-employee]");const toggle=e.target.closest("[data-toggle-employee]");if(save)saveEmployee(save.dataset.saveEmployee);if(toggle)toggleEmployee(toggle.dataset.toggleEmployee,toggle.dataset.active==="true");};
 $("changePasswordForm").onsubmit=changePassword;
 $("mainNav").onclick=e=>{let b=e.target.closest("[data-page]");if(b)page(b.dataset.page);};
 document.addEventListener("dblclick",e=>{const row=e.target.closest("tr[data-open]");if(row)detail(row.dataset.open);});
 document.addEventListener("click",e=>{let b=e.target.closest("[data-action=new-inquiry]");if(b)createForm();let d=e.target.closest("[data-open]");if(d)detail(d.dataset.open);let c=e.target.closest("[data-close]");if(c)$(c.dataset.close).close();});
 $("inquiryForm").onsubmit=submitInquiry;$("inquirySearch").oninput=renderInquiries;$("statusFilter").onchange=renderInquiries;$("typeFilter").onchange=renderInquiries;$("managementForm").onsubmit=submitManagement;$("fileUploadForm").onsubmit=upload;
 document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===b));document.querySelectorAll(".tab-panel").forEach(p=>p.hidden=p.id!=="tab-"+b.dataset.tab);});
 $("refreshDashboard").onclick=refresh;$("activityVehicleType").onchange=e=>{const company=e.target.value==="COMPANY";$("companyVehicleFields").hidden=!company;$("activityVehicleSelect").required=company;};
 $("activityForm").onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries());if(v.vehicle_type==="PRIVATE")v.vehicle_id=null;$("activityMessage").textContent="Menyimpan jadwal…";const {data,error}=await sb.rpc("create_sales_activity",{p_data:v});$("activityMessage").textContent=error?.message||(data?.booking_id?"Jadwal tersimpan dan kendaraan berhasil dibooking.":"Jadwal aktivitas tersimpan.");if(!error){e.currentTarget.reset();e.currentTarget.elements.visit_date.value=todayLocal();$("activityVehicleType").value="COMPANY";$("companyVehicleFields").hidden=false;$("activityVehicleSelect").required=true;await loadSalesActivities();}};
 $("activityRows").addEventListener("change",e=>{if(e.target.matches("[data-odometer]"))uploadOdometerPhoto(e.target);});
 $("exportCsv").onclick=()=>{let csv=[["Prospect","Project","Customer","Project Name","Type","Status","Deadline","Estimated Value"],...rows.map(x=>[x.prospect_no,x.project_no||"",x.customer,x.project_name,x.inquiry_type,x.status,x.deadline||"",x.estimated_value||""])].map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");let a=document.createElement("a"),url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.href=url;a.download="salesapp-report.csv";a.click();URL.revokeObjectURL(url);};
}
if(!C.SUPABASE_URL||!C.SUPABASE_PUBLISHABLE_KEY){$("loginMessage").textContent="Konfigurasi belum tersedia. Tambahkan Repository Variables SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY.";}
else if(!window.supabase?.createClient){$("loginMessage").textContent="Library Supabase gagal dimuat.";}
else{sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_PUBLISHABLE_KEY);bind();start().catch(e=>$("loginMessage").textContent=e.message);}
})();