/* FreshVeggies V7 — Supabase realtime manager dashboard */
(()=>{'use strict';
const $=s=>document.querySelector(s),cfg=window.FV_CONFIG||{};let orders=[],channel=null,submitting=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
const names={placed:'Placed',confirmed:'Confirmed',preparing:'Preparing',dispatched:'Dispatched',out_for_delivery:'Out for delivery',delivered:'Delivered',cancelled:'Cancelled'};

function showLogin(msg=''){
  $('#loginPanel').classList.remove('hidden');$('#dashboard').classList.add('hidden');$('#logoutBtn').classList.add('hidden');
  if(msg){$('#loginError').textContent=msg;$('#loginError').classList.remove('hidden')}else $('#loginError').classList.add('hidden');
}
function showDash(){
  $('#loginPanel').classList.add('hidden');$('#dashboard').classList.remove('hidden');$('#logoutBtn').classList.remove('hidden');
  startRealtime();
}
async function login(e){
  e.preventDefault();if(submitting)return;submitting=true;$('#loginBtn').disabled=true;$('#loginError').classList.add('hidden');
  try{
    const email=$('#managerEmail').value.trim().toLowerCase(),pw=$('#managerPassword').value;
    if(!email||!pw)throw Error('Enter email and password.');
    await FV_SYNC.initAdmin(email,pw);showDash();
  }catch(err){console.error(err);showLogin('Sign-in failed. '+(err.message||'Check your credentials.'));}
  finally{submitting=false;$('#loginBtn').disabled=false;}
}
async function logout(){
  if(channel){await FV_SYNC.client.removeChannel(channel);channel=null;}
  try{await FV_SYNC.signOut()}finally{orders=[];render();showLogin();}
}
function rowToOrder(r){
 return {...r,ownerUid:r.owner_uid,createdAt:r.created_at,updatedAt:r.updated_at,
  paymentMethod:r.payment_method,paymentStatus:r.payment_status,statusHistory:r.status_history||[]};
}
async function loadOrders(){
 const {data,error}=await FV_SYNC.client.from('orders').select('*').order('created_at',{ascending:false});
 if(error)throw error;orders=(data||[]).map(rowToOrder);render();
}
function startRealtime(){
 if(channel||!FV_SYNC.admin())return;
 loadOrders().then(()=>{
   channel=FV_SYNC.client.channel('admin-orders')
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'orders'},p=>{
      const o=rowToOrder(p.new);if(!orders.some(x=>x.id===o.id))orders.unshift(o);render();notify('New order '+o.id);
    })
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'orders'},p=>{
      const o=rowToOrder(p.new),i=orders.findIndex(x=>x.id===o.id);if(i>=0)orders[i]=o;else orders.unshift(o);render();
    })
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'orders'},p=>{
      orders=orders.filter(x=>x.id!==p.old.id);render();
    })
    .subscribe(status=>{
      if(status==='SUBSCRIBED')$('#liveState').textContent='● Live — Supabase Realtime';
      else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')$('#liveState').textContent='⚠ Realtime reconnecting…';
    });
 }).catch(err=>{$('#liveState').textContent='⚠ Could not load orders';console.error(err);});
}
function notify(msg){if('Notification' in window&&Notification.permission==='granted')new Notification('FreshVeggies',{body:msg});}
function askNotifications(){if('Notification' in window&&Notification.permission==='default')Notification.requestPermission().catch(()=>{});}
async function updateStatus(id,status){
 if(!FV_SYNC.admin())return alert('Manager authentication expired.');
 const o=orders.find(x=>x.id===id);if(!o||!names[status]||o.status===status)return;
 if(['dispatched','out_for_delivery','delivered'].includes(status)&&!['paid','verified'].includes(o.paymentStatus))
   return alert('Dispatch is locked until online payment is verified.');
 const history=Array.isArray(o.statusHistory)?o.statusHistory.slice():[];
 history.push({status,at:new Date().toISOString(),by:FV_SYNC.uid});
 const {error}=await FV_SYNC.client.from('orders').update({
   status,status_history:history,updated_at:new Date().toISOString(),updated_by:FV_SYNC.uid
 }).eq('id',id);
 if(error){console.error(error);alert('Could not update order. '+error.message);}
}
async function verifyPayment(id){
 if(!FV_SYNC.admin())return alert('Manager authentication expired.');
 const {error}=await FV_SYNC.client.from('orders').update({
   payment_status:'verified',payment_verified_at:new Date().toISOString(),payment_verified_by:FV_SYNC.uid,
   updated_at:new Date().toISOString()
 }).eq('id',id);
 if(error)alert('Could not verify payment. '+error.message);
}
async function requestProof(id){
 if(!FV_SYNC.admin())return;
 const {error}=await FV_SYNC.client.from('orders').update({
  payment_proof_requested:true,payment_proof_requested_at:new Date().toISOString(),
  payment_proof_requested_by:FV_SYNC.uid,updated_at:new Date().toISOString()
 }).eq('id',id);
 if(error)alert('Could not request proof: '+error.message);
}
function render(){
 const today=new Date().toDateString(),todays=orders.filter(o=>new Date(o.createdAt||0).toDateString()===today);
 $('#kpis').innerHTML=`<div class="kpi"><b>${todays.length}</b><span>Today's orders</span></div>
 <div class="kpi"><b>${todays.filter(o=>['dispatched','out_for_delivery'].includes(o.status)).length}</b><span>On delivery</span></div>
 <div class="kpi"><b>${money(todays.reduce((s,o)=>s+Number(o.total||0),0))}</b><span>Today's sales</span></div>
 <div class="kpi"><b>${todays.filter(o=>!['verified'].includes(o.paymentStatus)).length}</b><span>Payment review</span></div>`;
 $('#board').innerHTML=orders.length?orders.map(card).join(''):'<div class="notice">No orders yet.</div>';
}
function card(o){
 const phone=String(o.customer?.phone||'').replace(/\D/g,''),wa=phone.length===10?
 `https://wa.me/91${phone}?text=${encodeURIComponent('FreshVeggies order '+o.id+' status: '+(names[o.status]||o.status))}`:'#';
 const canDispatch=['paid','verified'].includes(o.paymentStatus);
 return `<article class="order-card">
 <div><h3>${esc(o.id)}</h3><small>${esc(o.customer?.name)} · ${esc(o.customer?.phone)}</small><small>📍 ${esc(o.customer?.address)} · ${esc(o.customer?.city)}</small></div>
 <div class="order-items">${(o.items||[]).map(x=>`${esc(x.name)} × ${Number(x.qty)||0}`).join('<br>')}</div>
 <div><b>${money(o.total)}</b><small>${esc(o.paymentMethod)} · ${esc(o.paymentStatus)}</small><small>${esc(o.slot)}</small></div>
 <div><label>Order status<select class="status-select" onchange="updateStatus('${esc(o.id)}',this.value)">${Object.entries(names).map(([v,n])=>`<option value="${v}" ${o.status===v?'selected':''}>${n}</option>`).join('')}</select></label>
 ${o.paymentStatus!=='verified'?`<button onclick="verifyPayment('${esc(o.id)}')" class="btn primary">Verify payment</button>`:'<small>✓ Payment verified</small>'}
 ${o.paymentProofRequested?'<small>🔎 Payment proof requested</small>':''}
 <button onclick="requestProof('${esc(o.id)}')" class="btn secondary">Request payment proof</button>
 ${canDispatch?'<small>✓ Payment verified — dispatch allowed</small>':'<small>Dispatch locked until payment is verified.</small>'}
 ${phone.length===10?`<a class="btn secondary" href="${wa}" target="_blank" rel="noopener">WhatsApp customer</a>`:''}</div></article>`;
}
$('#loginForm').addEventListener('submit',login);$('#logoutBtn').onclick=logout;$('#logoutBtn2').onclick=logout;
window.updateStatus=updateStatus;window.verifyPayment=verifyPayment;window.requestProof=requestProof;showLogin();askNotifications();
})();