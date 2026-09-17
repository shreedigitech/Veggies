/* FreshVeggies V7 — Supabase Auth + PostgreSQL Realtime */
(()=>{'use strict';
  const cfg=window.FV_CONFIG||{}, b=cfg.backend||{};
  const s={enabled:false,authenticated:false,uid:null,user:null,client:null,connected:false,role:'customer',channel:null};
  window.FV_SYNC=s;
  const emit=(n,d={})=>window.dispatchEvent(new CustomEvent(n,{detail:d}));
  const status=(type,message)=>emit('fv:supabase-status',{type,message,at:new Date().toISOString()});
  const valid=()=>!!(b.ENABLE_BACKEND && b.SUPABASE_URL && b.SUPABASE_ANON_KEY && window.supabase?.createClient);

  async function boot(){
    if(!valid()){status('error','Supabase configuration missing');return false}
    try{
      if(!s.client)s.client=window.supabase.createClient(b.SUPABASE_URL,b.SUPABASE_ANON_KEY,{
        auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
      });
      s.enabled=true;
      const {data:{session}}=await s.client.auth.getSession();
      if(session?.user){s.user=session.user;s.uid=session.user.id;s.authenticated=true;}
      s.client.auth.onAuthStateChange((_event,session2)=>{
        s.user=session2?.user||null;s.uid=s.user?.id||null;s.authenticated=!!s.user;
        emit('fv:supabase-auth',{authenticated:s.authenticated,uid:s.uid});
      });
      status('ready','Supabase client ready');
      return true;
    }catch(e){console.error(e);status('error',e.message||'Supabase error');return false}
  }

  async function initCustomer(){
    if(!await boot())return false;
    if(!s.user){
      const {data,error}=await s.client.auth.signInAnonymously();
      if(error)throw error;
      s.user=data.user;
    }
    s.uid=s.user.id;s.authenticated=true;s.role='customer';
    localStorage.setItem('fv_uid_v7',s.uid);
    emit('fv:supabase-ready',{uid:s.uid,role:'customer'});
    return true;
  }

  async function initAdmin(email,password){
    if(!await boot())throw Error('Supabase configuration missing.');
    const {data,error}=await s.client.auth.signInWithPassword({email,password});
    if(error)throw error;
    s.user=data.user;s.uid=data.user.id;
    const {data:isAdmin,error:roleError}=await s.client.rpc('is_admin');
    if(roleError)throw roleError;
    if(isAdmin!==true){
      await s.client.auth.signOut();
      throw Error('This account is not authorized as a FreshVeggies manager.');
    }
    s.authenticated=true;s.role='admin';
    sessionStorage.setItem('fv_admin_uid',s.uid);
    emit('fv:supabase-ready',{uid:s.uid,role:'admin'});
    return true;
  }

  async function signOut(){
    if(s.channel){await s.client.removeChannel(s.channel);s.channel=null;}
    await s.client?.auth.signOut();
    s.authenticated=false;s.user=null;s.uid=null;s.role='customer';
  }

  s.init=initCustomer;s.initAdmin=initAdmin;s.signOut=signOut;
  s.ready=()=>s.enabled&&s.authenticated&&!!s.uid&&!!s.client;
  s.admin=()=>s.ready()&&s.role==='admin';
  s.boot=boot;
  if(document.body?.dataset.page!=='admin')initCustomer().catch(e=>{console.error(e);status('error',e.message||'Customer authentication failed');});
})();