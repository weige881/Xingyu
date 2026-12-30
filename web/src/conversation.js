import {st,api,isOnline} from './runtime.js'
import {localTurn,newChat,addTurn,explicitListen,planWanted} from './dialog.js'
import {addLive,matchPlaces,here} from './catalog.js'
const fixedDate='2027-04-17'
const discreet=/身份证|家庭住址|手机号|我家在|住址|密码|密钥|宿舍楼|不联网|不[要许]外发|仅本地|不用[大模]|先别问|不要代问|不用转交|保留原|不改了|^\s*(停|算了|就这样|不看了|停止|谢谢|结束|不聊了|不用了|不去了|好了|不说)[了。！\s]*$/
const inspectOnly=new Set(['agency','photo','notice','proposal','evidence','clarify','travel','lookup','preference'])
const questions={origin:/附近|哪里|从哪|出发|地标|街道/,city:/城市|哪座城|哪儿|哪里/,group:/和谁|一起|自己|一个人|同行/,time:/多久|时间|半天|一天/,pace:/坐|走|慢|歇|散步/,mood:/画面|心情|想|希望|希望|愿意/,scene:/景色|喜欢|想|什么样/,radius:/近|远|坐几站|路程/}
function natural(m,s,hint,t){
 const r=hint.reply
 if(!r||r.length>132||/[<>*]|https?|[0-9]{2}[:点]|元[每。]|实时|当前客流|目前人|开放时间|建议你去|推荐你|线路|攻略|行程已|规划好/.test(r))return
 if(matchPlaces(r).some(g=>g.places.some(p=>!t.includes(p.name))))return
 const n=(r.match(/[？?]/g)||[]).length
 if(n>1||/您需要|有什么可以帮|作为.*AI/.test(r))return
 if(m.kind==='listen'&&hint.action==='listen'&&!/预算|日期|出行|旅[行游]|目的地|地理位置|去哪儿|出发|城市|地点|景点|位置|同行人|有几个人|要不要去/.test(r)&&(!explicitListen(t)||!n))m.reply=r
 else if(m.kind==='ask'&&n===1&&questions[s.waiting]?.test(r)&&!/(预算|住址|[几多]人|详细地址)/.test(r)&&!(s.declined.includes('origin')&&/附近|地铁|出发|位置|地标/.test(r)))m.reply=r
}
export function localAnswer(before,text,opts={}){
 const s=structuredClone(before)
 const m=localTurn(s,text,{profile:opts.profile,day:opts.day,strategy:st.mode==='demo'?'gentle':st.strategy,today:st.mode==='demo'?fixedDate:undefined,signal:opts.hint})
 m.env=st.mode
 return {s,m}
}
export async function answer(before,text,opts={}){
 let {s,m}=localAnswer(before,text,opts)
 const signal=opts.signal
 if(!isOnline())return {s,m}
 if(m.kind==='weather'){
  if(st.caps.amap&&!discreet.test(text)){
   try{
    const result=await api('/tools/weather/'+encodeURIComponent(m.city),'GET',undefined,{signal})
    const d=result.days.find(d=>d.date===m.when)
    m.reply=d?m.city+' '+d.date+' 白天'+d.dayweather+'，夜间'+d.nightweather+'，约 '+d.nighttemp+' – '+d.daytemp+'℃。预报更新于 '+result.reported+'，临出门再确认一次。':'高德近期预报暂时不含 '+m.when+'，无法判断当天的天气。'
    m.origin='高德天气'
   }catch(e){if(signal?.aborted||e.ignored)throw e;m.issue=e.message}
  }
  return {s,m}
 }
 if(m.kind==='lookup'&&st.caps.amap&&!discreet.test(text)){
  try{
   const result=await api('/tools/places','POST',{city:m.city,q:m.seek||'公园'},{signal})
   if(!result.places?.length){m.issue='本次检索暂无可用地点。';return {s,m}}
   addLive(result.places)
   ;({s,m}=localAnswer(before,text,opts))
   m.origin='高德地点检索'
  }catch(e){if(signal?.aborted)throw e;m.issue=e.message}
  return {s,m}
 }
 if(discreet.test(text)||inspectOnly.has(m.kind)||!(st.caps.bupt||st.caps.glm))return {s,m}
 const previous=before.waiting&&!opts.short?before.turns.at(-1)?.reply?.slice(-150):''
 const data={text,kind:m.kind,city:before.facts.city||'',question:m.kind==='ask'?m.reply:'',previous:previous||'',hasPlan:!!before.plan,asked:before.asked.length,declines:before.declined.slice(0,18)}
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
  natural(m,s,hint,text)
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
