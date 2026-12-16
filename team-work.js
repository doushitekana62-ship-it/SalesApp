/* Employee Daily Overview and Reminder Center.
   Personal reminders stay in this browser. Team reminders use Supabase.
   Exact-time delivery/status automation requires a scheduled worker and is not
   represented as active by this client-only module. */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LOCAL_KEY="ipm-personal-reminders-v1";
let sb=null,me=null,ready=false;
const localDate=d=>{const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);return x.toISOString().slice(0,10);};
let planWeekStart=(()=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d;})();
const isoLocal=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const workWeek=()=>{const monday=new Date(planWeekStart);monday.setHours(12,0,0,0);const friday=new Date(monday);friday.setDate(monday.getDate()+4);return {min:isoLocal(monday),max:isoLocal(friday)};};
let visiblePlans=[];
const msg=(id,text,bad=false)=>{const el=$(id);if(el){el.textContent=text;el.dataset.state=bad?"error":"ok";}};
const dateLabel=v=>new Date(v+"T00:00:00").toLocaleDateString("id-ID",{weekday:"short",day:"2-digit",month:"short",year:"numeric"});
const canPlan=()=>me&&me.is_active!==false&&me.role!=="PENDING";
const localRead=()=>{try{return JSON.parse(localStorage.getItem(LOCAL_KEY)||"[]");}catch{return[];}};
const localWrite=x=>localStorage.setItem(LOCAL_KEY,JSON.stringify(x));
function renderPersonal(){
 const rows=localRead().sort((a,b)=>a.event_at.localeCompare(b.event_at));
 $("personalReminderList").innerHTML=rows.map(x=>{
  const status=x.status||(new Date(x.event_at).getTime()<Date.now()?"COMPLETED":"SCHEDULED");
  return '<article class="notification-item"><strong>'+esc(x.title)+'</strong><p>'+esc(x.memo||"")+'</p><small>'+new Date(x.event_at).toLocaleString("id-ID")+' · '+esc(x.reminder_type)+' · '+esc(status)+'</small><button class="btn small secondary" data-delete-personal="'+esc(x.id)+'">Hapus</button></article>';
 }).join("")||'<div class="empty">Belum ada pengingat pribadi di browser ini.</div>';
  window.dispatchEvent(new Event("kaizen-reminders-updated"));
}
async function loadPlans(){
 if(!sb||!me)return;
 const range=workWeek(),today=localDate(new Date()),dates=[],start=new Date(range.min+"T12:00:00");
 for(let i=0;i<5;i++){const d=new Date(start);d.setDate(start.getDate()+i);dates.push(isoLocal(d));}
 const [staffResult,planResult]=await Promise.all([
  sb.from("profiles").select("id,employee_code,full_name,role").eq("is_active",true).order("full_name"),
  sb.from("employee_daily_plans").select("id,employee_id,plan_date,activity_type,plan_text,updated_at").gte("plan_date",range.min).lte("plan_date",range.max)
 ]);
 if(staffResult.error||planResult.error){msg("dailyPlanMessage",staffResult.error?.message||planResult.error?.message,true);return;}
 const staff=staffResult.data||[],plans=planResult.data||[];visiblePlans=plans;
 const monday=new Date(range.min+"T12:00:00"),friday=new Date(range.max+"T12:00:00");
 $("planWeekLabel").textContent=monday.toLocaleDateString("id-ID",{day:"numeric",month:"short"})+" – "+friday.toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"});
 $("dailyPlanHead").innerHTML="";
 const todayPlan=plans.filter(x=>x.plan_date===today);
 $("dailyPlanRows").innerHTML=staff.map(employee=>{const plan=todayPlan.find(x=>x.employee_id===employee.id),submitted=!!plan,own=employee.id===me.id,shortId=String(employee.employee_code||"—");return '<article class="employee-overview-card '+(submitted?"is-active-today":"is-idle-today")+'" data-employee-plan-card="'+employee.id+'" tabindex="0" role="button" aria-label="Detail aktivitas '+esc(employee.full_name)+'"><div class="employee-card-avatar">♙</div><div class="employee-card-identity"><strong>'+esc(employee.full_name)+'</strong><small>ID: '+esc(shortId)+'</small><small>'+esc(employee.role)+'</small></div><span class="employee-card-state">'+(submitted?esc(plan.activity_type||"Aktivitas hari ini"):"Belum mengisi")+(submitted?'<small class="employee-card-summary">'+esc(plan.plan_text.slice(0,92))+(plan.plan_text.length>92?"…":"")+'</small>':"")+'</span>'+(own?'<button type="button" class="employee-card-add" data-new-plan-date="'+today+'">'+(submitted?"Lihat / Edit":"Isi aktivitas")+'</button>':"")+'</article>';}).join("")||'<div class="empty">Belum ada karyawan aktif.</div>';
 const form=$("dailyPlanForm");
 if(form){form.elements.plan_date.min=range.min;form.elements.plan_date.max=range.max;if(!form.elements.plan_date.value||form.elements.plan_date.value<range.min||form.elements.plan_date.value>range.max)form.elements.plan_date.value=today>=range.min&&today<=range.max?today:range.min;form.hidden=!canPlan();}
}
function clearPlanEdit(){const f=$("dailyPlanForm");if(!f)return;delete f.dataset.editId;f.reset();f.elements.plan_date.disabled=false;const range=workWeek();f.elements.plan_date.min=range.min;f.elements.plan_date.max=range.max;const today=localDate(new Date());f.elements.plan_date.value=today>=range.min&&today<=range.max?today:range.min;$("dailyPlanSubmit").textContent="Simpan rencana";$("cancelDailyPlanEdit").hidden=true;}
function editPlan(plan){if(!plan||plan.employee_id!==me.id){msg("dailyPlanMessage","Anda hanya dapat mengedit rencana kerja milik akun sendiri.",true);return;}const f=$("dailyPlanForm");f.dataset.editId=plan.id;f.elements.plan_date.value=plan.plan_date;f.elements.plan_date.disabled=true;f.elements.activity_type.value=plan.activity_type||"Di kantor";f.elements.plan_text.value=plan.plan_text;$("dailyPlanSubmit").textContent="Simpan perubahan";$("cancelDailyPlanEdit").hidden=false;msg("dailyPlanMessage","Mode edit aktif. Hanya isi rencana kerja yang akan diperbarui.");f.scrollIntoView({behavior:"smooth",block:"center"});}
async function loadTeamReminders(){
 if(!sb||!me)return;
 const {data,error}=await sb.from("team_reminders").select("id,created_by,title,memo,reminder_type,event_at,notify_rule,status,participants:team_reminder_participants(participant_id,participant:profiles!team_reminder_participants_participant_id_fkey(full_name))").order("event_at",{ascending:true}).limit(100);
 if(error){$("teamReminderList").innerHTML='<div class="empty">'+esc(error.message)+'</div>';return;}
 $("teamReminderList").innerHTML=(data||[]).map(x=>{
  const elapsed=new Date(x.event_at).getTime()<Date.now()&&x.status==="SCHEDULED";
  const names=(x.participants||[]).map(p=>p.participant?.full_name).filter(Boolean).join(", ");
  const owner=x.created_by===me.id||["ADMIN","MANAGEMENT","DIRECTOR"].includes(me.role);
  const actions=owner&&x.status==="SCHEDULED"?'<div class="table-actions"><button class="btn small secondary" data-edit-team="'+x.id+'">Edit</button><button class="btn small secondary" data-team-status="'+x.id+'" data-status="COMPLETED">Complete</button><button class="btn small secondary" data-team-status="'+x.id+'" data-status="CANCELLED">Cancel</button></div>':"";
  return '<article class="notification-item"><strong>'+esc(x.title)+'</strong><p>'+esc(x.memo||"")+'</p><small>'+new Date(x.event_at).toLocaleString("id-ID")+' · '+esc(x.reminder_type)+' · '+esc(x.status)+(elapsed?" · Waktu terlewati; menunggu scheduler":"")+'</small><small>Peserta: '+esc(names||"—")+'</small>'+actions+'</article>';
 }).join("")||'<div class="empty">Belum ada pengingat tim.</div>';
  window.dispatchEvent(new Event("kaizen-reminders-updated"));
}
async function loadParticipants(){if(!sb||!me)return;const {data,error}=await sb.from("profiles").select("id,full_name,role").eq("is_active",true).order("full_name");if(error){msg("teamReminderMessage",error.message,true);return;}$("reminderParticipantOptions").innerHTML=(data||[]).filter(p=>p.id!==me.id).map(p=>'<label class="participant-option" data-participant-search="'+esc((p.full_name+" "+p.role).toLowerCase())+'"><input type="checkbox" name="reminderParticipant" value="'+esc(p.id)+'"><span><strong>'+esc(p.full_name)+'</strong><small>'+esc(p.role)+'</small></span></label>').join("")||'<span class="muted">Tidak ada member lain yang aktif.</span>';renderParticipantTags();}
function renderParticipantTags(){const checked=[...document.querySelectorAll('input[name="reminderParticipant"]:checked')];$("reminderParticipantTags").innerHTML=checked.map(x=>'<span class="participant-tag">'+esc(x.parentElement.querySelector("strong")?.textContent||"Member")+'<button type="button" data-remove-participant="'+esc(x.value)+'" aria-label="Hapus peserta">×</button></span>').join("")||'<span class="muted">Belum ada peserta dipilih.</span>';}
function setReminderParticipants(ids){const selected=new Set(ids||[]);document.querySelectorAll('input[name="reminderParticipant"]').forEach(x=>x.checked=selected.has(x.value));renderParticipantTags();}
function personalNotifyAt(x){
 const eventAt=new Date(x.event_at),rule=x.notify_rule||"MORNING";
 if(rule==="AT_TIME")return eventAt;
 if(rule==="15_MIN")return new Date(eventAt.getTime()-15*60000);
 if(rule==="30_MIN")return new Date(eventAt.getTime()-30*60000);
 if(rule==="1_HOUR")return new Date(eventAt.getTime()-60*60000);
 if(rule==="1_DAY")return new Date(eventAt.getTime()-24*60*60000);
 const morning=new Date(eventAt);morning.setHours(8,0,0,0);return morning;
}
function checkPersonalReminders(){
 const now=Date.now(),items=localRead();let changed=false;
 for(const x of items){
  const eventAt=new Date(x.event_at).getTime();
  if(eventAt<=now&&x.status==="SCHEDULED"){x.status="COMPLETED";changed=true;continue;}
  const prefs=window.KAIZEN_REMINDER_PREFS||{};
  if(x.status==="SCHEDULED"&&!x.notified&&prefs.browser!==false&&personalNotifyAt(x).getTime()<=now&&eventAt>now){
   if("Notification" in window&&Notification.permission==="granted"){
    try{new Notification(x.title,{body:x.memo||"Pengingat SWIF ASIA"});x.notified=true;changed=true;}catch{}
   }
  }
 }
 if(changed){localWrite(items);renderPersonal();}
}
function bind(){
 const planForm=$("dailyPlanForm");
if(planForm)planForm.onsubmit=async e=>{
 e.preventDefault();if(!canPlan())return;
 const v=Object.fromEntries(new FormData(planForm).entries()),range=workWeek(),planDate=planForm.elements.plan_date.value;
 if(planDate<range.min||planDate>range.max){msg("dailyPlanMessage","Tanggal harus berada dalam minggu yang sedang ditampilkan.",true);return;}
 const weekday=new Date(planDate+"T12:00:00").getDay();if(weekday===0||weekday===6){msg("dailyPlanMessage","Rencana kerja hanya dapat dibuat untuk Senin–Jumat.",true);return;}
 const button=$("dailyPlanSubmit");button.disabled=true;button.textContent="Menyimpan…";
 try{let result;if(planForm.dataset.editId){result=await sb.from("employee_daily_plans").update({activity_type:v.activity_type,plan_text:v.plan_text.trim(),updated_at:new Date().toISOString()}).eq("id",planForm.dataset.editId).eq("employee_id",me.id).select("id").maybeSingle();if(!result.error&&!result.data)throw new Error("Rencana tidak ditemukan atau bukan milik akun Anda.");}else result=await sb.from("employee_daily_plans").upsert({employee_id:me.id,plan_date:v.plan_date,activity_type:v.activity_type,plan_text:v.plan_text.trim(),updated_at:new Date().toISOString()},{onConflict:"employee_id,plan_date"});if(result.error)throw result.error;msg("dailyPlanMessage",planForm.dataset.editId?"Rencana kerja berhasil diperbarui.":"Rencana kerja berhasil disimpan.");clearPlanEdit();await loadPlans();}catch(err){msg("dailyPlanMessage",err.message||"Gagal menyimpan rencana kerja.",true);}finally{button.disabled=false;button.textContent=planForm.dataset.editId?"Simpan perubahan":"Simpan rencana";}
};
$("dailyPlanRows")?.addEventListener("click",e=>{const edit=e.target.closest("[data-edit-plan]"),add=e.target.closest("[data-new-plan-date]");if(edit)editPlan(visiblePlans.find(x=>x.id===edit.dataset.editPlan));if(add){clearPlanEdit();planForm.elements.plan_date.value=add.dataset.newPlanDate;planForm.elements.plan_text.focus();}});
const showEmployeePlanDetail=card=>{const employeeId=card?.dataset.employeePlanCard;const plan=visiblePlans.find(x=>x.employee_id===employeeId&&x.plan_date===localDate(new Date()));const employeeName=card?.querySelector(".employee-card-identity strong")?.textContent||"Karyawan";$("employeePlanDetailName").textContent=employeeName;$("employeePlanDetailMeta").textContent=plan?dateLabel(plan.plan_date)+" · "+(plan.activity_type||"Aktivitas"):"Belum ada aktivitas hari ini";$("employeePlanDetailBody").innerHTML=plan?'<div class="employee-plan-detail-type">'+esc(plan.activity_type||"Di kantor")+'</div><p class="employee-plan-detail-text">'+esc(plan.plan_text).replace(/\n/g,"<br>")+'</p><small>Terakhir diperbarui: '+(plan.updated_at?new Date(plan.updated_at).toLocaleString("id-ID"):"—")+'</small>':'<p class="muted">Member ini belum mengisi rencana kerja untuk hari ini.</p>';$("employeePlanDetailDialog").showModal();};
$("dailyPlanRows")?.addEventListener("dblclick",e=>{const card=e.target.closest("[data-employee-plan-card]");if(card)showEmployeePlanDetail(card);});
$("dailyPlanRows")?.addEventListener("keydown",e=>{const card=e.target.closest("[data-employee-plan-card]");if(card&&(e.key==="Enter"||e.key===" ")){e.preventDefault();showEmployeePlanDetail(card);}});
$("cancelDailyPlanEdit")?.addEventListener("click",()=>{clearPlanEdit();msg("dailyPlanMessage","Mode edit dibatalkan.");});
$("refreshDailyPlans")?.addEventListener("click",loadPlans);
$("planWeekPrev")?.addEventListener("click",()=>{planWeekStart.setDate(planWeekStart.getDate()-7);clearPlanEdit();loadPlans();});
$("planWeekNext")?.addEventListener("click",()=>{planWeekStart.setDate(planWeekStart.getDate()+7);clearPlanEdit();loadPlans();});
$("planWeekCurrent")?.addEventListener("click",()=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));planWeekStart=d;clearPlanEdit();loadPlans();});
$("personalReminderForm")?.addEventListener("submit",async e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries());
  const items=localRead();items.push({id:crypto.randomUUID(),...v,created_at:new Date().toISOString(),status:"SCHEDULED",notified:false});localWrite(items);if("Notification" in window&&Notification.permission==="default")await Notification.requestPermission();e.currentTarget.reset();msg("personalReminderMessage","Pengingat tersimpan di browser ini. Notifikasi hanya berjalan saat browser/aplikasi aktif.");renderPersonal();checkPersonalReminders();
 });
 $("personalReminderList")?.addEventListener("click",e=>{
  const b=e.target.closest("[data-delete-personal]");if(!b)return;
  localWrite(localRead().filter(x=>x.id!==b.dataset.deletePersonal));renderPersonal();
 });
 $("teamReminderForm")?.addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f).entries());
  const participantIds=[...document.querySelectorAll('input[name="reminderParticipant"]:checked')].map(o=>o.value);
  const eventAt=new Date(v.event_at);
  if(Number.isNaN(eventAt.getTime())||eventAt.getTime()<=Date.now()){msg("teamReminderMessage","Pilih waktu pengingat yang masih akan datang.",true);return;}
  msg("teamReminderMessage","Menyimpan pengingat tim…");
  const payload={title:v.title.trim(),memo:v.memo||null,reminder_type:v.reminder_type,event_at:eventAt.toISOString(),notify_rule:v.notify_rule};
  const editId=f.dataset.editId;let reminderId=editId,oldIds=[];
  if(editId){
   const old=await sb.from("team_reminder_participants").select("participant_id").eq("reminder_id",editId);
   if(old.error){msg("teamReminderMessage",old.error.message,true);return;}
   oldIds=(old.data||[]).map(x=>x.participant_id);
   const {error}=await sb.from("team_reminders").update(payload).eq("id",editId);
   if(error){msg("teamReminderMessage",error.message,true);return;}
  }else{
   const {data,error}=await sb.from("team_reminders").insert({created_by:me.id,...payload}).select("id").single();
   if(error){msg("teamReminderMessage",error.message,true);return;}
   reminderId=data.id;
  }
  const desired=[...new Set([me.id,...participantIds])];
  const removed=oldIds.filter(id=>!desired.includes(id)),added=desired.filter(id=>!oldIds.includes(id));
  if(removed.length){
   const del=await sb.from("team_reminder_participants").delete().eq("reminder_id",reminderId).in("participant_id",removed);
   if(del.error){msg("teamReminderMessage","Pengingat tersimpan, tetapi peserta lama belum diperbarui: "+del.error.message,true);return;}
  }
  if(added.length){
   const p=await sb.from("team_reminder_participants").insert(added.map(participant_id=>({reminder_id:reminderId,participant_id})));
   if(p.error){msg("teamReminderMessage","Pengingat tersimpan, peserta belum lengkap: "+p.error.message,true);await loadTeamReminders();return;}
  }
  f.reset();delete f.dataset.editId;setReminderParticipants([]);$("reminderParticipantSearch").value="";msg("teamReminderMessage",editId?"Pengingat tim diperbarui.":"Pengingat tim tersimpan.");await loadTeamReminders();
 });
 $("reminderParticipantSearch")?.addEventListener("input",e=>{const term=e.target.value.trim().toLowerCase();document.querySelectorAll("[data-participant-search]").forEach(x=>x.hidden=!x.dataset.participantSearch.includes(term));});
$("reminderParticipantOptions")?.addEventListener("change",renderParticipantTags);
$("reminderParticipantTags")?.addEventListener("click",e=>{const b=e.target.closest("[data-remove-participant]");if(!b)return;const box=[...document.querySelectorAll('input[name="reminderParticipant"]')].find(x=>x.value===b.dataset.removeParticipant);if(box)box.checked=false;renderParticipantTags();});
$("teamReminderList")?.addEventListener("click",async e=>{
  const edit=e.target.closest("[data-edit-team]"),status=e.target.closest("[data-team-status]");
  if(edit){
   const {data,error}=await sb.from("team_reminders").select("*,participants:team_reminder_participants(participant_id)").eq("id",edit.dataset.editTeam).single();
   if(error){msg("teamReminderMessage",error.message,true);return;}
   const f=$("teamReminderForm"),x=data;f.dataset.editId=x.id;
   f.elements.title.value=x.title;f.elements.memo.value=x.memo||"";f.elements.reminder_type.value=x.reminder_type;f.elements.notify_rule.value=x.notify_rule;
   const d=new Date(x.event_at);f.elements.event_at.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
   setReminderParticipants((x.participants||[]).map(p=>p.participant_id));
   msg("teamReminderMessage","Mode edit aktif. Simpan untuk memperbarui pengingat.");
  }
  if(status){
   const {error}=await sb.from("team_reminders").update({status:status.dataset.status}).eq("id",status.dataset.teamStatus);
   if(error){msg("teamReminderMessage",error.message,true);return;}
   msg("teamReminderMessage","Status pengingat diperbarui.");await loadTeamReminders();
  }
 });
 $("refreshReminders")?.addEventListener("click",async()=>{renderPersonal();await loadTeamReminders();});
}
function init(){
 if(ready)return;
 const app=window.KAIZEN_APP;sb=app?.getClient?.();me=app?.getProfile?.();
 if(!sb||!me)return;
 ready=true;bind();renderPersonal();checkPersonalReminders();window.setInterval(checkPersonalReminders,30000);loadParticipants();loadPlans();loadTeamReminders();
 document.addEventListener("click",e=>{
  const nav=e.target.closest('#mainNav [data-page]');
  if(nav?.dataset.page==="visits")loadPlans();
  if(nav?.dataset.page==="reminders"){renderPersonal();loadParticipants();loadTeamReminders();}
 });
}
document.addEventListener("DOMContentLoaded",()=>{
 init();
 const timer=setInterval(()=>{init();if(ready)clearInterval(timer);},500);
});
})();
