import {st,esc,$,open,close,navigate,paint,actions,dialogs,forms,top,drawer,activeChat,changeChat,library,api,toast,isOnline,packed,dayTime} from './runtime.js'
import {I,B,IB,sheet,link,submit,select,choiceDict,spin,empty,cityBadge} from './ui.js'
import {here} from './catalog.js'
import {uid,addTurn} from './dialog.js'

export const topics=['游览建议','开放预约','历史文化','交通接驳','设施服务','近期活动']
const defaultTopic=q=>/近期|活动|管控/.test(q)?'近期活动':/预约|几点|开放|门票|收费|票价|闭馆/.test(q)?'开放预约':/历史|文化|由来|故事/.test(q)?'历史文化':/交通|公交|地铁|开车|停车|落客/.test(q)?'交通接驳':/卫生间|设施|无障碍|寄存|充电|台阶|歇脚|宠物|座位/.test(q)?'设施服务':'游览建议'
const area=p=>p.city+' · '+p.district
function sample(p){
 return {id:'local_demo',name:area(p)+'文旅助手',operator:'行遇课程项目',sample:true,version:1,domain:'本机模拟',intro:'按本地资料演示咨询流程。',picks:[]}
}
function cancelTicket(d){
 if(d.review&&st.server&&!d.local&&!d.sent){
  const ticket=d.review.ticket
  api('/consult/cancel','POST',{ticket}).catch(()=>{})
 }
 d.review=null
}
async function updateChoices(d){
 const p=here(d.id)
 const key=d.queryID=uid()
 d.loading=true;d.error=''
 if(d===top())paint({onlyLayer:true})
 try{
  const choices=d.local?[sample(p)]:(await api('/consult/options','POST',{place:p.id,topic:d.topic})).choices
  if(d.queryID!==key||!drawer(d))return
  d.choices=choices
  if(!choices.some(x=>x.id===d.org))d.org=choices[0].id
 }catch(e){d.error=e.message}
 finally{if(d.queryID===key){d.loading=false;if(top()===d)paint({onlyLayer:true})}}
}
actions.consult=async({id,q})=>{
 const p=here(id)
 if(!p)return
 const parent=top()
 const short=parent?.type==='short'?parent:null
 const main=st.page==='chat'&&!parent?activeChat():null
 const ask=String(short?.q?.trim()||q||'').slice(0,360)
 const d=open('consult',{id,context:uid(),main:main?.id,mainRev:main?.rev,short,question:ask,choices:[],
  topic:defaultTopic(ask),stage:'edit',loading:true,local:!st.server||p.live||st.mode==='demo',label:'文旅代问'})
 d.onClose=()=>{cancelTicket(d);d.control?.abort()}
 await updateChoices(d)
}
const titleFor=o=>o?(o.sample?'模拟 · ':'')+o.name:''
const receiver=o=>o?`<div class="receiver"><span>${I('Building2',22)}</span><div>
 <b>${esc(titleFor(o))}</b>
 <p class="fine">部署方 · ${esc(o.operator)} · 第 ${o.version} 版</p>
 <p class="fine">${o.sample?'本机模拟，不会发送给真实机构。':'服务地址 · '+esc(o.domain)}</p>
 </div></div>`:''
function recommendations(o){
 const picks=o.picks.filter(id=>here(id))
 return picks.length?`<div class="stack tight"><b>该机构推荐的去处</b><div class="chipbox">${picks.map(id=>B('place',esc(here(id).name),'chip',{id})).join('')}</div></div>`:''
}
function draft(d,p){
 const o=d.choices.find(x=>x.id===d.org)
 const choose=d.choices.length>1?`<label>接收机构${select('org',Object.fromEntries(d.choices.map(v=>[v.id,titleFor(v)])),d.org)}</label>`:''
 return `<form data-form="consult" class="stack">
 <div><h3>${esc(p.name)}</h3>${cityBadge(p)}</div>
 <label>咨询主题${select('topic',choiceDict(topics),d.topic)}</label>
 ${d.loading?spin('按地区和主题匹配机构'):choose+receiver(o)}
 ${o?'<p class="fine">'+esc(o.intro)+'</p>':''}
 <label>想问什么<textarea name="question" rows="3" maxlength="360" required placeholder="比如，沿河散步从哪里开始比较方便？">${esc(d.question)}</textarea></label>
 <p class="fine">仅用地点、主题和这一问生成预览。请去掉私人住址、电话和精确坐标。聊天历史、画像和路线不会发送给机构。</p>
 ${d.error?'<p class="callout warn">'+esc(d.error)+'</p>':''}
 ${o&&!d.loading?submit('预览发送内容'):''}
 ${!st.lib.profile.deniedAreas.includes(area(p))?B('mutearea','不再主动提示这个地区','inline'):'<p class="fine">这个地区已关闭主动提示，你仍然可以主动咨询。</p>'}
 </form>`
}
dialogs.consult=d=>{
 const p=here(d.id)
 if(d.expired)return sheet('这次确认已失效','<p>模式或接收机构已变化，请关闭后重新选择。</p>',B('close','关闭','btn primary'))
 if(d.stage==='edit')return sheet('请文旅助手回答',draft(d,p),'','Building2')
 if(d.stage==='work')return sheet('等待机构回执',spin('正在处理这一问…')+'<p class="fine">关闭后迟到的答复不会写入对话。已经送出的请求无法收回。</p>','','Building2')
 if(d.stage==='result'){
  const {recipient:o,result:r}=d.result
  return sheet('文旅助手的答复',`<div class="stack">${receiver(o)}
  <div class="callout"><p>${esc(r.answer)}</p></div>
  <div><p class="fine">来源 · ${r.url?link(r.url,r.source):esc(r.source)} ${esc(r.updated||'')}</p>
  <p class="fine">答复仅供参考。与场馆公告冲突时，请先核对当日公告。原行程未改动。</p></div>
  ${recommendations(o)}</div>`,B('close',d.short?'返回短咨询':'完成','btn primary'),'Building2')
 }
 if(d.stage==='error')return sheet('暂未拿到机构答复',`<div class="stack"><p>${esc(d.error)}</p>
 <div class="callout"><b>小遇的本地资料</b><p>${esc(p.detail)} ${esc(p.risk)}</p></div><small>如需再问，请重新确认。行程没有变化。</small></div>`,B('close','先回来','btn')+B('newconsult','重新准备','btn primary'))
 const {recipient:o,payload:v}=d.review
 return sheet('确认这一次咨询',`<div class="stack">${receiver(o)}
 <p class="fine">为取得这一个问题的地区答复，${o.sample?'将在本机模拟处理':'将向上方机构发送下列完整内容'}。本次确认有效期 3 分钟，仅限使用一次。</p>
 <div class="consent-body"><p>${esc(v.city)} · ${esc(v.district)} · ${esc(v.place)}</p>
 <span class="tag">${esc(v.topic)}</span><p>${esc(v.question)}</p></div>
 ${B('newconsult',I('PenLine',15)+'修改问题或机构','inline')}</div>`,
 B('refuse','不发送','btn')+B('permit',o.sample?'确认模拟一次':'确认发送一次','btn primary'),'ShieldCheck')
}
document.addEventListener('input',e=>{
 const d=top()
 if(d?.type==='consult'&&d.stage==='edit'&&e.target.name==='question')d.question=e.target.value
})
document.addEventListener('change',e=>{
 const d=top()
 if(d?.type!=='consult'||d.stage!=='edit')return
 if(e.target.name==='topic'){d.topic=e.target.value;updateChoices(d)}
 if(e.target.name==='org'){d.org=e.target.value;paint({onlyLayer:true})}
})

forms.consult=async({question},f)=>{
 const d=top(),p=here(d.id)
 if(d.loading||d.preparing)return
 d.preparing=true
 d.question=question.trim()
 if(!d.question){d.preparing=false;return toast('先写下要问的问题。')}
 d.query={question:d.question,place:d.id,org:d.org,topic:d.topic,context:d.context}
 d.error=''
 f.inert=true
 try{
  const review=d.local?{recipient:sample(p),expires:Math.floor(Date.now()/1000)+180,ticket:uid(),
   payload:{question:d.question,city:p.city,district:p.district,place:p.name,topic:d.topic}}:
   await api('/consult/prepare','POST',d.query)
  d.review=review
  if(!drawer(d)){cancelTicket(d);return}
  d.stage='review'
 }catch(e){d.error=e.message}
 finally{d.preparing=false;if(top()===d)paint({onlyLayer:true})}
}
actions.newconsult=()=>{
 const d=top()
 cancelTicket(d);d.stage='edit';d.sent=false;d.error='';updateChoices(d)
}
actions.refuse=()=>{close();toast('没有发送，你可以继续和小遇聊。')}
actions.mutearea=async()=>{
 const d=top(),v=area(here(d.id))
 await library(lib=>{lib.profile.deniedAreas=[...new Set([...lib.profile.deniedAreas,v])]})
 if(top()===d)close(1,true)
 toast('已关闭'+v+'的主动提示。')
}
function simulated(d,p){
 const note={
  '开放预约':'目前没有实时预约回执，出发前请先确认当日开放安排。'+p.risk,
  '交通接驳':p.tip||'可在详情的“怎么去”里选择起点。',
  '设施服务':'无障碍设施和休息区状态需要到场核对。'+p.risk,
  '近期活动':'这里没有实时活动日历。建议以场馆公告为准。',
  '历史文化':p.detail+' 历史细节请查看原始资料。'
 }[d.topic]||p.detail+' '+p.risk
 return {sent:false,recipient:sample(p),result:{answer:note,source:'行遇 · 模拟机构资料',updated:p.checked}}
}
actions.permit=async()=>{
 const d=top()
 if(d.stage!=='review'||d.sent||d.expired)return
 if(d.review.expires<=Date.now()/1000){d.expired=true;paint({onlyLayer:true});return}
 d.sent=true;d.stage='work';d.control=new AbortController()
 paint({onlyLayer:true})
 try{
  const result=d.local?simulated(d,here(d.id)):await api('/consult/finish','POST',
   {...d.query,ticket:d.review.ticket,allow:true,version:d.review.recipient.version},{signal:d.control.signal})
  if(!drawer(d))return
  d.result=result;d.stage='result'
  const origin=titleFor(result.recipient)
  const content=result.result.answer+'\n来源 · '+result.result.source+(result.result.updated?'（'+result.result.updated+'）':'')
  if(d.short&&drawer(d.short)){
   d.short.result={reply:content,origin};d.short.q=d.question;d.short.question=d.question
  }else if(d.main&&d.main===st.chatId&&activeChat()?.rev===d.mainRev&&st.page==='chat'){
   await changeChat(d.main,'turn',s=>{
    if(s.rev!==d.mainRev||!drawer(d))return false
    addTurn(s,d.question,{kind:'agencyanswer',reply:content,ids:[d.id],origin,env:st.mode,orgPicks:result.recipient.picks,sourceLink:result.result.url||''})
   })
   if(top()===d){close();paint({bottom:true});return}
  }
 }catch(e){if(!d.control.signal.aborted){d.stage='error';d.error=e.message}}
 finally{if(top()===d)paint({onlyLayer:true})}
}
