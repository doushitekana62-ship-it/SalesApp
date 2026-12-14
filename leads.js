(()=>{"use strict";
const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const api=()=>window.KAIZEN_APP?.getClient?.(),profile=()=>window.KAIZEN_APP?.getProfile?.();
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
async function load(){
 const sb=api(),me=profile(),tbody=$("leadRows"),message=$("leadMessage");
 if(!tbody)return;
 if(!sb||!me){if(message)message.textContent="Menunggu sesi Supabase dan profil pengguna siap. Buka ulang menu Leads.";return;}
 if(message)message.textContent="Memuat data Leads…";
 tbody.innerHTML='<tr><td colspan="8" class="empty">Memuat data…</td></tr>';
 try{
  const year=$("leadYear")?.value||"current";
  let q=sb.from("leads").select("id,company_id,lead_source,source_name,lead_date,event_date,lead_status,lead_temperature,lead_category,potential_offering,pic_id,created_by,notes").order("lead_date",{ascending:false,nullsFirst:false});
  if(year==="current"){const y=new Date().getFullYear();q=q.gte("lead_date",y+"-01-01").lt("lead_date",(y+1)+"-01-01");}
  if($("leadSource")?.value)q=q.eq("lead_source",$("leadSource").value);
  if($("leadTemp")?.value)q=q.eq("lead_temperature",$("leadTemp").value);
  if($("leadState")?.value)q=q.eq("lead_status",$("leadState").value);
  if($("leadDateFrom")?.value)q=q.gte("lead_date",$("leadDateFrom").value);
  if($("leadDateTo")?.value)q=q.lte("lead_date",$("leadDateTo").value);
  const {data:leadData,error}=await q;
  if(error)throw error;
  const ids=(leadData||[]).map(x=>x.id),companyIds=[...new Set((leadData||[]).map(x=>x.company_id).filter(Boolean))],picIds=[...new Set((leadData||[]).map(x=>x.pic_id).filter(Boolean))];
  const [companyResult,contactResult,picResult]=await Promise.all([
   companyIds.length?sb.from("companies").select("id,company_name").in("id",companyIds):Promise.resolve({data:[],error:null}),
   ids.length?sb.from("lead_contacts").select("lead_id,contact_name,job_title,email,phone_number").in("lead_id",ids):Promise.resolve({data:[],error:null}),
   picIds.length?sb.from("profiles").select("id,full_name").in("id",picIds):Promise.resolve({data:[],error:null})
  ]);
  if(companyResult.error)throw new Error("Gagal membaca master perusahaan: "+companyResult.error.message);
  if(contactResult.error)throw new Error("Gagal membaca kontak Lead: "+contactResult.error.message);
  if(picResult.error)throw new Error("Gagal membaca PIC Lead: "+picResult.error.message);
  const companies=new Map((companyResult.data||[]).map(x=>[x.id,x.company_name]));
  const contacts=new Map(),pics=new Map((picResult.data||[]).map(x=>[x.id,x.full_name]));
  (contactResult.data||[]).forEach(c=>{if(!contacts.has(c.lead_id))contacts.set(c.lead_id,[]);contacts.get(c.lead_id).push(c);});
  const term=($("leadSearch")?.value||"").trim().toLowerCase();
  const list=(leadData||[]).filter(x=>!term||[companies.get(x.company_id),...(contacts.get(x.id)||[]).map(c=>c.contact_name)].join(" ").toLowerCase().includes(term));
  $("leadTotal").textContent=list.length;
  $("leadHot").textContent=list.filter(x=>x.lead_temperature==="HOT").length;
  $("leadQualified").textContent=list.filter(x=>x.lead_status==="QUALIFIED").length;
  $("leadConverted").textContent=list.filter(x=>x.lead_status==="CONVERTED").length;
  tbody.innerHTML=list.map(x=>'<tr><td>'+esc(companies.get(x.company_id)||"—")+'</td><td>'+esc((contacts.get(x.id)||[]).map(c=>c.contact_name).join(", ")||"—")+'</td><td>'+esc((x.lead_source||"—").replaceAll("_"," "))+'</td><td>'+esc((x.lead_temperature||"—").replaceAll("_"," "))+'</td><td>'+esc((x.lead_status||"—").replaceAll("_"," "))+'</td><td>'+esc(pics.get(x.pic_id)||"—")+'</td><td>'+esc(x.lead_date||"—")+'</td><td><button class="table-link" data-lead-detail="'+x.id+'">Detail</button></td></tr>').join("")||'<tr><td colspan="8" class="empty">Tidak ada Lead yang cocok dengan filter ini.</td></tr>';
  if(message)message.textContent="Data berhasil dimuat: "+list.length+" Lead.";
 }catch(error){
  console.error("[KAIZEN Leads] load failed:",error);
  if(message)message.textContent="Gagal memuat Leads: "+(error?.message||String(error));
  tbody.innerHTML='<tr><td colspan="8" class="empty">Data gagal dimuat. Periksa pesan error di atas.</td></tr>';
 }
}
async function addLead(e){
 e.preventDefault();const sb=api(),me=profile(),f=e.currentTarget,v=Object.fromEntries(new FormData(f).entries()),button=f.querySelector('[type=submit]');
 const contacts=v.contacts_text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(x=>{const a=x.split("|").map(y=>y.trim());return {contact_name:a[0],job_title:a[1]||null,email:a[2]||null,phone_number:a[3]||null};});
 if(!contacts.length||contacts.some(x=>!x.contact_name)){$("leadFormMessage").textContent="Each contact row must include a name.";return;}
 button.disabled=true;
 try{
  const name=v.company_name.trim().replace(/\s+/g," "),key=name.toLowerCase();
  let r=await sb.from("companies").select("id").eq("normalized_name",key).maybeSingle();if(r.error)throw r.error;
  let companyId=r.data?.id;
  if(!companyId){r=await sb.from("companies").insert({company_name:name,country_region:v.country_region||null,company_business:v.company_business||null,company_category:v.lead_category||null,created_by:me.id}).select("id").single();if(r.error)throw r.error;companyId=r.data.id;}
  r=await sb.from("leads").insert({company_id:companyId,lead_source:v.lead_source,source_name:v.source_name||null,lead_date:v.lead_date,event_date:v.event_date||null,lead_temperature:v.lead_temperature,lead_category:v.lead_category||null,potential_offering:v.potential_offering||null,pic_id:v.pic_id,created_by:me.id,notes:v.notes||null}).select("id").single();if(r.error)throw r.error;
  r=await sb.from("lead_contacts").insert(contacts.map((x,i)=>({...x,lead_id:r.data.id,is_primary:i===0})));if(r.error)throw r.error;
  f.reset();f.elements.lead_date.value=today();$("leadDialog").close();await load();
 }catch(err){$("leadFormMessage").textContent=err.message||String(err);}finally{button.disabled=false;}
}
async function openDetail(id){
 const sb=api(),me=profile();let r=await sb.from("leads").select("*,company:companies(company_name),pic:profiles!leads_pic_id_fkey(full_name),contacts:lead_contacts(*),activities:lead_activities(*),links:lead_inquiries(inquiry:inquiries(id,prospect_no,project_no,status,customer,project_name))").eq("id",id).single();
 if(r.error){$("leadMessage").textContent=r.error.message;return;}const x=r.data;
 $("leadDetailTitle").textContent=x.company?.company_name||"Lead";
 $("leadDetailBody").innerHTML='<div class="detail-grid"><div class="detail-field"><small>Source</small><strong>'+esc(x.lead_source+" · "+(x.source_name||"—"))+'</strong></div><div class="detail-field"><small>Temperature / Status</small><strong>'+esc(x.lead_temperature+" / "+x.lead_status)+'</strong></div><div class="detail-field"><small>PIC</small><strong>'+esc(x.pic?.full_name||"—")+'</strong></div></div><h3>Contacts</h3>'+((x.contacts||[]).map(c=>'<div class="file-item"><strong>'+esc(c.contact_name)+'</strong> · '+esc(c.job_title||"—")+'<br><small>'+esc(c.email||"—")+' · '+esc(c.phone_number||"—")+'</small></div>').join("")||'<p class="muted">No contacts.</p>')+'<h3>Related Inquiries</h3>'+((x.links||[]).map(l=>'<div class="file-item"><strong>'+esc(l.inquiry?.prospect_no||"Inquiry")+'</strong> · '+esc(l.inquiry?.project_name||"")+' · '+esc(l.inquiry?.status||"")+'</div>').join("")||'<p class="muted">No linked inquiries.</p>')+'<h3>Follow-up Activities</h3>'+((x.activities||[]).map(a=>'<div class="file-item"><strong>'+esc(a.activity_type)+'</strong> · '+esc(new Date(a.activity_date).toLocaleString())+'<p>'+esc(a.notes||"")+'</p><small>Next: '+esc(a.next_follow_up_date||"—")+'</small></div>').join("")||'<p class="muted">No activities.</p>')+(x.lead_status==="CONVERTED"?"":'<form id="leadActivityForm" class="form-grid"><label>Activity<select name="activity_type"><option>CALL</option><option>EMAIL</option><option>MEETING</option><option>VISIT</option><option>OTHER</option></select></label><label>Next Follow-up<input name="next_follow_up_date" type="date"></label><label class="span-2">Notes<textarea name="notes" required></textarea></label><button class="btn secondary">Add Follow-up</button></form><div class="form-grid"><label>Lead Status<select id="leadStatusEdit">'+["NEW","CONTACTED","FOLLOW_UP","QUALIFIED","DISQUALIFIED"].map(s=>'<option '+(x.lead_status===s?"selected":"")+'>'+s+'</option>').join("")+'</select></label><button type="button" class="btn secondary" id="saveLeadStatus">Update Status</button><label>Transfer PIC<select id="leadPicTransfer"></select></label><button type="button" class="btn secondary" id="transferLeadPic">Transfer PIC</button></div><div class="form-grid"><label class="span-2">Link Inquiry<select id="leadInquiryLink"></select></label><button type="button" class="btn primary" id="linkLeadInquiry">Link & Convert</button></div>');
 if(x.lead_status!=="CONVERTED"){
  $("leadActivityForm").onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries()),z=await sb.from("lead_activities").insert({lead_id:id,activity_type:v.activity_type,next_follow_up_date:v.next_follow_up_date||null,notes:v.notes,created_by:me.id});if(z.error){$("leadMessage").textContent=z.error.message;return;}await openDetail(id);};
  $("saveLeadStatus").onclick=async()=>{const z=await sb.from("leads").update({lead_status:$("leadStatusEdit").value}).eq("id",id);if(z.error){$("leadMessage").textContent=z.error.message;return;}await load();await openDetail(id);};
  const [staff,inquiries]=await Promise.all([sb.from("profiles").select("id,full_name").eq("is_active",true).eq("role","SALES").order("full_name"),sb.from("inquiries").select("id,prospect_no,project_name").order("created_at",{ascending:false}).limit(200)]);
  $("leadPicTransfer").innerHTML=(staff.data||[]).map(p=>'<option value="'+p.id+'" '+(p.id===x.pic_id?"selected":"")+'>'+esc(p.full_name)+'</option>').join("");
  $("leadInquiryLink").innerHTML='<option value="">Select Inquiry</option>'+(inquiries.data||[]).map(i=>'<option value="'+i.id+'">'+esc(i.prospect_no+" · "+i.project_name)+'</option>').join("");
  $("transferLeadPic").onclick=async()=>{const z=await sb.from("leads").update({pic_id:$("leadPicTransfer").value}).eq("id",id);$("leadMessage").textContent=z.error?.message||"PIC transferred.";await load();};
  $("linkLeadInquiry").onclick=async()=>{const inquiryId=$("leadInquiryLink").value;if(!inquiryId)return;let z=await sb.from("lead_inquiries").insert({lead_id:id,inquiry_id:inquiryId,linked_by:me.id});if(z.error&&z.error.code!=="23505"){$("leadMessage").textContent=z.error.message;return;}z=await sb.from("leads").update({lead_status:"CONVERTED"}).eq("id",id);if(z.error){$("leadMessage").textContent=z.error.message;return;}await load();await openDetail(id);};
 }
 $("leadDetailDialog").showModal();
}
function init(){
 if(!$("leadForm"))return;
 $("openNewLead").onclick=async()=>{const sb=api(),me=profile(),f=$("leadForm");f.reset();f.elements.lead_date.value=today();const r=await sb.from("profiles").select("id,full_name").eq("is_active",true).eq("role","SALES").order("full_name");if(r.error){$("leadFormMessage").textContent=r.error.message;return;}$("leadPic").innerHTML=(r.data||[]).map(p=>'<option value="'+p.id+'">'+esc(p.full_name)+'</option>').join("");f.elements.pic_id.value=me.role==="SALES"?me.id:"";$("leadDialog").showModal();};
 $("leadForm").onsubmit=addLead;["leadSearch","leadYear","leadSource","leadTemp","leadState","leadDateFrom","leadDateTo"].forEach(id=>$(id)?.addEventListener(id==="leadSearch"?"input":"change",load));
 $("leadRows").onclick=e=>{const b=e.target.closest("[data-lead-detail]");if(b)openDetail(b.dataset.leadDetail);};
}
window.KAIZEN_LEADS={load,init};
document.addEventListener("DOMContentLoaded",init);
// Explicitly load after the sidebar navigation has switched to the Leads page.
// This avoids relying solely on the main app's optional bridge callback.
document.addEventListener("click",e=>{
 const nav=e.target.closest('#mainNav [data-page="leads"]');
 if(nav)window.setTimeout(()=>load(),0);
});

})();