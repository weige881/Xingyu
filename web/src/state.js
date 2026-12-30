import {currentFacts,parseFacts,emptyProfile,addTurn,editFields,uid,factsTitle} from './dialog.js'
import {here,labels,installed,cityNames} from './catalog.js'
import {suggest,diffPlans} from './planner.js'

// 会话中撤回的起点优先于旧快照。清空想法不改变原站序和时间。
export function routeOrigin(s){
 return !s||s.declined?.includes('origin')?'':s.facts?.origin??s.plan?.origin??''
}
export function emptyLibrary(){
 return {profile:emptyProfile(),bookmarks:[],copies:[],live:[],rev:0}
}
export function propose(s,next){
 if(!s.plan||!next)return {error:'原行程已经改变，请重新生成。'}
 return s.proposal={id:uid(),base:s.plan.version,plan:next,expires:Math.floor(Date.now()/1000)+1800}
}
export function accept(s,id){
 const a=s.proposal
 if(!a||!s.plan||a.id!==id||a.base!==s.plan.version)return {error:'行程已更新，这个预览已失效。请按最新路线重新预览。'}
 if(!a.expires||a.expires*1000<=Date.now())return {error:'这份预览已超过 30 分钟，请重新生成。原行程保留。'}
 const previous=s.plan
 s.plan={...structuredClone(a.plan),version:a.base+1}
 s.proposal=null
 const change=diffPlans(previous,s.plan)
 addTurn(s,'采用这版调整',{kind:'plan',reply:'行程已经更新。'+change.slice(0,1).join(''),plan:structuredClone(s.plan)})
 return {plan:s.plan}
}
export function manual(s,action,values){
 const r=suggest(s.plan,action,values)
 if(!r.plan)return r
 s.plan={...r.plan,version:s.plan.version+1,manual:true}
 s.proposal=null
 if(action==='origin')editFields(s,{origin:values.origin})
 if(action==='date')editFields(s,{date:values.date})
 if(action==='start'&&!values.day)editFields(s,{start:values.time})
 if(action==='transport')editFields(s,{move:values.mode})
 s.time=Date.now()
 return {plan:s.plan}
}
export function toggleReaction(m,value){
 m.vote=m.vote===value?0:value
 return m.vote
}
export function forkQuestion(p,question,reply){
 return {place:p.name,city:p.city,question:question.slice(0,360),reply:reply.slice(0,240)}
}
export function favorite(library,id){
 if(!here(id))return false
 const ids=library.bookmarks
 if(ids.includes(id)){library.bookmarks=ids.filter(x=>x!==id);return false}
 if(ids.length>=300)throw Error('已收藏 300 个地点，请先整理一下。')
 ids.unshift(id);return true
}
export function saveCopy(library,plan){
 if(library.copies.length>=80)throw Error('已收藏 80 份路线，请先整理一下。')
 const copy={id:uid(),at:Date.now(),plan:structuredClone(plan)}
 library.copies.unshift(copy)
 return copy
}
export function shareContent(plan){
 return {days:plan.days.map(d=>({city:d.city,start:d.start,stops:d.stops.map(({id,minutes})=>({id,minutes}))})),move:plan.move,pace:plan.pace==='慢慢来'?'慢慢来':'自在'}
}
export function sharedPlan(obj){
 return {...shareContent(obj),title:[...new Set(obj.days.map(d=>d.city))].join(' · ')+'漫游',date:'',origin:'',version:1,budget:null,company:'',manual:false,notes:['这是一份公开路线副本，日期和私人出发地已隐藏。']}
}
// 长期记忆只接收已定义的选项，不将自由文本、精确位置或临时情绪写入。
export const rememberable={city:cityNames,company:['独自','两人','朋友','亲子','家人','长辈'],pace:['慢慢来','自在','多逛逛'],tags:Object.keys(labels)}
export const memoryText=v=>Array.isArray(v)?v.map(x=>labels[x]||x).join('、'):v
export function remember(profile,key,value,lock=true){
 if(!Object.hasOwn(rememberable,key))return false
 if(value==null||value===''||Array.isArray(value)&&!value.length){
  delete profile.fields[key]
  delete profile.pending[key]
  if(!profile.blocked.includes(key))profile.blocked.push(key)
  profile.locked=profile.locked.filter(x=>x!==key)
  return true
 }
 if(profile.mode==='off')return false
 const valid=key==='tags'?Array.isArray(value)&&value.length<=20&&value.every(t=>rememberable.tags.includes(t)):rememberable[key].includes(value)
 if(!valid)return false
 profile.fields[key]=structuredClone(value)
 profile.blocked=profile.blocked.filter(x=>x!==key)
 if(lock&&!profile.locked.includes(key))profile.locked.push(key)
 delete profile.pending[key]
 return true
}
export function offerMemory(profile,s,m,allowAuto){
 if(!m||profile?.mode==='off'||m.mode==='non_task'||['photo','agency','notice','travel','evidence'].includes(m.kind))return []
 const explicit=/(请|帮我)?记住|以后都|下次也|记一下/.test(m.text)
 if(!explicit&&!/总是|平时|每次都|一般都|通常|我喜欢|我偏爱|一直喜欢|我常/.test(m.text))return []
 if(/不要记|别记|不许记|不用记|别存|不要存|仅这次|就这次/.test(m.text))return []
 const result=[]
 // 只分析本轮表达稳定偏好的部分，不能把前文标签、临时情绪或模型推断混入画像。
 const tokens=m.text.split(/[，。！？；,;!?]/).map(s=>s.trim()).filter(Boolean)
 const marker=/(?:记一下|记住|以后都|下次也|总是|平时|每次都|一般都|通常|我喜欢|我偏爱|一直喜欢|我常)/
 const phrases=tokens.filter(t=>marker.test(t)).map(t=>t.slice(t.search(marker)))
 if(!phrases.length||/不想记|不用保存|不要保存|不必记|不要把|不希望.{0,5}记/.test(m.text))return []
 const {changes}=parseFacts(phrases.join('，'),{facts:{}})
 for(const [key,parsed] of Object.entries(changes)){
  const value=key==='tags'?parsed?.filter(t=>s.facts.tags?.includes(t)):parsed
  if(!value||key!=='tags'&&value!==s.facts[key])continue
  if(!Object.hasOwn(rememberable,key)||s.declined.includes(key))continue
  if(!explicit&&(profile.blocked.includes(key)||profile.locked.includes(key)))continue
  if(JSON.stringify(profile.fields[key])===JSON.stringify(value))continue
  if(key==='city'&&(!m.text.includes(value)||!/常|我住|记住|以后都|平时/.test(m.text)))continue
  if(key==='company'&&!/家人|朋友|爸妈|带娃|亲子|独自|对象|独行|长辈|一个人|自己|同行/.test(m.text))continue
  if(key==='pace'&&!/慢|快|紧凑|特种兵|闲逛|节奏/.test(m.text))continue
  if(key==='tags'&&(!value?.length||!/(喜欢|偏爱|偏好|常|爱|记住)/.test(m.text)))continue
  if(explicit||(allowAuto&&profile.mode==='auto')){
   if(remember(profile,key,value,explicit))result.push(key)
  }else if(value&&JSON.stringify(profile.pending[key])!==JSON.stringify(value)){
   profile.pending[key]=structuredClone(value);result.push(key)
  }
 }
 return result
}
export function wipeProfile(profile){
 const clear=emptyProfile()
 clear.mode=profile.mode;clear.deniedAreas=profile.deniedAreas
 clear.blocked=Object.keys(rememberable)
 return clear
}
export function clearIdeas(s,profile){
 const fields=new Set([...Object.keys(factsTitle),...Object.keys(currentFacts(s,profile)),'exclude'])
 editFields(s,Object.fromEntries([...fields].map(k=>[k,null])))
 s.waiting='';s.asked=[];s.proposal=null
}
export function storeLive(s){
 const ids=new Set([...s.lastIds,s.focus,...s.turns.flatMap(m=>m.ids||[])])
 for(const p of [s.plan,s.proposal?.plan,...s.turns.map(m=>m.plan)].filter(Boolean)){
  for(const d of p.days)for(const a of d.stops)ids.add(a.id)
 }
 s.live=[...ids].map(here).filter(p=>p?.live)
}
export function publicLink(path){return location.origin+'/s/'+encodeURIComponent(path)}
