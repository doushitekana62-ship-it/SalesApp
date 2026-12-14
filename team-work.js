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
const workWeek=()=>{
 const now=new Date(), day=now.getDay();
 const monday=new Date(now);monday.setHours(0,0,0,0);
 if(day===0||day===6)monday.setDate(monday.getDate()+(day===6?2:1));
 else monday.setDate(monday.getDate()-(day-1));
 const friday=new Date(monday);friday.setDate(friday.getDate()+4);
 return {min:localDate(monday),max:localDate(friday)};
};
const msg=(id,text,bad=false)=>{const el=$(id);if(el){el.textContent=text;el.dataset.state=bad?"error":"ok";}};
const dateLabel=v=>new Date(v+"T00:00:00").toLocaleDateString("id-ID",{weekday:"short",day:"2-digit",month:"short",year:"numeric"});
const canPlan=()=>me&&["SALES","MAINTENANCE","ENGINEERING","PLANNER","ADMIN"].includes(me.role);
const localRead=()=>{try{return JSON.parse(localStorage.getItem(LOCAL_KEY)||"[]");}catch{return[];}};
const localWrite=x=>localStorage.setItem(LOCAL_KEY,JSON.stringify(x));
function renderPersonal(){
 const rows=localRead().sort((a,b)=>a.event_at.localeCompare(b.event_at));
 $("personalReminderList").innerHTML=rows.map(x=>{
  const passed=new Date(x.event_at).getTime()<Date.now();
  return '<article class="notification-item"><strong>'+esc(x.title)+'</strong><p>'+esc(x.memo||"")+'</p><small>'+new Date(x.event_at).toLocaleString("id-ID")+' · '+esc(x.reminder_type)+' · '+(passed?"Elapsed":"Scheduled")+'</small><button class="btn small secondary" data-delete-personal="'+esc(x.id)+'">Hapus</button></article>';
 }).join("")||'<div class="empty">Belum ada pengingat pribadi di browser ini.</div>';
}
async function loadPlans(){
 if(!sb||!me)return;
 const range=workWeek(),today=localDate(new Date());
 const [staffResult,planResult]=await Promise.all([
  sb.from("profiles").select("id,full_name,role").eq("is_active",true).in("role",["SALES","MAINTENANCE","ENGINEERING","PLANNER","ADMIN"]).order("full_name"),
  sb.from("employee_daily_plans").select("id,employee_id,plan_date,plan_text,updated_at").gte("plan_date",range.min).lte("plan_date",range.max)
 ]);
 if(staffResult.error||planResult.error){msg("dailyPlanMessage",staffResult.error?.message||planResult.error?.message,true);return;}
 const staff=staffResult.data||[],plans=planResult.data||[],dates=[];
 const start=new Date(range.min+"T00:00:00");
 for(let i=0;i<5;i++){const d=new Date(start);d.setDate(start.getDate()+i);dates.push(localDate(d));}
 const rows=[];
 for(const date of dates){
  for(const employee of staff){
   const plan=plans.find(x=>x.employee_id===employee.id&&x.plan_date===date);
   const status=!plan?"No Plan":date===today?"Working":date>today?"Planned":"Recorded";
   rows.push('<tr><td>'+dateLabel(date)+'</td><td>'+esc(employee.full_name)+'</td><td>'+esc(plan?.plan_text||"—")+'</td><td>'+status+'</td></tr>');
  }
 }
 $("dailyPlanRows").innerHTML=rows.join("")||'<tr><td colspan="4" class="empty">Belum ada karyawan aktif.</td></tr>';
 const form=$("dailyPlanForm");
 if(form){
  form.elements.plan_date.min=range.min;form.elements.plan_date.max=range.max;
  if(!form.elements.plan_date.value)form.elements.plan_date.value=today>=range.min&&today<=range.max?today:range.min;
  form.hidden=!canPlan();
 }
}
async function loadTeamReminders(){
 if(!sb||!me)return;
 const {data,error}=await sb.from("team_reminders").select("id,created_by,title,memo,reminder_type,event_at,notify_rule,status,participants:team_reminder_participants(participant:profiles!team_reminder_participants_participant_id_fkey(full_name))").order("event_at",{ascending:true}).limit(100);
 if(error){$("teamReminderList").innerHTML='<div class="empty">'+esc(error.message)+'</div>';return;}
 $("teamReminderList").innerHTML=(data||[]).map(x=>{
  const elapsed=new Date(x.event_at).getTime()<Date.now()&&x.status==="SCHEDULED";
  const names=(x.participants||[]).map(p=>p.participant?.full_name).filter(Boolean).join(", ");
  return '<article class="notification-item"><strong>'+esc(x.title)+'</strong><p>'+esc(x.memo||"")+'</p><small>'+new Date(x.event_at).toLocaleString("id-ID")+' · '+esc(x.reminder_type)+' · '+esc(x.status)+(elapsed?" · Waktu terlewati; menunggu pembaruan status":"")+'</small><small>Peserta: '+esc(names||"—")+'</small></article>';
 }).join("")||'<div class="empty">Belum ada pengingat tim.</div>';
}
async function loadParticipants(){
 if(!sb)return;
 const {data,error}=await sb.from("profiles").select("id,full_name,role").eq("is_active",true).order("full_name");
 if(error){msg("teamReminderMessage",error.message,true);return;}
 $("reminderParticipants").innerHTML=(data||[]).filter(p=>p.id!==me.id).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.full_name)+' · '+esc(p.role)+'</option>').join("");
}
function bind(){
 const planForm=$("dailyPlanForm");
 if(planForm)planForm.onsubmit=async e=>{
  e.preventDefault();if(!canPlan())return;
  const v=Object.fromEntries(new FormData(planForm).entries()),range=workWeek();
  if(v.plan_date<range.min||v.plan_date>range.max){msg("dailyPlanMessage","Tanggal harus berada dalam minggu kerja Senin–Jumat yang tersedia.",true);return;}
  const weekday=new Date(v.plan_date+"T00:00:00").getDay();
  if(weekday===0||weekday===6){msg("dailyPlanMessage","Rencana kerja hanya dapat dibuat untuk Senin–Jumat.",true);return;}
  const {error}=await sb.from("employee_daily_plans").upsert({employee_id:me.id,plan_date:v.plan_date,plan_text:v.plan_text.trim(),updated_at:new Date().toISOString()},{onConflict:"employee_id,plan_date"});
  if(error){msg("dailyPlanMessage",error.message,true);return;}
  msg("dailyPlanMessage","Rencana kerja berhasil disimpan.");planForm.elements.plan_text.value="";await loadPlans();
 };
 $("refreshDailyPlans")?.addEventListener("click",loadPlans);
 $("personalReminderForm")?.addEventListener("submit",e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries());
  const items=localRead();items.push({id:crypto.randomUUID(),...v,created_at:new Date().toISOString()});localWrite(items);e.currentTarget.reset();msg("personalReminderMessage","Pengingat tersimpan di browser ini.");renderPersonal();
 });
 $("personalReminderList")?.addEventListener("click",e=>{
  const b=e.target.closest("[data-delete-personal]");if(!b)return;
  localWrite(localRead().filter(x=>x.id!==b.dataset.deletePersonal));renderPersonal();
 });
 $("teamReminderForm")?.addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f).entries());
  const participantIds=[...$("reminderParticipants").selectedOptions].map(o=>o.value);
  const eventAt=new Date(v.event_at);
  if(Number.isNaN(eventAt.getTime())||eventAt.getTime()<=Date.now()){msg("teamReminderMessage","Pilih waktu pengingat yang masih akan datang.",true);return;}
  msg("teamReminderMessage","Menyimpan pengingat tim…");
  const {data,error}=await sb.from("team_reminders").insert({created_by:me.id,title:v.title.trim(),memo:v.memo||null,reminder_type:v.reminder_type,event_at:eventAt.toISOString(),notify_rule:v.notify_rule}).select("id").single();
  if(error){msg("teamReminderMessage",error.message,true);return;}
  const participants=[...new Set([me.id,...participantIds])].map(participant_id=>({reminder_id:data.id,participant_id}));
  const p=await sb.from("team_reminder_participants").insert(participants);
  if(p.error){msg("teamReminderMessage","Pengingat tersimpan, tetapi peserta belum lengkap: "+p.error.message,true);await loadTeamReminders();return;}
  f.reset();msg("teamReminderMessage","Pengingat tim tersimpan. Pengiriman notifikasi terjadwal belum diaktifkan.");await loadTeamReminders();
 });
 $("refreshReminders")?.addEventListener("click",async()=>{renderPersonal();await loadTeamReminders();});
}
function init(){
 if(ready)return;
 const app=window.KAIZEN_APP;sb=app?.getClient?.();me=app?.getProfile?.();
 if(!sb||!me)return;
 ready=true;bind();renderPersonal();loadParticipants();loadPlans();loadTeamReminders();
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
