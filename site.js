/* FreshVeggies V6 - Customer application */
(() => {
  'use strict';

  const cfg = window.FV_CONFIG || {};
  const KEY = {
    cart: 'fv_cart',
    orders: 'fv_orders',
    profile: 'fv_profile',
    orderIds: 'fv_order_ids',
    migrated: 'fv_v6_migrated'
  };

  let VEGS = [];
  let FARMERS = [];

  let cart = readJSON(KEY.cart, []).filter(x => x && x.productId && x.farmerUid);
  let orders = readJSON(KEY.orders, []);
  let profile = readJSON(KEY.profile, null);
  let category = 'All';
  let orderListener = null;
  let syncingOrder = false;

  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', {maximumFractionDigits: 2});

  function readJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
    catch (_) { return fallback; }
  }

  function writeJSON(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function cleanPhone(v) { return String(v || '').replace(/\D/g, ''); }
  function normalizeIndianPhone(v){let d=cleanPhone(v);if(d.startsWith('91')&&d.length===12)d=d.slice(2);return d.length===10&&/^[6-9]/.test(d)?'+91'+d:'';}
  function toast(message) {
    const t = $('#toast'); if (!t) return;
    t.textContent = message; t.classList.add('show');
    clearTimeout(window.__fvToast); window.__fvToast = setTimeout(() => t.classList.remove('show'), 2800);
  }
  function saveLocal() {
    writeJSON(KEY.cart, cart); writeJSON(KEY.orders, orders); if (profile) writeJSON(KEY.profile, profile);
  }

  function migrateV5() {
    if (localStorage.getItem(KEY.migrated)) return;
    const oldOrders = readJSON('fv_orders', []);
    const oldProfile = readJSON('fv_profile', null);
    const oldCart = readJSON('fv_cart', []);
    if (oldOrders.length && !orders.length) orders = oldOrders;
    if (oldProfile && !profile) profile = oldProfile;
    if (oldCart.length && !cart.length) cart = oldCart;
    orders = orders.map(o => ({...o, version: o.version || 'V5', ownerUid: o.ownerUid || null}));
    saveLocal(); localStorage.setItem(KEY.migrated, '1');
  }

  function firebaseReady() {
    const s = window.FV_SYNC;
    return !!(s && s.enabled && s.authenticated && s.uid && s.db);
  }

  async function syncProfile() {
    if (!firebaseReady() || !profile) return false;
    try {
      await FV_SYNC.db.ref('profiles/' + FV_SYNC.uid).set({
        ...profile,
        uid: FV_SYNC.uid,
        version: 'V6',
        updatedAt: new Date().toISOString()
      });
      return true;
    } catch (err) {
      console.warn('[V6] profile sync failed', err); return false;
    }
  }

  async function syncOrder(order) {
    if (!firebaseReady()) throw new Error('Firebase is not connected.');
    const data = {
      ...order,
      version: 'V6',
      ownerUid: FV_SYNC.uid,
      syncedAt: new Date().toISOString()
    };
    await FV_SYNC.db.ref('orders/' + order.id).set(data);
    return data;
  }

  function startRealtimeOrderSync() {
    if (!firebaseReady() || orderListener) return;
    orderListener = FV_SYNC.db.ref('orders').orderByChild('ownerUid').equalTo(FV_SYNC.uid).on('value', snap => {
      const all = snap.val() || {};
      const mine = Object.values(all).filter(Boolean)
        .sort((a,b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      if (mine.length) {
        orders = mine;
        writeJSON(KEY.orders, orders);
        renderProfileOrders();
      }
    }, err => {
      console.error('[V6] realtime order listener failed', err);
      toast('Live order sync temporarily unavailable.');
    });
  }

  let productListener = null;
  function startMarketplaceSync() {
    if (!window.FV_SYNC?.db || productListener) return;
    productListener = window.FV_SYNC.db.ref('products').on('value', snap => {
      const data = snap.val() || {};
      VEGS = Object.entries(data).map(([id, v]) => ({...v, id}))
        .filter(v => v.active === true && v.status === 'approved');
      const map = new Map();
      VEGS.forEach(v => { if (v.farmerUid && !map.has(v.farmerUid)) map.set(v.farmerUid, {
        name:v.farmerName || 'Verified farmer', farm:v.farmName || 'Local farm',
        loc:v.farmLocation || v.city || '', specialty:v.category || 'Seasonal vegetables',
        story:'Verified FreshVeggies marketplace seller.'
      }); });
      FARMERS = [...map.values()];
      renderProducts(); renderFarmers();
    }, err => { console.warn('Marketplace sync failed', err); });
  }

  function setupFirebaseEvents() {
    window.addEventListener('fv:firebase-ready', async () => {
      startRealtimeOrderSync();
      startMarketplaceSync();
      await syncProfile();
      showSyncBadge('Live cloud sync');
    });
    window.addEventListener('fv:firebase-connection', e => {
      showSyncBadge(e.detail.connected ? 'Live cloud sync' : 'Offline · local backup');
    });
    window.addEventListener('fv:firebase-error', () => showSyncBadge('Cloud unavailable · local mode'));
  }

  function showSyncBadge(text) {
    let el = $('#fvSyncBadge');
    if (!el) { el = document.createElement('div'); el.id = 'fvSyncBadge'; el.className = 'sync-badge'; document.body.appendChild(el); }
    el.textContent = '● ' + text;
  }

  function cats() {
    const list = ['All',...new Set(VEGS.map(v=>v.category || 'Vegetables'))];
    const icons = {All:'🥬'};
    const box = $('#chips'); if (!box) return;
    box.innerHTML = list.map(x => `<button class="chip ${category === x ? 'active' : ''}" onclick="setCategory('${x}')">${icons[x] || '🌱'} ${x}</button>`).join('');
  }
  window.setCategory = x => { category = x; renderProducts(); };

  function renderProducts() {
    cats();
    const q = ($('#search')?.value || '').trim().toLowerCase();
    let list = VEGS.filter(v => (category === 'All' || (v.category || 'Vegetables') === category) && (!q || `${v.name} ${v.desc || ''} ${v.farmerName || ''} ${v.farmName || ''}`.toLowerCase().includes(q)));
    const sort = $('#sort')?.value;
    if (sort === 'low') list.sort((a,b) => a.price - b.price);
    if (sort === 'high') list.sort((a,b) => b.price - a.price);
    if (sort === 'name') list.sort((a,b) => a.name.localeCompare(b.name));
    const box = $('#products'); if (!box) return;
    if(!list.length && VEGS.length===0){box.innerHTML = '<div class="demo-catalogue-note"><b>Sample catalogue</b><span>Demo Farmer · FreshVeggies Demo Farm</span><p>Admin can publish the sample farmer and five products from the manager dashboard.</p></div>'+[['Tomato','₹30 / kg','🍅'],['Onion','₹35 / kg','🧅'],['Potato','₹28 / kg','🥔'],['Spinach','₹20 / bunch','🥬'],['Brinjal','₹40 / kg','🍆']].map(x=>`<article class="product sample-product"><div class="sample-emoji">${x[2]}</div><h3>${x[0]}</h3><div class="farmer">🚜 Demo Farmer · FreshVeggies Demo Farm</div><div class="price">${x[1]}</div><small>Sample only — live listing after admin setup</small></article>`).join('');return;}
    box.innerHTML = list.length ? list.map(v => {
      const item = cart.find(x => x.productId === v.id);
      return `<article class="product"><span class="badge">${esc(v.badge)}</span><div class="product-img"><img src="${esc(v.imageUrl || '')}" alt="${esc(v.name)}" loading="lazy" onerror="this.style.display='none'"></div><h3>${esc(v.name)}</h3><div class="farmer">🚜 ${esc(v.farmerName || 'Verified farmer')} · ${esc(v.farmName || '')}</div><p class="product-desc">${esc(v.description || '')}</p><small class="stock-note">Available: ${Number(v.quantity||0)} ${esc(v.unit||'kg')}</small><div class="product-bottom"><div class="price">${money(v.price)} <small>/ ${esc(v.unit)}</small></div>${item ? `<div class="qty"><button onclick="changeQty('${esc(v.id)}',-1)">−</button><b>${item.qty}</b><button onclick="changeQty('${esc(v.id)}',1)">+</button></div>` : `<button class="add" onclick="addToCart('${esc(v.id)}')">Add +</button>`}</div></article>`;
    }).join('') : '<div class="notice">No approved farmer listings are available yet. Farmers can <a href="farmer.html">register and list fresh produce</a>; products appear after verification.</div>';
  }

  function addToCart(name) {
    const item = cart.find(x => x.productId === name);
    if (item) { const v=VEGS.find(x=>x.id===name); if(v && item.qty>=Number(v.quantity||999999)) return toast('Available quantity limit reached'); item.qty += 1; }
    else {
      const v = VEGS.find(x => x.id === name); if (!v) return;
      cart.push({productId:v.id,name:v.name,qty:1,price:Number(v.price),unit:v.unit || 'kg',img:v.imageUrl || '',farmerUid:v.farmerUid,farmerName:v.farmerName || '',farmName:v.farmName || ''});
    }
    saveLocal(); renderProducts(); renderCart(); toast(`${cart.find(x=>x.productId===name)?.name || 'Product'} added to basket`);
  }
  function changeQty(name, delta) {
    const item = cart.find(x => x.productId === name || x.name === name); if (!item) return;
    item.qty += delta; if (item.qty <= 0) cart = cart.filter(x => x.productId !== name && x.name !== name);
    saveLocal(); renderProducts(); renderCart();
  }
  window.addToCart = addToCart; window.changeQty = changeQty;

  function totals() {
    const subtotal = cart.reduce((s,x) => s + Number(x.price) * Number(x.qty), 0);
    const free = Number(cfg.freeDeliveryMin || 500);
    const fee = subtotal ? (subtotal >= free ? 0 : Number(cfg.deliveryFee || 0)) : 0;
    return {subtotal, fee, total: subtotal + fee};
  }
  function renderCart() {
    const t = totals();
    if ($('#cartCount')) $('#cartCount').textContent = cart.reduce((s,x) => s + x.qty, 0);
    if ($('#cartItems')) $('#cartItems').innerHTML = cart.length ? cart.map(x => `<div class="cart-line"><img src="${esc(x.img || '')}" alt="${esc(x.name)}"><div><b>${esc(x.name)}</b><small>${money(x.price)} / ${esc(x.unit)}</small></div><div class="qty"><button onclick="changeQty('${esc(x.name)}',-1)">−</button><b>${x.qty}</b><button onclick="changeQty('${esc(x.name)}',1)">+</button></div></div>`).join('') : '<div class="notice">Your basket is empty. Add some fresh vegetables 🌱</div>';
    if ($('#subtotal')) $('#subtotal').textContent = money(t.subtotal);
    if ($('#delivery')) $('#delivery').textContent = t.fee ? money(t.fee) : 'FREE';
    if ($('#total')) $('#total').textContent = money(t.total);
    const rule = $('#paymentRule');
    if (rule) { rule.classList.toggle('hidden', !t.subtotal || t.subtotal < 500); if (t.subtotal >= 500) rule.textContent = '🔒 Orders of ₹500+ require online payment before delivery.'; }
  }

  function saveCart(){ writeJSON('fv_saved_cart', cart); toast('Basket saved on this device'); }
  window.saveCart=saveCart;
  function openCart(){ $('#cart')?.classList.add('open'); $('#overlay')?.classList.add('show'); }
  function closeCart(){ $('#cart')?.classList.remove('open'); $('#overlay')?.classList.remove('show'); }
  function toggleMenu(){ $('#nav')?.classList.toggle('show'); }
  window.openCart=openCart; window.closeCart=closeCart; window.toggleMenu=toggleMenu;

  function prefillCheckout() {
    const p = profile || orders[0]?.customer || null;
    const saved = $('input[name="addressChoice"][value="saved"]');
    const fresh = $('input[name="addressChoice"][value="new"]');
    if (!p) { if (fresh) fresh.checked = true; toggleAddressChoice(); return; }
    if ($('#savedAddressBox')) $('#savedAddressBox').innerHTML = `<div><b>Saved address</b><p>${esc(p.name)} · ${esc(p.phone)}<br>${esc(p.address)}, ${esc(p.city || 'Buldhana')}</p><button type="button" class="btn secondary" onclick="useNewAddress()">Change / use another address</button></div>`;
    $('#cCity').value=p.city||'Buldhana'; $('#cName').value=p.name||''; $('#cPhone').value=p.phone||''; $('#cEmail').value=p.email||''; $('#cAddress').value=p.address||''; 
    if (saved) saved.checked=true; toggleAddressChoice();
  }
  function useNewAddress(){ const r=$('input[name="addressChoice"][value="new"]'); if(r){r.checked=true; toggleAddressChoice();} }
  function toggleAddressChoice(){
    const saved = $('input[name="addressChoice"]:checked')?.value === 'saved';
    $('#savedAddressBox')?.classList.toggle('hidden', !saved);
    ['cName','cPhone','cEmail','cAddress'].forEach(id => { const el=$('#'+id); if(el) el.disabled=false; });
    if (saved && profile) {
      $('#cCity').value=profile.city || 'Buldhana';
      $('#cName').value=profile.name||''; $('#cPhone').value=profile.phone||''; $('#cEmail').value=profile.email||''; $('#cAddress').value=profile.address||'';
      if ($('#saveNewAddress')) $('#saveNewAddress').checked=false;
    }
  }
  window.toggleAddressChoice=toggleAddressChoice; window.useNewAddress=useNewAddress;

  function openCheckout(){
    if (!cart.length) return toast('Add vegetables before checkout');
    closeCart(); $('#checkout')?.classList.add('open'); $('#checkoutForm')?.classList.remove('hidden'); $('#success')?.classList.add('hidden');
    prefillCheckout(); updatePaymentRule();
  }
  function closeCheckout(){ $('#checkout')?.classList.remove('open'); }
  window.openCheckout=openCheckout; window.closeCheckout=closeCheckout;

  function updatePaymentRule(){
    const t=totals(), cod=$('#codOption'), radio=cod?.querySelector('input');
    if (t.sub >= 500) { if(cod) cod.style.opacity='.45'; if(radio){radio.disabled=true;radio.checked=false;} const online=$('input[name="payment"][value="online"]'); if(online) online.checked=true; if($('#checkoutNotice')) $('#checkoutNotice').textContent='🔒 ₹500+ orders must be paid online before delivery.'; }
    else { if(cod) cod.style.opacity='1'; if(radio) radio.disabled=false; if($('#checkoutNotice')) $('#checkoutNotice').textContent=cfg.payment?.upiId ? '💳 UPI payment is available. FreshVeggies verifies the payment before dispatch.' : '⚠️ Add the merchant UPI ID in config.js before accepting online orders.'; }
    if($('#checkoutTotal')) $('#checkoutTotal').textContent=money(t.total);
    $$('.pay').forEach(x => x.classList.toggle('selected', !!x.querySelector('input')?.checked));
  }
  window.updatePaymentRule=updatePaymentRule;

  function currentPayment(){ return $('input[name="payment"]:checked')?.value || 'online'; }
  function createOrder(){
    const t=totals();
    return {
      id:'FV-'+Date.now().toString(36).toUpperCase(),
      createdAt:new Date().toISOString(),
      customer:{name:$('#cName').value.trim(),phone:$('#cPhone').value.trim(),email:$('#cEmail').value.trim(),address:$('#cAddress').value.trim(),city:$('#cCity').value},
      slot:$('#cSlot').value,
      items:cart.map(x=>({...x})), subtotal:t.subtotal, delivery:t.fee, total:t.total,
      paymentMethod:currentPayment(), paymentStatus:currentPayment()==='cod'?'pending':'created',
      status:'placed', statusHistory:[{status:'placed',at:new Date().toISOString()}], version:'V6'
    };
  }

  async function razorpayPay(order){
    const upi = String(cfg.payment?.upiId || '').trim();
    if (!upi || !/^[\w.\-]{2,256}@[\w]{2,64}$/.test(upi)) throw new Error('Online payment is not configured. Add and test the FreshVeggies UPI ID in config.js.');
    const url = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(cfg.payment.merchantName || 'FreshVeggies')}&am=${encodeURIComponent(order.total.toFixed(2))}&cu=INR&tn=${encodeURIComponent('FreshVeggies '+order.id)}`;
    const w = window.open(url, '_blank');
    if (!w) throw new Error('Allow pop-ups to open your UPI payment app, then try again.');
    const paid = window.confirm('Complete payment in your UPI app. After returning here, tap OK only if you completed the payment. FreshVeggies admin will independently verify it.');
    if (!paid) throw new Error('Payment was not confirmed. Your order was not submitted.');
    order.paymentStatus = 'customer_claimed';
    order.paymentNote = 'Customer reports UPI payment; admin verification pending.';
    return true;
  }

  async function placeOrder(e){
    e.preventDefault(); if(syncingOrder) return;
    const t=totals(), order=createOrder();
    order.customer.phone = normalizeIndianPhone(order.customer.phone);
    const {name,phone,email,address}=order.customer;
    if(!name || !email || !address) return toast('Please complete your delivery details');
    if(!cfg.deliveryAreas.includes(order.customer.city)) return toast('Delivery is available only in Buldhana or Chikhli');
    if(!phone) return toast('Enter a valid 10-digit Indian mobile number');
    
    if(t.subtotal>=500 && order.paymentMethod==='cod') return toast('₹500+ orders require online payment');
    if(order.paymentMethod==='online') { try { await razorpayPay(order); } catch(err) { return toast(err.message || 'Payment cancelled'); } }
    syncingOrder=true;
    try {
      if($('#saveNewAddress')?.checked || !profile) { profile={...order.customer}; await syncProfile(); }
      const uid = firebaseReady() ? FV_SYNC.uid : ('offline-'+(localStorage.getItem('fv_guest_id_v6')||Date.now()));
      order.ownerUid=uid;
      orders.unshift(order); writeJSON(KEY.orders,orders);
      const ids=readJSON(KEY.orderIds,[]); ids.unshift(order.id); writeJSON(KEY.orderIds,[...new Set(ids)].slice(0,100));
      if(firebaseReady()) await syncOrder(order); else console.warn('[V6] Firebase unavailable; order retained locally.');
      await sendEmail(order);
      cart=[]; saveLocal(); renderProducts(); renderCart(); showSuccess(order);
    } catch(err) {
      console.error('[V6] order creation failed',err);
      toast(err.message || 'Could not place order.');
    } finally { syncingOrder=false; }
  }
  window.placeOrder=placeOrder;

  function showSuccess(o){
    $('#success')?.classList.remove('hidden'); $('#checkoutForm')?.classList.add('hidden');
    if($('#success')) $('#success').innerHTML=`<div style="font-size:52px">🌱</div><h3>Order received!</h3><p><b>${esc(o.id)}</b><br>${money(o.total)} · ${o.paymentMethod==='cod'?'Cash on delivery':'Online paid'}<br>Delivery: ${esc(o.slot)}<br><b>${esc(o.customer.city)}</b></p><div class="notice">Your order can be updated live by the manager: Confirmed → Preparing → Dispatched → Out for delivery → Delivered.</div><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn primary" onclick="openProfile();closeCheckout()">View order</button><a class="btn secondary" target="_blank" rel="noopener" href="${waUrl(o)}">WhatsApp manager</a></div>`;
  }

  function waUrl(o){
    const number=cleanPhone(cfg.adminWhatsApp); const lines=[`FreshVeggies order ${o.id}`,`Customer: ${o.customer.name}`,`Phone: ${o.customer.phone}`,`Address: ${o.customer.address}, ${o.customer.city}`,`Slot: ${o.slot}`,`Payment: ${o.paymentMethod} / ${o.paymentStatus}`,`Total: ${money(o.total)}`,'Items:',...o.items.map(x=>`${x.name} × ${x.qty} = ${money(x.price*x.qty)}`)];
    return `https://wa.me/${number}?text=${encodeURIComponent(lines.join('\n'))}`;
  }
  function customerWaUrl(o){
    let phone=cleanPhone(o?.customer?.phone); if(phone.length===10) phone='91'+phone;
    return `https://wa.me/${phone}?text=${encodeURIComponent(`FreshVeggies order update ${o.id}\nHello ${o.customer.name},\nYour order status is: ${prettyStatus(o.status)}.\nTotal: ${money(o.total)}\nDelivery: ${o.slot}`)}`;
  }

  async function sendEmail(o){
    const e=cfg.emailjs||{}; if(!e.publicKey||!e.serviceId||!e.templateId||!window.emailjs) return false;
    try { emailjs.init(e.publicKey); await emailjs.send(e.serviceId,e.templateId,{to_email:cfg.adminEmail,order_id:o.id,customer_name:o.customer.name,phone:o.customer.phone,email:o.customer.email,address:`${o.customer.address}, ${o.customer.city}`,slot:o.slot,items:o.items.map(x=>`${x.name} × ${x.qty}`).join(', '),total:money(o.total),payment_method:o.paymentMethod,payment_status:o.paymentStatus,status:o.status}); return true; }
    catch(err){ console.warn('[V6] EmailJS failed',err); return false; }
  }

  function openProfile(){ closeCart(); $('#profile')?.classList.add('open'); profileTab('orders', $('.profile-tabs button')); }
  function closeProfile(){ $('#profile')?.classList.remove('open'); }
  function profileTab(tab,btn){
    $$('.profile-tabs button').forEach(x=>x.classList.remove('active')); if(btn) btn.classList.add('active');
    if(tab==='orders'){ $('#profileOrders')?.classList.remove('hidden'); $('#profileDetails')?.classList.add('hidden'); renderProfileOrders(); }
    else { $('#profileOrders')?.classList.add('hidden'); $('#profileDetails')?.classList.remove('hidden'); renderProfileDetails(); }
  }
  window.openProfile=openProfile; window.closeProfile=closeProfile; window.profileTab=profileTab;

  const statusSteps=['placed','confirmed','preparing','dispatched','out_for_delivery','delivered'];
  const statusNames={placed:'Placed',confirmed:'Confirmed',preparing:'Preparing',dispatched:'Dispatched',out_for_delivery:'Out for delivery',delivered:'Delivered',cancelled:'Cancelled'};
  function prettyStatus(s){return statusNames[s]||s||'Unknown';}
  window.prettyStatus=prettyStatus;

  function renderProfileOrders(){
    const box=$('#profileOrders'); if(!box) return;
    if(!orders.length){box.innerHTML='<div class="profile-detail"><div class="notice">No orders yet. Your next basket will appear here.</div></div>';return;}
    box.innerHTML=orders.map(o=>{const idx=statusSteps.indexOf(o.status); return `<div class="order-profile"><div style="display:flex;justify-content:space-between;gap:10px"><div><h3>${esc(o.id)}</h3><small>${new Date(o.createdAt).toLocaleString('en-IN')}</small></div><b>${money(o.total)}</b></div><div class="order-status">${statusSteps.map((s,i)=>`<span class="status-pill ${i<=idx?'done':''}">${i<=idx?'✓ ':''}${prettyStatus(s)}</span>`).join('')}</div><small>${o.items.map(x=>`${esc(x.name)} × ${x.qty} (${esc(x.farmerName||'Farmer')})`).join(' · ')}</small><div class="notice">📍 ${esc(o.customer.address)}, ${esc(o.customer.city||'Buldhana')} · ${esc(o.slot)}<br>Payment: ${esc(o.paymentMethod)} · ${esc(o.paymentStatus)}<br>${o.status ? `Status: <b>${prettyStatus(o.status)}</b>` : ''}</div>${cleanPhone(o.customer?.phone).length===10?`<a class="btn secondary" target="_blank" rel="noopener" href="${customerWaUrl(o)}">WhatsApp update</a>`:''}</div>`;}).join('');
  }

  function renderProfileDetails(){
    const c=profile||orders[0]?.customer||{}; const box=$('#profileDetails'); if(!box) return;
    box.innerHTML=`<div class="profile-detail"><div class="notice">📍 Delivery is available in Buldhana and Chikhli.</div><form onsubmit="saveProfile(event)"><div class="form-grid" style="padding:0"><label>Full name *<input id="pName" required value="${esc(c.name||'')}"></label><label>Mobile *<input id="pPhone" maxlength="13" inputmode="tel" required value="${esc(c.phone||'')}"></label><label>Email *<input id="pEmail" type="email" required value="${esc(c.email||'')}"></label><label>City<select id="pCity"><option>Buldhana</option><option>Chikhli</option></select></label><label class="full">Default delivery address *<textarea id="pAddress" required>${esc(c.address||'')}</textarea></label></div><button class="btn primary" type="submit">Save profile details</button></form><button class="btn secondary" style="margin-top:10px" onclick="closeProfile();openCheckout()">Choose address at checkout →</button></div>`; if($('#pCity')) $('#pCity').value=c.city||'Buldhana';
  }
  async function saveProfile(e){
    e.preventDefault(); const phone=normalizeIndianPhone($('#pPhone').value.trim());
    if(!phone) return toast('Enter a valid 10-digit Indian mobile number');
    profile={name:$('#pName').value.trim(),phone,email:$('#pEmail').value.trim(),address:$('#pAddress').value.trim(),city:$('#pCity').value}; saveLocal(); await syncProfile(); toast('Profile and default address updated'); renderProfileDetails();
  }
  window.saveProfile=saveProfile;

  function reveal(){ $$('.reveal').forEach(el=>{ if('IntersectionObserver' in window) new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting&&e.target.classList.add('visible')),{threshold:.1}).observe(el); else el.classList.add('visible'); }); }
  function renderFarmers(){ const box=$('#farmersGrid'); if(!box)return; box.innerHTML=FARMERS.length ? FARMERS.map(f=>`<article class="farmer-card"><div class="farmer-avatar">👨‍🌾</div><h3>${esc(f.name)}</h3><b>${esc(f.farm)}</b><small>${esc(f.loc)}</small><p>${esc(f.story)}</p><small>🌱 ${esc(f.specialty)}</small></article>`).join('') : '<div class="notice">Verified farmer profiles will appear here as sellers join FreshVeggies.</div>'; }

  function init(){
    migrateV5(); setupFirebaseEvents(); renderProducts(); renderFarmers(); renderCart(); reveal();
    $$('.pay input').forEach(x=>x.addEventListener('change',updatePaymentRule));
    if(window.FV_SYNC?.authenticated) { startRealtimeOrderSync(); startMarketplaceSync(); }
    showSyncBadge(window.FV_SYNC?.authenticated ? 'Live cloud sync' : 'Connecting to cloud…');
  }
  document.addEventListener('DOMContentLoaded', init);
})();
