import {st,actions,dialogs,views,forms,activeChat,begin,close,clearLayers,top,navigate,esc,mobile,open,paint,toast,changeChat,save,library,api,showError,profile,packed,$,$$,dayTime,serial} from './runtime.js'
import {I,B,IB,link,logo,badge,modeButton,avatar,photograph,credit,heart,cityBadge,sheet,select,choiceDict,submit,empty,spin,confirmDialog,factsDisplay,chips} from './ui.js'
import {here,prompts,matchPlaces,labels,deep,cityNames} from './catalog.js'
import {composer,people} from './home.js'
import {locationCard,sources,placeTools} from './places.js'
import {mapPanel} from './map.js'
import {answer} from './conversation.js'
import {newChat,uid,currentFacts,editFields,addTurn,factsTitle,memories} from './dialog.js'
import {clearIdeas,offerMemory,toggleReaction,accept,manual} from './state.js'
import {dateAdd,span,fmt,transportNames,diffPlans,schedule} from './planner.js'
import {summaryCard,workspace,previewCard} from './routes.js'
const inlinePrompts=['想找个安静的水边','从北邮出发，安排轻松的半天','我只想聊聊天']
export function historyEntry(s,full=false){
 return `<div class="history-entry ${s.id===st.chatId?'now':''}">${B('go',I(s.plan?'Route':'MessageCircle',17)+'<span>'+esc(s.title)+(full?'<small>'+dayTime(s.time)+' · '+s.turns.length+' 轮</small>':'')+'</span>','switch-chat',{page:'chat',id:s.id})}${IB('chatoptions','Ellipsis','管理'+s.title,{id:s.id},'',18)}</div>`
}
function side(){
 return `<aside class="history ${st.sideMobile?'drawer':''}">
 <div class="row between logo-line">${logo()}${IB('togglehistory','PanelLeftClose','收起对话列表',{},'quiet',19)}</div>
 ${B('newchat',I('SquarePen',17)+'新对话','btn primary new-talk')}
 <nav>${B('go',I('Compass',18)+'探索去处','',{page:'explore'})}${B('go',I('Luggage',18)+'我的旅行','',{page:'mine'})}</nav>
 <h4>最近对话</h4>
 <div class="recents" data-scroll="history">${st.chats.map(s=>historyEntry(s)).join('')}</div>
 <div class="sidebar-footer"><div class="row between">${B('account',I('CircleUserRound',22)+esc(st.user?.name||'临时访客'),'person')}${modeButton()}</div>
 ${st.user?'':'<small>刷新页面会清空临时内容</small>'}</div></aside>`
}
const choiceRow=items=>items?.length?`<div class="suggestions">${items.map(text=>B('say',esc(text),'chip',{text})).join('')}</div>`:''
function authorLine(m){
 let detail=m.origin||''
 if(m.env==='demo')detail=(detail?detail+' · ':'')+'固定演示'
 else if(!detail&&m.engine)detail=m.engine.fallback?'智谱备用 · 联网理解':'联网理解'
 else if(!detail&&m.env==='local')detail='本地'
 else if(!detail&&m.env==='online')detail='本地资料'
 return `<div class="author">${badge()}<b>小遇</b>${detail?'<small>'+esc(detail)+'</small>':''}</div>`
}
function photoAnswer(m){
 const k=m.index||0,p=here(m.ids[k])
 if(!p)return ''
 return `<figure class="photo-answer"><div class="cover">${B('photo',photograph(p.photo,p.name,'',true),'photo-action',{name:p.photo,title:p.name},'查看大图')}
 ${m.ids.length>1?`<div class="photo-arrows">${IB('cycle','ChevronLeft','上一张',{id:m.id,step:-1},'bright')+IB('cycle','ChevronRight','下一张',{id:m.id,step:1},'bright')}</div>`:''}${heart(p)}</div>
 <figcaption>${B('place',esc(p.name)+I('ChevronRight',15),'title-button',{id:p.id})}${credit(p.photo)}<small>${k+1} / ${m.ids.length}</small></figcaption></figure>`
}
function replyContent(m,s,last){
 const p=here(m.ids?.[0])
 if(m.kind==='plan'&&m.plan)return summaryCard(m.plan,m.id,m.plan.version===s.plan?.version)
 if(m.kind==='proposal')return m.proposalId===s.proposal?.id?previewCard(s):'<p class="fine">这份预览已结束，以当前行程为准。</p>'
 if(m.kind==='photo')return photoAnswer(m)
 if(m.kind==='weather')return '<div class="row wrap-row">'+B('weather',I('CloudSun',16)+'查看近期天气','btn small',{city:m.city})+(s.plan?B('alt','看看雨天备选','btn small soft',{action:'rain'}):'')+'</div>'
 if(m.kind==='lookup')return `<div class="row">${B('mode',I('Globe2',16)+'运行模式','btn small')+B('findcity',I('Compass',15)+'探索'+esc(m.city),'btn small soft',{city:m.city})}</div>`
 if(!p)return ''
 if(m.kind==='agency')return `<div class="row wrap-row">${B('consult',I('Building2',16)+'查看代问内容','btn soft small',{id:p.id,q:m.request})}${B('nothanks','先不用','btn small',{id:p.id})}</div>`
 if(m.kind==='agencyanswer'){
  const suggestions=(m.orgPicks||[]).map(here).filter(Boolean)
  return (m.sourceLink?link(m.sourceLink,'查看机构提供的原始资料'):'')+
   (suggestions.length?'<div class="chipbox"><span class="fine">机构推荐</span>'+suggestions.map(x=>B('place',esc(x.name),'chip',{id:x.id})).join('')+'</div>':'')+
   '<p class="fine">机构答复不会替你修改行程。开放、预约信息请以最新公告为准。</p>'
 }
 if(m.kind==='evidence')return sources(p,true)
 const detail=['details','travel'].includes(m.kind)
 const mute=st.lib.profile.deniedAreas.includes(p.city+' · '+p.district)
 return `<div class="reply-places">${m.ids.map(id=>locationCard(here(id),{compact:true,mini:!detail,facts:m.preferences||{}})).join('')}</div>
 ${detail?placeTools(p,!mute):''}${m.kind==='details'?sources(p):''}`
}
function reply(m,s,last){
 return `<div class="turn" data-turn="${m.id}">
 ${m.text?'<div class="user-line"><div>'+esc(m.text)+'</div></div>':''}
 <div class="assistant">${authorLine(m)}
 <div class="reply-body">
 <p class="reply-text">${esc(m.reply)}</p>${replyContent(m,s,last)}
 ${m.issue?'<p class="fine alert-note">'+esc(m.issue)+'</p>':''}
 ${m.memory?B('memoryview',I('BookmarkCheck',15)+esc(m.memory),'inline'):''}
 ${last?choiceRow(m.choices):''}
 <div class="vote-row">${IB('vote','ThumbsUp',m.vote===1?'撤销点赞':'有帮助',{id:m.id,vote:1},m.vote===1?'on':'',15)}
 ${IB('vote','ThumbsDown',m.vote===-1?'撤销点踩':'不合适',{id:m.id,vote:-1},m.vote===-1?'on':'',15)}
 ${IB('copyreply','Copy','复制答复',{id:m.id},'',15)}</div></div></div></div>`
}
function discoverPanel(s,ids){
 const chosen=ids.find(id=>id===st.active)||ids[0],p=here(chosen)
 if(!p)return ''
 return `<div class="discover-pane" data-scroll="discover">
 ${mapPanel(ids,{selected:chosen,target:'chat'})}
 <div class="row between"><h3>${ids.length>1?'这几个去处':'地点详情'}</h3>${B('findcity','探索'+esc(p.city)+I('ArrowRight',15),'inline',{city:p.city})}</div>
 ${locationCard(p,{facts:currentFacts(s,profile()),force:true})}
 ${ids.filter(i=>i!==chosen).map(i=>locationCard(here(i),{mini:true,pin:true})).join('')}</div>`
}
function workspaceRight(s,ids){
 const canShow=s.plan||ids.length
 if(!canShow)return ''
 const hasBoth=s.plan&&ids.length
 const planned=s.plan&&!(hasBoth&&st.tab==='places')
 return `<aside class="workspace ${st.workspace?'shown':''}">
 <div class="row between workspace-title">
 <div class="row">${s.plan?B('righttab','当前行程',planned?'chosen':'',{tab:'plan'}):''}
 ${ids.length?B('righttab','推荐地点',!planned?'chosen':'',{tab:'places'}):''}</div>
 ${IB('togglework','X','关闭侧栏')}</div>
 ${planned?workspace(s):discoverPanel(s,ids)}
 </aside>`
}
views.chat=()=>{
 const s=activeChat()
 if(!s)return ''
 const last=s.turns.at(-1)
 const ids=last?.mode!=='non_task'&&last?.kind!=='photo'?[...(last?.ids||[])].filter(here):[]
 const show=s.plan||ids.length
 const pending=st.requests[s.id]
 const historyPanel=st.side||st.sideMobile
 const showRight=show&&(!st.rightHidden||st.workspace)
 return `<main class="chat-app ${historyPanel?'with-history':''} ${showRight?'with-work':''}">
 ${st.sideMobile||st.workspace?B('hidepanels','','scrim'):''}
 ${historyPanel?side():''}
 <section class="conversation">
 <header class="chatbar"><div class="row">
 ${IB('togglehistory','PanelLeft','显示对话列表',{},'open-history',20)}
 ${B('chatoptions',esc(s.title)+I('ChevronDown',16),'conversation-name',{id:s.id})}</div>
 <div class="row chatbar-actions">${IB('go','Home','返回首页',{page:'home'},'quiet home-out')}
 ${IB('go','Compass','探索',{page:'explore'},'quiet')}
 ${IB('newchat','SquarePen','新建对话',{},'quiet')}
 ${show?B('togglework',I(s.plan?'Route':'Map',17)+'<span>'+(s.plan?'行程':'地图')+'</span>','btn soft small reveal-work'):''}</div>
 </header>
 <div class="messages" data-scroll="messages" role="log" aria-label="对话消息">
 <div class="chat-content">${s.turns.length||pending?'':`<div class="welcome">${badge()}<h2>今天，想怎么过？</h2><p>可以说说想去的地方，也可以先聊聊天。</p>${choiceRow(inlinePrompts)}</div>`}
 ${s.turns.map((m,i)=>reply(m,s,i===s.turns.length-1&&!pending)).join('')}
 ${pending?`<div class="turn pending"><div class="user-line"><div>${esc(pending.text)}</div></div>${authorLine({})}${spin('正在想…')}</div>`:''}
 </div></div>
 <div class="conversation-foot">${composer(s.id)}<div class="chat-note">${modeButton('tiny')}<span>建议供参考，开放与交通以现场为准</span></div></div>
 </section>${showRight?workspaceRight(s,ids):''}</main>`
}

export async function talk(text,{newThread=false,picks=null}={}){
 text=String(text||'').trim().slice(0,1300)
 if(!text)return toast('先写一句想说的话吧。')
 let s=activeChat()
 if(newThread||!s||st.page!=='chat'){
  s=begin()
  if(picks)editFields(s,Object.fromEntries(Object.entries(picks).filter(([,v])=>v)))
  navigate('chat',{id:s.id,bottom:true})
 }
 const id=s.id,epoch=st.epoch
 if(st.requests[id])return toast('上一句还在回复，可以先按停止。')
 const control=new AbortController()
 control.text=text
 st.requests[id]=control
 st.drafts[id]=''
 const day=st.day
 paint({bottom:true})
 try{
  await serial(id,async()=>{
   const before=st.chats.find(x=>x.id===id)
   if(!before||control.signal.aborted)return
   const {s:next,m}=await answer(before,text,{profile:profile(),day,signal:control.signal})
   if(control.signal.aborted||epoch!==st.epoch)return
   m.preferences={tags:next.facts.tags||[]}
   let candidate=null
   if(st.user&&st.mode!=='demo'&&!m.engine?.unsafe){
    const data=structuredClone(st.lib.profile)
    const keys=offerMemory(data,next,m,st.autoMemory)
    if(keys.length){
     candidate={rev:st.lib.rev,data}
     m.memory=keys.some(k=>data.pending[k])?'有待确认的偏好':'已更新旅行偏好'
    }
   }
   await save(next,'turn',{signal:control.signal})
   if(control.signal.aborted||epoch!==st.epoch)return
   if(candidate&&candidate.rev===st.lib.rev){
    try{await library(lib=>{if(lib.rev===candidate.rev)lib.profile=candidate.data})}
    catch(e){m.memory='偏好暂未同步，打开个人页核对';showError(e)}
   }
   if(st.chatId===id&&st.page==='chat'){
    st.active=m.ids?.[0]||''
    st.tab=m.ids?.length&&m.kind!=='photo'?'places':'plan'
    st.rightHidden=false
    if(m.kind==='plan')st.day=0
   }
  })
 }catch(e){
  if(!control.signal.aborted&&epoch===st.epoch){
   st.drafts[id] ||= text
   showError(e)
  }
 }finally{
  if(epoch===st.epoch&&st.requests[id]===control){
   delete st.requests[id]
   if(st.chatId===id&&st.page==='chat')paint({bottom:true})
  }
 }
}
forms.composer=({text},form)=>{
 const home=form.dataset.key==='home'
 if(!text?.trim()){
  if(home&&st.picks.city)text='想去'+st.picks.city+'，给我推荐几个地方'
  else{return toast('今天想聊点什么？')}
 }
 const picks=home?{...st.picks}:null
 if(home){st.drafts.home='';st.picks={}}
 return talk(text,{newThread:home,picks})
}
Object.assign(actions,{
 prompt:({text})=>{
  const home=st.page==='home',picks=home?{...st.picks}:null
  if(home)st.picks={}
  return talk(text,{newThread:home,picks})
 },
 say:({text})=>talk(text),
 stop:({id})=>{
  const control=st.requests[id];if(!control)return
  control.abort();delete st.requests[id]
  st.drafts[id] ||= control.text
  paint({bottom:true})
  toast('已停止，草稿已保留。')
 },
 findcity:({city})=>{
  Object.assign(st.filter,{city,tag:'',theme:null,q:'',map:false,limit:12,liveOnly:null,issue:'',time:'',radius:'',origin:''})
  st.active='';st.devicePos=null
  navigate('explore',{reset:true})
 },
 around:({id})=>{
  const p=here(id)
  return talk('围绕'+p.name+'安排半天',{newThread:true,picks:{city:p.city}})
 },
 togglehistory:()=>{
  if(mobile())st.sideMobile=!st.sideMobile
  else st.side=!st.side
  paint()
 },
 togglework:()=>{
  if(mobile()||matchMedia('(max-width:1080px)').matches)st.workspace=st.workspace?null:true
  else st.rightHidden=!st.rightHidden
  paint()
 },
 hidepanels:()=>{st.workspace=null;st.sideMobile=false;paint()},
 righttab:({tab})=>{st.tab=tab;paint()},
 vote:async({id,vote})=>{
  await changeChat(st.chatId,'feedback',s=>{const m=s.turns.find(r=>r.id===id);if(!m)return false;toggleReaction(m,Number(vote))})
  paint()
 },
 copyreply:async({id})=>{
  const text=activeChat().turns.find(m=>m.id===id)?.reply
  if(text)await copyValue(text)
 },
 cycle:async({id,step})=>{
  await changeChat(st.chatId,'pref',s=>{
   const m=s.turns.find(x=>x.id===id)
   m.index=(Number(m.index)+Number(step)+m.ids.length)%m.ids.length
   if(m===s.turns.at(-1)){s.photoIndex=m.index;s.focus=m.ids[m.index]}
  })
  paint()
 },
 chatoptions:({id})=>open('chatoptions',{id}),
 memoryview:()=>{st.mine='profile';navigate('mine')},
 nothanks:({id})=>talk('介绍一下'+here(id).name)
})
export async function copyValue(value){
 try{await navigator.clipboard.writeText(value);toast('已复制')}
 catch{open('copy',{value})}
}
dialogs.copy=d=>sheet('复制内容','<textarea autofocus readonly rows="4">'+esc(d.value)+'</textarea><p class="fine">选中文字即可复制。</p>')
dialogs.chatoptions=d=>{
 const s=st.chats.find(x=>x.id===d.id)
 if(!s)return sheet('此会话已关闭')
 return sheet('管理对话',`<form class="stack" data-form="rename">
 <label>对话名称<input name="title" aria-label="对话名称" maxlength="60" required value="${esc(s.title)}"></label>
 <div class="row between">${B('deletechat',I('Trash2',16)+'删除对话','btn danger',{id:d.id})}${submit('保存名称')}</div></form>`)
}
forms.rename=async({title})=>{
 if(!title.trim())return toast('请填写一个名称。')
 await changeChat(top().id,'rename',s=>{s.title=title.trim()})
 close(1,true)
}
actions.deletechat=({id})=>{
 confirmDialog('删除这段对话？','对话和其中的当前行程会一起删除。收藏的路线副本仍会保留。','删除',async()=>{
  st.requests[id]?.abort()
  await serial(id,async()=>{
   const s=st.chats.find(x=>x.id===id)
   if(st.user&&s?.rev)await api('/chats/'+id+'?rev='+s.rev,'DELETE')
   st.chats=st.chats.filter(x=>x.id!==id)
   delete st.drafts[id];delete st.requests[id]
   if(st.chatId===id){
    st.chatId=''
    if(st.page==='chat')navigate(st.chats.length?'chat':'home',{id:st.chats[0]?.id,replace:true})
    else close(2,true)
   }else close(2,true)
  })
 },{danger:true})
}

export function tagChoices(tags=[],input='tags'){
 return `<div class="chipbox">${Object.keys(labels).map(k=>`<label class="check-tag"><input type="checkbox" name="${input}" value="${k}" ${tags.includes(k)?'checked':''}><span>${labels[k]}</span></label>`).join('')}</div>`
}
export const cityInput=(v='',allowAll=true)=>`<input name="city" aria-label="目的地" placeholder="输入城市名" list="cities" maxlength="25" value="${esc(v)}"><datalist id="cities">${cityNames.map(c=>'<option value="'+esc(c)+'"></option>').join('')}</datalist>`
actions.ideas=()=>open('ideas',{size:'wide',id:st.chatId})
dialogs.ideas=d=>{
 const s=st.chats.find(c=>c.id===d.id)
 if(!s)return sheet('这段对话已关闭')
 const f=currentFacts(s,profile())
 return sheet('我的想法',`<form data-form="ideas" id="ideasform" class="stack">
 <p class="fine">只用于本次对话。可以留空、改口或删除，清除后不会从历史里自动填回。已有路线单独保留。</p>
 <div class="form-grid">
 <label>目的地${cityInput(f.city)}</label><label>出发地<input name="origin" value="${esc(f.origin)}" maxlength="42" placeholder="公开地标或车站"></label>
 <label>同行人${select('company',{'':'暂时不选',...choiceDict(people)},f.company)}</label>
 <label>每人预算（元）<input name="budget" type="number" min="0" max="99999" step="1" value="${esc(f.budget)}" placeholder="暂不设置"></label>
 <label>出行日期<input type="date" name="date" value="${esc(f.date)}"></label>
 <label>天数<input type="number" min="1" max="14" step="1" name="days" placeholder="1–14 天" value="${esc(f.days)}"></label>
 <label>时段${select('half',{'':'不限',...choiceDict(['半天','上午','下午','晚上'])},f.half)}</label>
 <label>首站时间<input name="start" type="time" value="${f.start!=null?fmt(f.start):''}"></label>
 <label>最晚结束<input name="finishBy" type="time" value="${f.finishBy!=null?fmt(f.finishBy):''}"></label>
 <label>直线距离上限（公里）<input name="radius" type="number" value="${esc(f.radius)}" min="0.1" max="200" step="0.1" placeholder="需可识别的起点"></label>
 <label>单程步行上限（分钟）<input name="walkLimit" type="number" value="${esc(f.walkLimit)}" min="1" max="180" step="1" placeholder="按路程估算"></label>
 <label>每天可用分钟<input name="limitMinutes" type="number" value="${esc(f.limitMinutes)}" min="10" max="1440" step="1" placeholder="例如 120"></label>
 <label>节奏${select('pace',{'':'随意',...choiceDict(['慢慢来','自在','多逛逛'])},f.pace)}</label>
 <label>交通${select('move',{'':'暂不指定',...transportNames},f.move)}</label></div>
 <label>想要的体验</label>${tagChoices(f.tags)}
 <details class="sources"><summary>不想要的体验<span>${esc(factsDisplay('blockTags',f.blockTags))} ${I('ChevronDown',16)}</span></summary><div class="source-list">${tagChoices(f.blockTags,'blockTags')}</div></details>
 <label>其他想法<textarea name="extra" rows="2" maxlength="150" placeholder="比如想带一本书去河边读">${esc(f.extra)}</textarea></label>
 ${f.exclude?.length?'<p class="fine">已排除 '+f.exclude.map(i=>esc(here(i)?.name)).join('、')+' '+B('unblock','取消排除','inline')+'</p>':''}
 </form>`,B('clearideas','清空本次想法','btn')+'<button type="submit" class="btn primary" form="ideasform">保存想法</button>','SlidersHorizontal')
}
forms.ideas=async(data,form)=>{
 const id=top().id
 if(data.city&&!cityNames.includes(data.city.trim().replace(/市$/,'')))return toast('请选择列表中的城市名称。')
 const raw=new FormData(form)
 const changes={...data,city:data.city.trim().replace(/市$/,''),origin:data.origin.trim(),
  budget:data.budget!==''?Number(data.budget):'',tags:raw.getAll('tags'),blockTags:raw.getAll('blockTags'),
  walkLimit:data.walkLimit?Number(data.walkLimit):'',radius:data.radius?Number(data.radius):'',limitMinutes:data.limitMinutes?Number(data.limitMinutes):'',finishBy:data.finishBy?Number(data.finishBy.slice(0,2))*60+Number(data.finishBy.slice(3)):'',
  days:data.days?Number(data.days):'',start:data.start?Number(data.start.slice(0,2))*60+Number(data.start.slice(3)):''
 }
 if(changes.tags.length>20||changes.blockTags.length>20)return toast('想要和避开的体验各可选择 20 项。')
 if(changes.half&&changes.days>1)return toast('半日或单个时段请配合一天使用。')
 if(changes.start!==''&&changes.finishBy!==''&&changes.start>=changes.finishBy)return toast('最晚结束时间需要晚于首站时间。')
 if(changes.tags.includes('quiet')&&changes.tags.includes('busy'))return toast('清静和热闹可以分两次尝试，先选一个吧。')
 if(changes.tags.some(k=>changes.blockTags.includes(k)))return toast('有一项同时选了喜欢和避开，请确认一下。')
 await changeChat(id,'pref',s=>{
  const before=currentFacts(s,profile())
  const diff=Object.fromEntries(Object.entries(changes).filter(([k,v])=>JSON.stringify(before[k]??(Array.isArray(v)?[]:''))!==JSON.stringify(v)))
  editFields(s,diff)
  s.waiting='';s.proposal=null
 })
 close(1,true);toast('已更新本次想法。')
}
actions.clearideas=async()=>{
 await changeChat(top().id,'pref',s=>clearIdeas(s,profile()))
 st.devicePos=null;st.active='';close(1,true);toast('本次想法已清空。')
}
actions.unblock=async()=>{
 await changeChat(top().id,'pref',s=>editFields(s,{exclude:[]}))
 paint()
}
