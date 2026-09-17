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

  const VEGS = [
    {name:'Tomato',cat:'Fresh',price:40,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Tomato.png',farmer:'Patil Fresh Fields',desc:'Juicy, ripe tomatoes for daily cooking.',badge:'Harvested Today'},
    {name:'Potato',cat:'Root',price:35,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Potato.png',farmer:'Jadhav Root Farm',desc:'Everyday potatoes, sorted fresh.',badge:'Farm Fresh'},
    {name:'Carrot',cat:'Root',price:60,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Karotte.png',farmer:'Jadhav Root Farm',desc:'Crisp carrots with natural sweetness.',badge:'Fresh Pick'},
    {name:'Onion',cat:'Root',price:45,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Onion.png',farmer:'Jadhav Root Farm',desc:'Kitchen staple sourced from local growers.',badge:'Daily Essential'},
    {name:'Green Chilli',cat:'Fresh',price:80,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Chili.png',farmer:'Patil Fresh Fields',desc:'Fresh green chillies with a bright bite.',badge:'Fresh'},
    {name:'Spinach',cat:'Leafy',price:30,unit:'bunch',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Spinach.png',farmer:'Deshmukh Green Farm',desc:'Tender leafy greens packed close to delivery.',badge:"Today's Harvest"},
    {name:'Cabbage',cat:'Leafy',price:35,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Cabbage.png',farmer:'Deshmukh Green Farm',desc:'Crisp cabbage for sabzi and salads.',badge:'Farm Fresh'},
    {name:'Cauliflower',cat:'Special',price:55,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Cauliflower.png',farmer:'Deshmukh Green Farm',desc:'Seasonal cauliflower, carefully sorted.',badge:'Seasonal'},
    {name:'Broccoli',cat:'Special',price:120,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Broccoli.png',farmer:'Deshmukh Green Farm',desc:'Fresh broccoli for healthy meals.',badge:'Premium'},
    {name:'Capsicum',cat:'Fresh',price:90,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Capsicum.png',farmer:'Patil Fresh Fields',desc:'Crisp green capsicum with a fresh crunch.',badge:'Fresh'},
    {name:'Beetroot',cat:'Root',price:65,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Beetroot.png',farmer:'Jadhav Root Farm',desc:'Vibrant beetroot, great for sabzi and juice.',badge:'Farm Pick'},
    {name:'Coriander',cat:'Herbs',price:20,unit:'bunch',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Coriander.png',farmer:'Deshmukh Green Farm',desc:'Fragrant coriander harvested for freshness.',badge:'Morning Harvest'},
    {name:'Lady Finger',cat:'Fresh',price:70,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Okra.png',farmer:'Patil Fresh Fields',desc:'Tender okra selected for daily kitchens.',badge:'Fresh'},
    {name:'Brinjal',cat:'Fresh',price:55,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Aubergine.png',farmer:'Patil Fresh Fields',desc:'Fresh local brinjal for everyday recipes.',badge:'Local Farm'},
    {name:'Bottle Gourd',cat:'Fresh',price:40,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Bottle_gourd.png',farmer:'Patil Fresh Fields',desc:'Light, fresh bottle gourd.',badge:'Daily Fresh'},
    {name:'Green Peas',cat:'Special',price:110,unit:'kg',img:'https://commons.wikimedia.org/wiki/Special:FilePath/Peas_in_pod.png',farmer:'Deshmukh Green Farm',desc:'Sweet green peas when in season.',badge:'Seasonal'}
  ];

  const FARMERS = [
    {name:'Ramesh Patil',farm:'Patil Fresh Fields',loc:'Buldhana, Maharashtra',specialty:'Tomato · chilli · seasonal vegetables',story:'Family farming with a focus on fresh, short-distance supply.'},
    {name:'Sunita Deshmukh',farm:'Deshmukh Green Farm',loc:'Buldhana, Maharashtra',specialty:'Leafy greens · herbs · seasonal greens',story:'Harvests leafy produce close to dispatch so it reaches kitchens crisp.'},
    {name:'Mahesh Jadhav',farm:'Jadhav Root Farm',loc:'Buldhana, Maharashtra',specialty:'Potato · carrot · onion · beetroot',story:'Local root-vegetable grower supplying nearby households.'}
  ];

  let cart = readJSON(KEY.cart, []);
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

  function backendReady() {
    const s = window.FV_SYNC;
    return !!(s && s.enabled && s.authenticated && s.uid && s.client);
  }

  function rowToOrder(row) {
    if (!row) return null;
    return {
      ...row,
      ownerUid: row.owner_uid,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      statusHistory: row.status_history || [],
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status
    };
  }

  function orderToRow(order) {
    return {
      id: order.id,
      owner_uid: FV_SYNC.uid,
      created_at: order.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
      customer: order.customer || {},
      slot: order.slot || '',
      items: order.items || [],
      subtotal: Number(order.subtotal || 0),
      delivery: Number(order.delivery || 0),
      total: Number(order.total || 0),
      payment_method: order.paymentMethod || 'online',
      payment_status: order.paymentStatus || 'created',
      status: order.status || 'placed',
      status_history: order.statusHistory || [],
      version: 'V7'
    };
  }

  async function syncProfile() {
    if (!backendReady() || !profile) return false;
    try {
      const payload = {
        user_id: FV_SYNC.uid,
        name: profile.name || '',
        phone: profile.phone || '',
        email: profile.email || '',
        address: profile.address || '',
        city: profile.city || cfg.city,
        pincode: profile.pincode || '',
        updated_at: new Date().toISOString()
      };
      const {error} = await FV_SYNC.client.from('profiles').upsert(payload, {onConflict:'user_id'});
      if(error) throw error;
      return true;
    } catch (err) {
      console.warn('[V7] profile sync failed', err); return false;
    }
  }

  async function syncOrder(order) {
    if (!backendReady()) throw new Error('Supabase is not connected.');
    const {error} = await FV_SYNC.client.from('orders').insert(orderToRow(order));
    if(error) throw error;
    return order;
  }

  function applyRealtimeOrders(rows) {
    orders = rows.map(rowToOrder).filter(Boolean)
      .sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
    writeJSON(KEY.orders, orders);
    renderProfileOrders();
  }

  async function startRealtimeOrderSync() {
    if (!backendReady() || orderListener) return;
    try {
      const {data,error}=await FV_SYNC.client
        .from('orders').select('*')
        .eq('owner_uid',FV_SYNC.uid)
        .order('created_at',{ascending:false});
      if(error) throw error;
      applyRealtimeOrders(data||[]);

      const channel=FV_SYNC.client.channel('customer-orders-'+FV_SYNC.uid);
      orderListener=channel
        .on('postgres_changes',
          {event:'*',schema:'public',table:'orders',filter:`owner_uid=eq.${FV_SYNC.uid}`},
          payload=>{
            const row=payload.new||payload.old;
            if(!row)return;
            const idx=orders.findIndex(o=>o.id===row.id);
            if(payload.eventType==='DELETE'){if(idx>=0)orders.splice(idx,1);}
            else {const mapped=rowToOrder(row);if(idx>=0)orders[idx]=mapped;else orders.push(mapped);}
            orders.sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
            writeJSON(KEY.orders,orders);
            renderProfileOrders();
            showSyncBadge('Live cloud sync');
          })
        .subscribe(status=>{
          if(status==='SUBSCRIBED')showSyncBadge('Live cloud sync');
          else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')showSyncBadge('Realtime reconnecting…');
        });
      FV_SYNC.channel=channel;
    }catch(err){
      console.error('[V7] realtime order listener failed',err);
      toast('Live order sync temporarily unavailable.');
    }
  }

  function setupBackendEvents() {
    window.addEventListener('fv:supabase-ready', async () => {
      if(FV_SYNC.role==='customer'){
        await startRealtimeOrderSync();
        await syncProfile();
      }
      showSyncBadge('Live cloud sync');
    });
    window.addEventListener('fv:supabase-auth', e => {
      if(e.detail.authenticated && FV_SYNC.role==='customer') startRealtimeOrderSync();
    });
    window.addEventListener('fv:supabase-status', e => {
      if(e.detail.type==='error') showSyncBadge('Cloud unavailable · local mode');
    });
  }

  function showSyncBadge(text) {
    let el = $('#fvSyncBadge');
    if (!el) { el = document.createElement('div'); el.id = 'fvSyncBadge'; el.className = 'sync-badge'; document.body.appendChild(el); }
    el.textContent = '● ' + text;
  }

  function cats() {
    const list = ['All','Leafy','Root','Fresh','Special','Herbs'];
    const icons = {All:'🥬',Leafy:'🌿',Root:'🥕',Fresh:'🍅',Special:'🥦',Herbs:'🌱'};
    const box = $('#chips'); if (!box) return;
    box.innerHTML = list.map(x => `<button class="chip ${category === x ? 'active' : ''}" onclick="setCategory('${x}')">${icons[x]} ${x}</button>`).join('');
  }
  window.setCategory = x => { category = x; renderProducts(); };

  function renderProducts() {
    cats();
    const q = ($('#search')?.value || '').trim().toLowerCase();
    let list = VEGS.filter(v => (category === 'All' || v.cat === category) && (!q || `${v.name} ${v.desc} ${v.farmer}`.toLowerCase().includes(q)));
    const sort = $('#sort')?.value;
    if (sort === 'low') list.sort((a,b) => a.price - b.price);
    if (sort === 'high') list.sort((a,b) => b.price - a.price);
    if (sort === 'name') list.sort((a,b) => a.name.localeCompare(b.name));
    const box = $('#products'); if (!box) return;
    box.innerHTML = list.length ? list.map(v => {
      const item = cart.find(x => x.name === v.name);
      return `<article class="product"><span class="badge">${esc(v.badge)}</span><div class="product-img"><img src="${esc(v.img)}" alt="${esc(v.name)}" loading="lazy" onerror="this.style.display='none'"></div><h3>${esc(v.name)}</h3><div class="farmer">🚜 ${esc(v.farmer)}</div><div class="product-bottom"><div class="price">${money(v.price)} <small>/ ${esc(v.unit)}</small></div>${item ? `<div class="qty"><button onclick="changeQty('${esc(v.name)}',-1)">−</button><b>${item.qty}</b><button onclick="changeQty('${esc(v.name)}',1)">+</button></div>` : `<button class="add" onclick="addToCart('${esc(v.name)}')">Add +</button>`}</div></article>`;
    }).join('') : '<div class="notice">No vegetables found. Try another search.</div>';
  }

  function addToCart(name) {
    const item = cart.find(x => x.name === name);
    if (item) item.qty += 1;
    else {
      const v = VEGS.find(x => x.name === name); if (!v) return;
      cart.push({name:v.name,qty:1,price:v.price,unit:v.unit,img:v.img});
    }
    saveLocal(); renderProducts(); renderCart(); toast(`${name} added to basket`);
  }
  function changeQty(name, delta) {
    const item = cart.find(x => x.name === name); if (!item) return;
    item.qty += delta; if (item.qty <= 0) cart = cart.filter(x => x.name !== name);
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
    if ($('#cartItems')) $('#cartItems').innerHTML = cart.length ? cart.map(x => `<div class="cart-line"><img src="${esc(x.img)}" alt="${esc(x.name)}"><div><b>${esc(x.name)}</b><small>${money(x.price)} / ${esc(x.unit)}</small></div><div class="qty"><button onclick="changeQty('${esc(x.name)}',-1)">−</button><b>${x.qty}</b><button onclick="changeQty('${esc(x.name)}',1)">+</button></div></div>`).join('') : '<div class="notice">Your basket is empty. Add some fresh vegetables 🌱</div>';
    if ($('#subtotal')) $('#subtotal').textContent = money(t.subtotal);
    if ($('#delivery')) $('#delivery').textContent = t.fee ? money(t.fee) : 'FREE';
    if ($('#total')) $('#total').textContent = money(t.total);
    const rule = $('#paymentRule');
    if (rule) { rule.classList.toggle('hidden', !t.subtotal || t.subtotal < 500); if (t.subtotal >= 500) rule.textContent = '🔒 Orders of ₹500+ require online payment before delivery.'; }
  }

  function openCart(){ $('#cart')?.classList.add('open'); $('#overlay')?.classList.add('show'); }
  function closeCart(){ $('#cart')?.classList.remove('open'); $('#overlay')?.classList.remove('show'); }
  function toggleMenu(){ $('#nav')?.classList.toggle('show'); }
  window.openCart=openCart; window.closeCart=closeCart; window.toggleMenu=toggleMenu;

  function prefillCheckout() {
    const p = profile || orders[0]?.customer || null;
    const saved = $('input[name="addressChoice"][value="saved"]');
    const fresh = $('input[name="addressChoice"][value="new"]');
    if (!p) { if (fresh) fresh.checked = true; toggleAddressChoice(); return; }
    if ($('#savedAddressBox')) $('#savedAddressBox').innerHTML = `<div><b>Saved address</b><p>${esc(p.name)} · ${esc(p.phone)}<br>${esc(p.address)}, ${esc(p.city || cfg.city)} - ${esc(p.pincode)}</p><button type="button" class="btn secondary" onclick="useNewAddress()">Change / use another address</button></div>`;
    $('#cName').value=p.name||''; $('#cPhone').value=p.phone||''; $('#cEmail').value=p.email||''; $('#cAddress').value=p.address||''; $('#cPin').value=p.pincode||'';
    if (saved) saved.checked=true; toggleAddressChoice();
  }
  function useNewAddress(){ const r=$('input[name="addressChoice"][value="new"]'); if(r){r.checked=true; toggleAddressChoice();} }
  function toggleAddressChoice(){
    const saved = $('input[name="addressChoice"]:checked')?.value === 'saved';
    $('#savedAddressBox')?.classList.toggle('hidden', !saved);
    ['cName','cPhone','cEmail','cAddress','cPin'].forEach(id => { const el=$('#'+id); if(el) el.disabled=false; });
    if (saved && profile) {
      $('#cName').value=profile.name||''; $('#cPhone').value=profile.phone||''; $('#cEmail').value=profile.email||''; $('#cAddress').value=profile.address||''; $('#cPin').value=profile.pincode||'';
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
    else { if(cod) cod.style.opacity='1'; if(radio) radio.disabled=false; if($('#checkoutNotice')) $('#checkoutNotice').textContent=cfg.razorpayKeyId ? '💳 Razorpay online payment or cash on delivery below ₹500.' : '⚠️ Online payment is not configured. You can still use COD below ₹500.'; }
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
      customer:{name:$('#cName').value.trim(),phone:$('#cPhone').value.trim(),email:$('#cEmail').value.trim(),address:$('#cAddress').value.trim(),city:cfg.city,pincode:$('#cPin').value.trim()},
      slot:$('#cSlot').value,
      items:cart.map(x=>({...x})), subtotal:t.subtotal, delivery:t.fee, total:t.total,
      paymentMethod:currentPayment(), paymentStatus:currentPayment()==='cod'?'pending':'created',
      status:'placed', statusHistory:[{status:'placed',at:new Date().toISOString()}], version:'V6'
    };
  }

  function razorpayPay(order){
    return new Promise((resolve,reject)=>{
      if(!cfg.razorpayKeyId || !window.Razorpay) return reject(new Error('Online payment is not configured. Add razorpayKeyId in config.js.'));
      const r=new Razorpay({key:cfg.razorpayKeyId,amount:Math.round(order.total*100),currency:'INR',name:cfg.brand||'FreshVeggies',description:`Vegetable order ${order.id}`,prefill:{name:order.customer.name,email:order.customer.email,contact:order.customer.phone},notes:{order_id:order.id,delivery_city:cfg.city},theme:{color:'#164b2b'},handler:res=>{order.paymentStatus='submitted';order.razorpayPaymentId=res.razorpay_payment_id;order.razorpayOrderId=res.razorpay_order_id||'';resolve(res)},modal:{ondismiss:()=>reject(new Error('Payment cancelled'))}});
      r.open();
    });
  }

  async function placeOrder(e){
    e.preventDefault(); if(syncingOrder) return;
    const t=totals(), order=createOrder();
    const {name,phone,email,address,pincode}=order.customer;
    if(!name || !email || !address) return toast('Please complete your delivery details');
    if(!cfg.deliveryAreas.includes(order.customer.city)) return toast('Delivery is available only in Buldhana or Chikhli');
    if(!/^\+91[6-9]\d{9}$/.test(phone)) return toast('Enter a valid Indian mobile number');
    if(!/^\d{6}$/.test(pincode)) return toast('Enter a valid 6-digit pincode');
    if(t.subtotal>=500 && order.paymentMethod==='cod') return toast('₹500+ orders require online payment');
    if(order.paymentMethod==='online') { try { await razorpayPay(order); } catch(err) { return toast(err.message || 'Payment cancelled'); } }
    syncingOrder=true;
    try {
      if($('#saveNewAddress')?.checked || !profile) { profile={...order.customer}; await syncProfile(); }
      const uid = backendReady() ? FV_SYNC.uid : ('offline-'+(localStorage.getItem('fv_guest_id_v6')||Date.now()));
      order.ownerUid=uid;
      orders.unshift(order); writeJSON(KEY.orders,orders);
      const ids=readJSON(KEY.orderIds,[]); ids.unshift(order.id); writeJSON(KEY.orderIds,[...new Set(ids)].slice(0,100));
      if(backendReady()) await syncOrder(order); else console.warn('[V7] Supabase unavailable; order retained locally.');
      await sendEmail(order);
      cart=[]; saveLocal(); renderProducts(); renderCart(); showSuccess(order);
    } catch(err) {
      console.error('[V7] order creation failed',err);
      toast(err.message || 'Could not place order.');
    } finally { syncingOrder=false; }
  }
  window.placeOrder=placeOrder;

  function showSuccess(o){
    $('#success')?.classList.remove('hidden'); $('#checkoutForm')?.classList.add('hidden');
    if($('#success')) $('#success').innerHTML=`<div style="font-size:52px">🌱</div><h3>Order received!</h3><p><b>${esc(o.id)}</b><br>${money(o.total)} · ${o.paymentMethod==='cod'?'Cash on delivery':'Online payment submitted — manager verification pending'}<br>Delivery: ${esc(o.slot)}<br><b>${esc(cfg.city)}</b></p><div class="notice">Your order can be updated live by the manager: Confirmed → Preparing → Dispatched → Out for delivery → Delivered.</div><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn primary" onclick="openProfile();closeCheckout()">View order</button><a class="btn secondary" target="_blank" rel="noopener" href="${waUrl(o)}">WhatsApp manager</a></div>`;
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
    catch(err){ console.warn('[V7] EmailJS failed',err); return false; }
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
    box.innerHTML=orders.map(o=>{const idx=statusSteps.indexOf(o.status); return `<div class="order-profile"><div style="display:flex;justify-content:space-between;gap:10px"><div><h3>${esc(o.id)}</h3><small>${new Date(o.createdAt).toLocaleString('en-IN')}</small></div><b>${money(o.total)}</b></div><div class="order-status">${statusSteps.map((s,i)=>`<span class="status-pill ${i<=idx?'done':''}">${i<=idx?'✓ ':''}${prettyStatus(s)}</span>`).join('')}</div><small>${o.items.map(x=>`${esc(x.name)} × ${x.qty}`).join(' · ')}</small><div class="notice">📍 ${esc(o.customer.address)}, ${esc(o.customer.city||cfg.city)} · ${esc(o.slot)}<br>Payment: ${esc(o.paymentMethod)} · ${esc(o.paymentStatus)}<br>${o.status ? `Status: <b>${prettyStatus(o.status)}</b>` : ''}</div>${cleanPhone(o.customer?.phone).length===10?`<a class="btn secondary" target="_blank" rel="noopener" href="${customerWaUrl(o)}">WhatsApp update</a>`:''}</div>`;}).join('');
  }

  function renderProfileDetails(){
    const c=profile||orders[0]?.customer||{}; const box=$('#profileDetails'); if(!box) return;
    box.innerHTML=`<div class="profile-detail"><div class="notice">📍 Delivery is currently available only in ${esc(cfg.city)}, ${esc(cfg.state)}.</div><form onsubmit="saveProfile(event)"><div class="form-grid" style="padding:0"><label>Full name *<input id="pName" required value="${esc(c.name||'')}"></label><label>Mobile *<input id="pPhone" maxlength="10" inputmode="numeric" required value="${esc(c.phone||'')}"></label><label>Email *<input id="pEmail" type="email" required value="${esc(c.email||'')}"></label><label>City<input value="${esc(cfg.city)}" readonly></label><label class="full">Default delivery address *<textarea id="pAddress" required>${esc(c.address||'')}</textarea></label><label>Pincode *<input id="pPin" maxlength="6" inputmode="numeric" required value="${esc(c.pincode||'')}"></label></div><button class="btn primary" type="submit">Save profile details</button></form><button class="btn secondary" style="margin-top:10px" onclick="closeProfile();openCheckout()">Choose address at checkout →</button></div>`;
  }
  async function saveProfile(e){
    e.preventDefault(); const phone=$('#pPhone').value.trim(),pin=$('#pPin').value.trim();
    if(!/^\+91[6-9]\d{9}$/.test(phone)) return toast('Enter a valid Indian mobile number'); if(!/^\d{6}$/.test(pin)) return toast('Enter a valid 6-digit pincode');
    profile={name:$('#pName').value.trim(),phone,email:$('#pEmail').value.trim(),address:$('#pAddress').value.trim(),city:cfg.city,pincode:pin}; saveLocal(); await syncProfile(); toast('Profile and default address updated'); renderProfileDetails();
  }
  window.saveProfile=saveProfile;

  function reveal(){ $$('.reveal').forEach(el=>{ if('IntersectionObserver' in window) new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting&&e.target.classList.add('visible')),{threshold:.1}).observe(el); else el.classList.add('visible'); }); }
  function renderFarmers(){ const box=$('#farmersGrid'); if(!box)return; box.innerHTML=FARMERS.map(f=>`<article class="farmer-card"><div class="farmer-avatar">👨‍🌾</div><h3>${esc(f.name)}</h3><b>${esc(f.farm)}</b><small>${esc(f.loc)}</small><p>${esc(f.story)}</p><small>🌱 ${esc(f.specialty)}</small></article>`).join(''); }

  function init(){
    migrateV5(); setupBackendEvents(); renderProducts(); renderFarmers(); renderCart(); reveal();
    $$('.pay input').forEach(x=>x.addEventListener('change',updatePaymentRule));
    if(window.FV_SYNC?.authenticated) startRealtimeOrderSync();
    showSyncBadge(window.FV_SYNC?.authenticated ? 'Live cloud sync' : 'Connecting to cloud…');
  }
  document.addEventListener('DOMContentLoaded', init);
})();
