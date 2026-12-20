/* FreshVeggies V6.2 — Firebase bootstrap. Customer = anonymous auth; manager = email/password + /admins/{uid}. */
(()=>{'use strict';const cfg=window.FV_CONFIG||{},f=cfg.firebase||{},s={enabled:false,authenticated:false,uid:null,db:null,auth:null,storage:null,connected:false,role:'customer'};window.FV_SYNC=s;
 const emit=(n,d={})=>window.dispatchEvent(new CustomEvent(n,{detail:d}));
 const valid=()=>!!(window.firebase&&f.apiKey&&f.authDomain&&f.databaseURL&&f.projectId&&f.appId);
 const status=(type,message)=>emit('fv:firebase-status',{type,message,at:new Date().toISOString()});
 async function initCustomer(){if(!valid()){status('error','Firebase configuration missing');return false}try{ s.app=firebase.apps.length?firebase.app():firebase.initializeApp(f);s.db=firebase.database();s.auth=firebase.auth();s.storage=firebase.storage();s.enabled=true;
   s.db.ref('.info/connected').on('value',x=>{s.connected=x.val()===true;emit('fv:firebase-connection',{connected:s.connected})});
   let u=s.auth.currentUser;if(!u)u=(await s.auth.signInAnonymously()).user;s.uid=u.uid;s.authenticated=true;s.role='customer';localStorage.setItem('fv_uid_v62',u.uid);status('ready','Firebase ready');emit('fv:firebase-ready',{uid:u.uid,role:'customer'});return true;
 }catch(e){console.error(e);s.enabled=false;s.authenticated=false;status('error',e.message||'Firebase error');emit('fv:firebase-error',{error:e});return false}}
 async function initAdmin(email,password){if(!valid())throw Error('Firebase configuration missing');if(!s.app)s.app=firebase.apps.length?firebase.app():firebase.initializeApp(f);s.db=firebase.database();s.auth=firebase.auth();s.storage=firebase.storage();s.enabled=true;
   const cred=await s.auth.signInWithEmailAndPassword(email,password);const ok=!!(await s.db.ref('admins/'+cred.user.uid).once('value')).val();if(!ok){await s.auth.signOut();throw Error('This account is not authorized as a FreshVeggies manager.');}s.uid=cred.user.uid;s.authenticated=true;s.role='admin';sessionStorage.setItem('fv_admin_uid',s.uid);emit('fv:admin-ready',{uid:s.uid});return true;}
 s.init=initCustomer;s.initAdmin=initAdmin;s.ready=()=>s.enabled&&s.authenticated&&!!s.uid&&!!s.db;s.admin=()=>s.ready()&&s.role==='admin';
 if(document.body?.dataset.page!=='admin')initCustomer();
})();
