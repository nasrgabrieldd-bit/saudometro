const today=new Date().toISOString().slice(0,10);
const U="11111111-1111-1111-1111-111111111111", C="22222222-2222-2222-2222-222222222222";
const T={
 profiles:[{id:U,couple_id:C,role:"tata",display_name:"Bia",created_at:new Date().toISOString()},{id:"33333333-3333-3333-3333-333333333333",couple_id:C,role:"gabriel",display_name:"Léo"}],
 couples:[{id:C,code:"CAPI42",created_at:new Date().toISOString()}],
 moods:[{id:"m1",couple_id:C,day:today,role:"gabriel",mood:"cansada",mood_partner:"saudade",wants_to_talk:"talvez",note:"",updated_at:new Date().toISOString()},{id:"m2",couple_id:C,day:today,role:"tata",mood:"feliz",mood_partner:"apaixonada",wants_to_talk:"sim",note:"",updated_at:new Date().toISOString()}],
 saudade_checks:[{id:"s1",couple_id:C,role:"gabriel",day:today,level:9,updated_at:new Date().toISOString()},{id:"s2",couple_id:C,role:"tata",day:today,level:6,updated_at:new Date().toISOString()}],
 month_plans:[{id:"p1",couple_id:C,month:today.slice(0,7),base_target:2,carry_in:0}],
 couple_settings:[{couple_id:C,names:{gabriel:"Léo",tata:"Bia"},genders:{gabriel:"homem",tata:"mulher"},emojis:{gabriel:"🦁",tata:"🦋"},features:{}}],
 coin_balances:[{couple_id:C,role:"gabriel",balance:120},{couple_id:C,role:"tata",balance:85}],
};
function q(table){let rows=T[table]||[];const o={
 select(){return o},eq(){return o},neq(){return o},in(){return o},gte(){return o},lte(){return o},gt(){return o},lt(){return o},is(){return o},not(){return o},or(){return o},order(){return o},limit(){return o},range(){return o},match(){return o},filter(){return o},ilike(){return o},like(){return o},contains(){return o},
 insert(){return o},update(){return o},upsert(){return o},delete(){return o},
 single(){return Promise.resolve({data:rows[0]||null,error:null})},
 maybeSingle(){return Promise.resolve({data:rows[0]||null,error:null})},
 then(a,b){return Promise.resolve({data:rows,error:null,count:rows.length}).then(a,b)}};return o}
const chan={on(){return chan},subscribe(){return chan},unsubscribe(){}};
const session={user:{id:U,email:"leo@exemplo.com",is_anonymous:false,app_metadata:{provider:"google"},user_metadata:{}},access_token:"x",refresh_token:"y",expires_at:9999999999};
export const SUPABASE_URL="https://exemplo.supabase.co";
export const isConfigured=true;
export const supabase={
 auth:{getSession:async()=>({data:{session},error:null}),getUser:async()=>({data:{user:session.user},error:null}),refreshSession:async()=>({data:{session},error:null}),signOut:async()=>({error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 from:q, rpc:async()=>({data:null,error:null}), channel:()=>chan, removeChannel(){}, 
 storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:""}}),createSignedUrl:async()=>({data:{signedUrl:""},error:null}),upload:async()=>({data:{},error:null}),list:async()=>({data:[],error:null})})},
 functions:{invoke:async()=>({data:null,error:null})}
};
