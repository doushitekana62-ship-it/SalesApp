(()=>{"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let app=null,sb=null,me=null,calendarDate=new Date();
const dateISO=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const dateText=s=>new Date(s+"T00:00:00").toLocaleDateString("id-ID",{day:"2-digit",month:"short"});
function renderTimeline(){
 const el=$("inquiryTimelineView"),rows=app?.getRows?.()||[];if(!el)return;
 el.innerHTML=rows.slice().sort((a,b)=>String(a.received_date||"").localeCompare(String(b.received_date||""))).map(x=>'<article class="timeline-row"><div><strong>'+dateText(x.received_date||dateISO(new Date()))+'</strong><small>Deadline: '+(x.deadline?dateText(x.deadline):"—")+'</small></div><div><strong>'+esc(x.project_no||x.prospect_no)+' · '+esc(x.project_name)+'</strong><p>'+esc(x.customer)+' · <span class="status-pill">'+esc(x.status)+'</span></p></div></article>').join("")||'<div class="empty">Tidak ada data timeline.</div>';
}
const guides={
 dashboard:["Dashboard","Ringkasan pekerjaan dan angka utama.","Semua role aktif dapat melihat ringkasan sesuai hak akses.",["Periksa KPI inquiry, quotation, order, dan loss.","Buka Recent Inquiry untuk melihat pekerjaan terbaru.","Gunakan Quick Access untuk berpindah ke modul terkait."]],
 inquiries:["Inquiry Register","Pusat pencatatan inquiry hingga menjadi project.","Sales dan Maintenance membuat inquiry; role lain memperbarui bagian sesuai kewenangannya.",["Pilih New Inquiry untuk membuat catatan baru.","Isi informasi utama customer dan project.","Tambahkan PIC, deadline, rank, dan informasi teknis/komersial bila tersedia.","Buka detail inquiry untuk memperbarui status, mengunggah dokumen, dan melihat riwayat.","Setiap perubahan yang diwajibkan sistem harus disertai alasan."]],
 leads:["Leads Management","Database prospek eksternal yang dikelola melalui Google Sheets.","Akses mengikuti izin berbagi spreadsheet perusahaan.",["Buka spreadsheet melalui tombol Open in Google Sheets.","Cari perusahaan atau kontak pada tab Leads.","Gunakan Lead Reference ID yang stabil saat membuat Inquiry.","Jangan mengubah ID setelah dipakai pada Inquiry."]],
 visits:["Schedule & Vehicle","Rencana kerja, aktivitas, kalender, dan peminjaman kendaraan.","Karyawan mengisi rencana; Admin mengelola master kendaraan; peminjam mengunggah foto odometer.",["Pilih tanggal kerja Senin–Jumat.","Isi rencana kerja secara ringkas.","Untuk kunjungan, isi customer/lokasi dan agenda.","Pilih kendaraan perusahaan bila diperlukan.","Unggah foto KM awal saat mulai dan KM akhir saat kendaraan dikembalikan."]],
 reminders:["Reminder Center","Pengingat pribadi dan pengingat tim.","Personal Reminder tersimpan di browser ini; Team Reminder dibagikan kepada peserta.",["Isi judul, waktu, jenis, dan aturan notifikasi.","Untuk Team Reminder, pilih peserta.","Periksa status dan perubahan pada daftar reminder.","Notifikasi personal membutuhkan browser aktif dan izin notifikasi."]],
 analytics:["Analytics & Reports","Analisis status inquiry, jenis pekerjaan, rank, quotation, order, dan customer.","Akses laporan mengikuti role dan kebijakan data.",["Pilih periode data pada filter global.","Bandingkan status inquiry dan requester.","Tinjau grafik rank, planning, dokumen, dan status project.","Gunakan Export CSV untuk mengunduh laporan."]],
 users:["User Management","Pengelolaan akun, role, divisi, dan status karyawan.","Hanya ADMIN yang dapat membuka dan menggunakan halaman ini.",["Cari akun menggunakan nama, email, atau Employee ID.","Periksa role dan divisi sebelum mengubahnya.","Simpan perubahan lalu verifikasi akses akun."]],
 account:["My Account & Leave","Profil, keamanan akun, dan pengajuan cuti.","Setiap karyawan mengelola akunnya sendiri; persetujuan cuti dilakukan manajer divisi.",["Periksa informasi profil.","Gunakan Account Security untuk mengganti password.","Isi jenis cuti, tanggal mulai, tanggal selesai, dan alasan.","Pantau status pada Leave Request History."]],
 notifications:["Notifications","Pusat notifikasi assignment, deadline, dan pembaruan sistem.","Notifikasi ditampilkan kepada penerima yang dituju.",["Buka Notifications dari menu samping.","Periksa judul, pesan, dan waktu.","Buka Inquiry terkait untuk menindaklanjuti pemberitahuan."]]
};
function showGuide(topic){const el=$("guideContent"),g=guides[topic]||guides.dashboard;if(!el)return;el.innerHTML="<h3>"+esc(g[0])+"</h3><p>"+esc(g[1])+"</p><h4>Role &amp; Access</h4><p>"+esc(g[2])+"</p><h4>How to use</h4><ol>"+g[3].map(x=>"<li>"+esc(x)+"</li>").join("")+"</ol>";}
async function renderCalendar(){
 const el=$("teamCalendar");if(!el||!sb||!me)return;
 const year=calendarDate.getFullYear(),month=calendarDate.getMonth(),first=new Date(year,month,1),last=new Date(year,month+1,0),start=new Date(year,month,1-first.getDay());
 $("calendarMonthLabel").textContent=calendarDate.toLocaleDateString("id-ID",{month:"long",year:"numeric"});
 const start=new Date(year,month,1-first.getDay()),cells=[];
 const from=dateISO(start),to=dateISO(new Date(start.getFullYear(),start.getMonth(),start.getDate()+41));
 const [plans,activities,leaves]=await Promise.all([
 sb.from("employee_daily_plans").select("plan_date,plan_text,employee:profiles!employee_daily_plans_employee_id_fkey(full_name)").gte("plan_date",from).lte("plan_date",to),
 sb.from("customer_visits").select("visit_date,purpose,employee:profiles!customer_visits_employee_id_fkey(full_name)").gte("visit_date",from).lte("visit_date",to),
 sb.from("leave_requests").select("start_date,end_date,status,employee:profiles!leave_requests_employee_id_fkey(full_name)").in("status",["PENDING","APPROVED"]).lte("start_date",to).gte("end_date",from)
 ]);
 const p=plans.data||[],a=activities.data||[],l=leaves.data||[];
 for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);const iso=dateISO(d),outside=d.getMonth()!==month;const entries=[];
 p.filter(x=>x.plan_date===iso).forEach(x=>entries.push('<small class="cal-plan">'+esc(x.employee?.full_name||"Plan")+'</small>'));
 a.filter(x=>x.visit_date===iso).forEach(x=>entries.push('<small class="cal-activity">'+esc(x.employee?.full_name||"Activity")+'</small>'));
 l.filter(x=>x.start_date<=iso&&x.end_date>=iso).forEach(x=>entries.push('<small class="'+(x.status==="APPROVED"?"cal-leave-approved":"cal-leave-pending")+'">'+esc(x.employee?.full_name||"Leave")+' · '+esc(x.status)+'</small>'));
 cells.push('<div class="calendar-day '+(outside?"outside ":"")+(iso===dateISO(new Date())?"today":"")+'><b>'+d.getDate()+'</b>'+entries.slice(0,3).join("")+'</div>');
 }
 el.innerHTML=["Min","Sen","Sel","Rab","Kam","Jum","Sab"].map(x=>'<div class="calendar-weekday">'+x+'</div>').join("")+cells.join("");
 if(plans.error||activities.error||leaves.error)el.insertAdjacentHTML("beforeend",'<p class="form-message">Sebagian data kalender tidak dapat dimuat: '+esc(plans.error?.message||activities.error?.message||leaves.error?.message)+'</p>');
}
async function loadLeave(){
 if(!sb||!me)return;
 const history=$("leaveRequestHistory"),panel=$("leaveApprovalPanel");
 const own=await sb.from("leave_requests").select("id,leave_type,start_date,end_date,reason,status,manager_note,created_at").eq("employee_id",me.id).order("created_at",{ascending:false});
 if(history)history.innerHTML=own.error?'<p class="form-message">'+esc(own.error.message)+'</p>':(own.data||[]).map(x=>'<article class="notification-item"><strong>'+esc(x.leave_type)+' · '+esc(x.status)+'</strong><p>'+dateText(x.start_date)+' – '+dateText(x.end_date)+'</p><small>'+esc(x.reason)+(x.manager_note?" · Catatan: "+esc(x.manager_note):"")+'</small></article>').join("")||'<div class="empty">Belum ada pengajuan cuti.</div>';
 const isManager=me.role==="MANAGEMENT"||me.role==="ADMIN";
 if(panel)panel.hidden=!isManager;
 if(isManager){
  const queue=$("leaveApprovalQueue"),q=await sb.from("leave_requests").select("id,employee_id,leave_type,start_date,end_date,reason,status,division,employee:profiles!leave_requests_employee_id_fkey(full_name)").eq("manager_id",me.id).eq("status","PENDING").order("created_at");
  if(queue)queue.innerHTML=q.error?'<p class="form-message">'+esc(q.error.message)+'</p>':(q.data||[]).map(x=>'<article class="notification-item"><strong>'+esc(x.employee?.full_name||"Employee")+' · '+esc(x.leave_type)+'</strong><p>'+dateText(x.start_date)+' – '+dateText(x.end_date)+'</p><small>'+esc(x.reason)+'</small><div class="leave-actions"><button class="btn small primary" data-leave-decision="APPROVED" data-leave-id="'+x.id+'">Approve</button><button class="btn small secondary" data-leave-decision="REJECTED" data-leave-id="'+x.id+'">Reject</button></div></article>').join("")||'<div class="empty">Tidak ada pengajuan menunggu.</div>';
 }
}
function bind(){
 document.addEventListener("click",e=>{
  const guide=e.target.closest("[data-guide]");if(guide){document.querySelectorAll("[data-guide]").forEach(x=>x.classList.toggle("active",x===guide));showGuide(guide.dataset.guide);}
  const view=e.target.closest("[data-inquiry-view]");if(view){document.querySelectorAll("[data-inquiry-view]").forEach(x=>x.classList.toggle("active",x===view));$("inquiryListView").hidden=view.dataset.inquiryView!=="list";$("inquiryTimelineView").hidden=view.dataset.inquiryView!=="timeline";if(view.dataset.inquiryView==="timeline")renderTimeline();}
  const sched=e.target.closest("[data-schedule-view]");if(sched){document.querySelectorAll("[data-schedule-view]").forEach(x=>x.classList.toggle("active",x===sched));}
  if(e.target.closest("#calendarPrev")){calendarDate.setMonth(calendarDate.getMonth()-1);renderCalendar();}
  if(e.target.closest("#calendarNext")){calendarDate.setMonth(calendarDate.getMonth()+1);renderCalendar();}
  const decision=e.target.closest("[data-leave-decision]");if(decision)decideLeave(decision.dataset.leaveId,decision.dataset.leaveDecision);
  const nav=e.target.closest('#mainNav [data-page]');if(nav?.dataset.page==="account")loadLeave();if(nav?.dataset.page==="visits")renderCalendar();
 });
 $("leaveRequestForm")?.addEventListener("submit",submitLeave);
 $("refreshScheduleCalendar")?.addEventListener("click",renderCalendar);
}
async function submitLeave(e){
 e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f).entries()),message=$("leaveRequestMessage");
 if(!me.manager_id){message.textContent="Pengajuan belum dapat dikirim: Admin belum menetapkan manajer divisi pada profil akun ini.";return;}
 if(v.end_date<v.start_date){message.textContent="Tanggal selesai tidak boleh sebelum tanggal mulai.";return;}
 const {error}=await sb.from("leave_requests").insert({employee_id:me.id,manager_id:me.manager_id,division:me.division,leave_type:v.leave_type,start_date:v.start_date,end_date:v.end_date,reason:v.reason.trim()});
 message.textContent=error?.message||"Pengajuan cuti berhasil dikirim kepada manajer divisi.";
 if(!error){f.reset();await loadLeave();renderCalendar();}
}
async function decideLeave(id,status){
 const note=window.prompt(status==="APPROVED"?"Catatan persetujuan (opsional):":"Alasan penolakan:");
 if(note===null)return;
 const {error}=await sb.from("leave_requests").update({status,manager_note:note||null,decided_by:me.id,decided_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id).eq("status","PENDING");
 if(error)window.alert("Gagal memperbarui pengajuan: "+error.message);else{await loadLeave();renderCalendar();}
}
async function loadManagerRouting(){
 if(!me||me.role!=="ADMIN"||!$("leaveEmployeeSelect")||!sb)return;
 const {data,error}=await sb.from("profiles").select("id,full_name,role,division,manager_id,is_active").eq("is_active",true).order("full_name");
 if(error){$("leaveManagerMessage").textContent=error.message;return;}
 const all=data||[],employees=all.filter(x=>x.role!=="DIRECTOR"&&x.role!=="ADMIN"),managers=all.filter(x=>x.role==="MANAGEMENT");
 $("leaveEmployeeSelect").innerHTML=employees.map(x=>'<option value="'+x.id+'">'+esc(x.full_name)+' · '+esc(x.division)+'</option>').join("");
 $("leaveManagerSelect").innerHTML='<option value="">— No manager assigned —</option>'+managers.map(x=>'<option value="'+x.id+'">'+esc(x.full_name)+' · '+esc(x.division)+'</option>').join("");
 const selected=employees.find(x=>x.id===$("leaveEmployeeSelect").value);if(selected)$("leaveManagerSelect").value=selected.manager_id||"";
 $("leaveEmployeeSelect").onchange=()=>{const x=employees.find(y=>y.id===$("leaveEmployeeSelect").value);$("leaveManagerSelect").value=x?.manager_id||"";};
 $("saveLeaveManager").onclick=async()=>{const employeeId=$("leaveEmployeeSelect").value,managerId=$("leaveManagerSelect").value||null;const {error}=await sb.from("profiles").update({manager_id:managerId}).eq("id",employeeId);$("leaveManagerMessage").textContent=error?.message||"Manajer persetujuan berhasil diperbarui.";if(!error){const x=employees.find(y=>y.id===employeeId);if(x)x.manager_id=managerId;}};
}
function init(){
 app=window.KAIZEN_APP;sb=app?.getClient?.();me=app?.getProfile?.();if(!sb||!me)return;
 bind();showGuide("dashboard");loadManagerRouting();if(location.hash==="#account")loadLeave();
 const observer=new MutationObserver(()=>{if(!$("page-visits")?.hidden)renderCalendar();if(!$("page-account")?.hidden)loadLeave();});
 observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:["hidden"]});
}
document.addEventListener("DOMContentLoaded",()=>{let n=0;const t=setInterval(()=>{init();if(window.KAIZEN_APP?.getProfile?.()||++n>40)clearInterval(t);},500);});
})();