import {st,api,isOnline} from './runtime.js'
import {localTurn,newChat,addTurn,explicitListen,planWanted} from './dialog.js'
import {addLive,matchPlaces,here} from './catalog.js'
const fixedDate='2027-04-17'
import {discreet,modelKinds,requestFor,wording} from './semantic.js'
export function localAnswer(before,text,opts={}){
 const s=structuredClone(before)
 const m=localTurn(s,text,{profile:st.mode==='demo'?null:opts.profile,day:opts.day,strategy:st.mode==='demo'?'gentle':st.strategy,today:st.mode==='demo'?fixedDate:undefined,signal:opts.hint})
 m.env=st.mode
 return {s,m}
}
export async function answer(before,text,opts={}){
 let {s,m}=localAnswer(before,text,opts)
 const signal=opts.signal
 if(!isOnline())return {s,m}
 if(m.kind==='weather'){
  if(st.caps.amap&&!discreet(text)){
   try{
    const result=await api('/tools/weather/'+encodeURIComponent(m.city),'GET',undefined,{signal})
    const d=result.days.find(d=>d.date===m.when)
    m.reply=d?m.city+' '+d.date+' 白天'+d.dayweather+'，夜间'+d.nightweather+'，约 '+d.nighttemp+' – '+d.daytemp+'℃。预报更新于 '+result.reported+'，临出门再确认一次。':'高德近期预报暂时不含 '+m.when+'，无法判断当天的天气。'
    m.origin='高德天气'
   }catch(e){if(signal?.aborted||e.ignored)throw e;m.issue=e.message}
  }
  return {s,m}
 }
 if((m.kind==='lookup'||m.kind==='compare'&&m.missing?.length)&&st.caps.amap&&!discreet(text)){
  // 每个陌生城市至多请求一次，单次发言最多三座。拒绝联网或中止后不补发。
  const visited=new Set(),problems=[]
  let success=0
  while(isOnline()&&visited.size<3){
   const city=m.kind==='lookup'?m.city:m.kind==='compare'?m.missing?.find(c=>!visited.has(c)):null
   if(!city||visited.has(city))break
   visited.add(city)
   try{
    const result=await api('/tools/places','POST',{city,q:m.seek||'公园'},{signal})
    if(!isOnline()||signal?.aborted)throw Object.assign(Error('已停止查找。'),{ignored:true})
    const places=result.places?.filter(p=>p.city===city&&p.live)
    if(!places?.length){problems.push(city+'未查到可用地点。');continue}
    addLive(places)
    success++
    ;({s,m}=localAnswer(before,text,opts))
   }catch(e){
    if(signal?.aborted||e.ignored)throw e
    problems.push(city+'的地点未补齐。'+e.message)
    break
   }
  }
  if(success)m.origin='高德地点检索'
  if(visited.size===3&&(m.kind==='lookup'||m.missing?.length))problems.push('一次最多补充三座城市。可以分段安排。')
  if(problems.length)m.issue=problems.join(' ')
  return {s,m}
 }
 if(discreet(text)||!modelKinds.has(m.kind))return {s,m}
 if(!(st.caps.bupt||st.caps.glm)){
  m.issue='本次使用本地资料，当前没有已启用的联网模型。'
  return {s,m}
 }
 const data=requestFor(before,text,m,opts)
 try{
  const hint=await api('/tools/dialog','POST',data,{signal,timeout:30000})
  // 模型可补充语义或措辞，无权单独创建计划、提案、授权和记忆。
  const enrich=['ask','recommend','compare','plan'].includes(m.kind)||m.kind==='listen'&&!explicitListen(text)&&/出门|出去|度假|去哪|哪里|在附近|打算去/.test(text)
  if(enrich&&['recommend','explore','detail','plan','ask'].includes(hint.action)){
   const next=localAnswer(before,text,{...opts,hint})
   if(next.m.kind===m.kind||m.kind==='listen'&&['ask','recommend'].includes(next.m.kind)){
    s=next.s;m=next.m
   }
  }
  m.reply=wording(m,s,hint,text)||m.reply
  m.engine={provider:hint.provider,model:hint.model,action:hint.action,fallback:hint.fallback}
 }catch(e){
  if(signal?.aborted||e.ignored)throw e
  m.issue='本轮使用本地判断。'+e.message
 }
 return {s,m}
}
export async function shortAnswer(p,text,signal){
 const s=newChat(p.city)
 s.focus=p.id;s.lastIds=[p.id]
 let q=text
 if(!/这儿|这里|这个地方|它/.test(q)&&!matchPlaces(q).length&&!planWanted(q))q=p.name+'，'+q
 const result=await answer(s,q,{signal,short:true})
 const m=result.m
 const names=m.plan?m.plan.days.flatMap(d=>d.stops).map(s=>here(s.id)?.name):m.ids.map(id=>here(id)?.name)
 const add=names.length&&m.ids[0]!==p.id||m.plan?' '+names.join(' → '):''
 return {reply:m.reply+add,engine:m.engine,issue:m.issue,origin:m.origin}
}
export function resumeShort(snapshot,place){
 const s=newChat(place.city)
 s.title=place.name+' · '+snapshot.question.slice(0,17)
 s.focus=place.id;s.lastIds=[place.id]
 addTurn(s,snapshot.question,{kind:'details',reply:snapshot.reply,ids:[place.id],origin:'卡片短咨询摘要'})
 s.title=place.name+' · '+snapshot.question.slice(0,17)
 return s
}
