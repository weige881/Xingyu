import {st,top,open,close,replace,paint,navigate,actions,dialogs,forms,views,esc,toast,activeChat,changeChat,profile,begin,save,library,api,isOnline,packed,showError,drawer,dayTime,$,$$,mobile} from './runtime.js'
import {I,IB,B,logo,header,footer,photograph,heart,empty,sheet,select,choiceDict,submit,spin,link,confirmDialog} from './ui.js'
import {here,searchPlaces,citiesMeta,locate,km,destination,labels} from './catalog.js'
import {mapPanel,point} from './map.js'
import {makePlan,schedule,expense,timeBudget,compareBudgets,suggest,diffPlans,fmt,span,dateAdd,dayLabel,transportNames,legOptions,railRoute} from './planner.js'
import {newChat,addTurn,currentFacts,uid} from './dialog.js'
import {manual,accept,propose,saveCopy,shareContent,sharedPlan,publicLink,routeOrigin} from './state.js'
import {downloadImage,downloadICS} from './export.js'


const stops=p=>p.days.flatMap(x=>x.stops.map(s=>s.id))
const shortTitle=p=>p?.name?.split('·')[0]||''
const modes={transit:'TrainFront',driving:'Car',walking:'Footprints',mixed:'Route'}
const number=v=>Number(v)||0
export function summaryCard(plan,msg='',current=false,copy=''){
 const r=schedule(plan),ids=stops(plan)
 const sample=ids.map(here).find(p=>p?.photo)||here(ids[0])
 return `<article class="plan-summary">
 <div class="cover">${photograph(sample.photo,sample.name)}<div class="summary-head">
 <span>${I('Route',17)} ${r.days.length} 天 · ${r.count} 站 · ${esc(expense(r))}</span>
 <h3>${esc(plan.title)}</h3>
 </div></div>
 <div class="summary-copy">
 ${r.days.slice(0,3).map((d,i)=>`<div class="mini-route"><span>第 ${i+1} 天</span><p>${esc(d.rows.map(x=>shortTitle(x.p)).join(' → '))}</p></div>`).join('')}
 ${r.days.length>3?'<small>还有 '+(r.days.length-3)+' 天行程</small>':''}
 ${r.conflicts.length?'<small class="alert-note">'+I('Info',14)+' 有 '+r.conflicts.length+' 处安排需要核对</small>':''}
 <div class="row between">${copy?B('removecopy',I('BookmarkCheck',16)+'已收藏','inline',{id:copy}):current?'<span class="tag">已采用 · 第 '+plan.version+' 版</span>':'<span class="fine">第 '+plan.version+' 版快照</span>'}
 ${B(copy?'opencopy':current?'showplan':'snapshot','查看行程'+I('ArrowRight',16),'inline',{id:copy||msg})}</div></div></article>`
}
// 展开对比后尽量让“采用”和“保持原样”留在视口内，尤其是窄屏键盘上方。
document.addEventListener('toggle',e=>{
 const el=e.target
 if(!el.open||!el.matches?.('.time-changes'))return
 requestAnimationFrame(()=>{
  if(!el.isConnected||!el.open)return
  const block=el.closest('.proposal'),pane=el.closest('[data-scroll]')
  if(!pane||!block)return
  const extra=block.getBoundingClientRect().bottom-pane.getBoundingClientRect().bottom+14
  if(extra>0)pane.scrollTop+=Math.min(extra,Math.max(0,el.getBoundingClientRect().top-pane.getBoundingClientRect().top-8))
 })
},true)
const timeLabels={stay:'游览',travel:'站间交通',rest:'休息'}
const rhythmBar=b=>'<span class="time-band" aria-hidden="true">'+b.slices.map(x=>'<i class="time-'+x.part+'" style="flex-grow:'+Number(x.minutes)+'" title="'+esc(x.name+' · '+span(x.minutes))+'"></i>').join('')+'</span>'
function rhythm(day){
 const b=timeBudget([day])
 const warnings=day.rows.filter(x=>x.warn.length).length
 const end=day.end>=1440?'次日 '+fmt(day.end-1440):fmt(day.end)
 return `<details class="rhythm">
 <summary><span>${fmt(day.start)}</span>${rhythmBar(b)}<span>${end}</span><b class="${warnings?'check-time':''}">${warnings?'核对 '+warnings+' 站':'行程节奏'}${I('ChevronDown',14)}</b></summary>
 <div class="time-split">${Object.entries(timeLabels).map(([k,v])=>'<div><span><i class="time-'+k+'"></i>'+v+'</span><b>'+span(b[k])+'</b></div>').join('')}</div>
 ${warnings?'<div class="time-check">'+day.rows.map((r,i)=>r.warn.length?'第 '+(i+1)+' 站 '+esc(r.p.name)+' · '+esc(r.warn[0]):'').filter(Boolean).join('<br>')+'</div>':''}
 <small>从抵达首站算到离开末站。往返和跨城交通需要另留时间。</small>
 </details>`
}
function compareTime(old,fresh){
 const {a,b,scope}=compareBudgets(old,fresh)
 const entries=Object.entries({...timeLabels,inside:'室内停留'}).filter(([k])=>a[k]!==b[k])
 if(!entries.length)return ''
 return `<details class="time-changes"><summary>对比时间分配${scope?' · '+scope:''}${I('ChevronDown',14)}</summary>
 <div class="change-grid"><span></span><span>原行程</span><span>调整后</span>
 ${entries.map(([k,v])=>'<b>'+v+'</b><span>'+span(a[k])+'</span><b>'+span(b[k])+'</b>').join('')}</div>
 <small>${entries.some(([k])=>k==='inside')?'室内时间按标有「室内」的地点估算，已计入游览。':''}不含往返和跨城交通。</small>
 </details>`
}
export function previewCard(s){
 const b=s.proposal
 if(!b)return ''
 if(!b.expires||b.expires*1000<=Date.now())return `<section class="proposal"><p>这份预览已过期。原行程没有改动，想调整时可以再生成一次。</p>${B('dismiss','收起预览','inline',{id:b.id})}</section>`
 const old=schedule(s.plan),fresh=schedule(b.plan)
 const duration=r=>r.days.reduce((a,v)=>a+v.duration,0)
 const delta=duration(fresh)-duration(old)
 return `<section class="proposal">
 <div class="row between"><h4>调整预览</h4><span class="tag" title="调整预览在生成后 30 分钟内有效">原行程未改动</span></div>
 <p>${esc(diffPlans(s.plan,b.plan).join('\n'))}</p>
 <p class="fine">${delta?'预计总时长'+(delta>0?'增加 ':'减少 ')+span(Math.abs(delta)):'预计时长不变'} · ${esc(expense(fresh))}</p>
 ${compareTime(old,fresh)}
 ${fresh.conflicts.length?'<p class="callout warn">'+esc(fresh.conflicts[0])+'</p>':''}
 <div class="row wrap-row">${B('accept','采用调整','btn small primary',{id:b.id})}${B('dismiss','保持原样','btn small',{id:b.id})}${B('seeproposal','完整预览','inline',{id:b.id})}</div></section>`
}
const stopLine=(row,day,i,total,editable)=>{
 const {p,minutes,start,end,leg,rest,choices,warn}=row
 const key={day,index:i,id:p.id}
 const pos=(label,id,icon)=>IB(id,icon,label,key,'',16)
 return `<li class="stop-unit">
 ${i>0?`<div class="leg"><div class="leg-line"></div><div>${I(modes[leg?.mode]||'Route',14)}
 ${leg?esc(leg.label)+'约 '+leg.minutes+' 分钟':'接驳待核 · 预留 30 分钟'} ${leg?.dist?esc(leg.dist)+' km':''}
 ${editable?B('compareleg','比较方式','inline',{day,index:i}):''}</div></div>`:''}
 ${rest?`<div class="rest">${I(rest===60?'Utensils':'Coffee',15)}${rest===60?'午餐与休息':'歇一会儿'} · ${span(rest)}</div>`:''}
 <article data-pin="${p.id}" data-index="${i}" data-day="${day}" ${editable?'draggable="true"':''} class="stop ${st.active===p.id?'focused':''}">
 <div class="stop-head">${editable?B('routepin',String(i+1),'seq',{id:p.id},'在地图上查看'+p.name):'<span class="seq">'+(i+1)+'</span>'}
 <b>${fmt(start)} – ${fmt(end)}</b>${editable?B('duration',span(minutes)+I('PenLine',13),'time-edit',key):'<small>'+span(minutes)+'</small>'}
 ${editable?'<div class="stop-moves">'+(i>0?pos('向上调整','moveup','ChevronUp'):'')+(i<total-1?pos('向下调整','movedown','ChevronDown'):'')+(total>1?pos('移除该站','removestop','X'):'')+'</div>':''}
 </div>
 <div class="stop-body">${B('place',photograph(p.photo,p.name)+`<span><b>${esc(p.name)}</b><small>${esc(p.title)}</small></span>`,'stop-link',{id:p.id})}
 ${editable?I('GripVertical',17,'grip'):''}</div>
 ${warn.length?'<small class="alert-note">'+esc(warn.join(' · '))+'</small>':''}
 </article></li>`
}
function dayContents(plan,index,editable=false){
 const calc=schedule(plan),d=calc.days[index]||calc.days[0]
 const ids=d.rows.map(r=>r.id)
 return `<div class="day-view">
 <div class="row between day-head">
 <h3>${esc(d.city)} · ${esc(d.label)}</h3><small>约 ${span(d.duration)}</small></div>
 ${rhythm(d)}
 ${d.transfer?'<div class="callout warn">跨城接驳日。请另行核对班次、票价和到达时间。</div>':''}
 ${mapPanel(ids,{route:true,target:editable?'route':'place',selected:st.active})}
 ${editable?`<div class="route-opts">
 ${B('starttime',I('Clock',15)+fmt(d.start)+' 到首站','small btn',{day:index})}
 ${B('transport',I(modes[plan.move],15)+transportNames[plan.move],'small btn')}
 ${B('weather',I('CloudSun',15)+'天气','small btn',{city:d.city})}</div>
 ${index===0?`<div class="row between origin">
 ${B('origin',I('MapPin',15)+esc(routeOrigin(activeChat())||'设置出发地')+I('PenLine',14),'inline')}
 ${B('directions','前往首站'+I('ArrowRight',15),'inline',{id:ids[0],from:'route'})}</div>`:''}`:''}
 <ol class="stop-list">${d.rows.map((row,i)=>stopLine(row,index,i,d.rows.length,editable)).join('')}</ol>
 ${editable?B('chooseadd',I('Plus',16)+'再加一站','btn add-stop',{day:index}):''}
 </div>`
}
function notes(plan,r){
 const text=[...(plan.notes||[]),'费用为各站建议预留，不含餐饮、住宿、交通和返程。','没有查到实际路线时，按距离与站序估时。建议另留换乘时间。']
 return `<div class="plan-notes">
 <b>${esc(expense(r))} · ${r.count} 站</b>
 ${r.conflicts.length?'<p class="callout warn">'+esc(r.conflicts.join('\n'))+'</p>':''}
 <ul>${text.map(t=>'<li>'+esc(t)+'</li>').join('')}</ul></div>`
}
export function workspace(s){
 const p=s.plan,r=schedule(p)
 if(st.day>=p.days.length)st.day=0
 return `<div class="trip-scroll" data-scroll="trip-${st.day}">
 <div class="trip-title"><div class="row between"><h2>${esc(p.title)}</h2><span class="tag">第 ${p.version} 版</span></div>
 <div class="row wrap-row trip-commands">
 ${B('saveplan',I('Bookmark',16)+'收藏','inline')}
 ${B('exportplan',I('Download',16)+'导出','inline')}
 ${B('shareplan',I('Share2',16)+'分享','inline')}
 ${B('plandate',I('CalendarDays',16)+(p.date?esc(p.date):'设置日期'),'inline')}</div></div>
 ${p.days.length>1?`<div class="day-tabs" data-scroll="tabs">${p.days.map((d,i)=>B('day','第 '+(i+1)+' 天 · '+esc(d.city),'chip '+(st.day===i?'active':''),{day:i})).join('')}</div>`:''}
 ${dayContents(p,st.day,true)}
 <div class="row wrap-row alternatives">${B('alt',I('CloudRain',16)+'雨天备选','btn soft small',{action:'rain'})}${B('alt',I('Leaf',16)+'轻松一点','btn soft small',{action:'pace'})}</div>
 ${s.proposal?previewCard(s):''}
 ${notes(p,r)}
 </div>`
}
export function readonlyPlan(plan){
 const r=schedule(plan)
 return `<div class="readonly-plan">${r.days.map((d,i)=>dayContents(plan,i)).join('')}${notes(plan,r)}</div>`
}

export async function startPlan(p){
 const s=newChat(p.days[0].city)
 s.cities=[...new Set(p.days.map(d=>d.city))]
 s.plan={...structuredClone(p),version:1}
 if(p.date)s.facts.date=p.date
 if(p.origin)s.facts.origin=p.origin
 s.facts.days=p.days.length
 s.facts.move=p.move
 addTurn(s,'从这条路线开始 · '+p.title,{kind:'plan',plan:structuredClone(s.plan),reply:'路线已放进新对话。你可以调整站序，或告诉我想怎么改。',choices:['看看雨天备选','想走得轻松一点']})
 s.title=p.title.slice(0,45)
 await save(s)
 navigate('chat',{id:s.id,bottom:true})
 if(mobile())toast('轻点右上角的行程，就能打开地图和时间表。')
}
function showPanel(){
 st.tab='plan';st.rightHidden=false
 if(matchMedia('(max-width:1080px)').matches)st.workspace=true
 paint()
}
function openPlan(plan,options={}){
 return open('routeview',{plan,size:'wide',...options})
}
dialogs.routeview=d=>sheet(d.label||d.plan.title,readonlyPlan(d.plan),
 d.proposal?B('close','返回','btn')+B('accept','采用调整','btn primary',{id:d.proposal}):
 B('saveview',I('Bookmark',16)+'收藏副本','btn')+B('startplan','开启新行程'+I('ArrowRight',16),'btn primary'),'Route')
const sid=()=>activeChat()?.id
async function edit(action,values={},layers=0,guard={}){
 const owner=guard.sid||sid()
 const s=await changeChat(owner,'manual',s=>{
  if(guard.version&&guard.version!==s.plan?.version)throw Error('行程已更新，请重新打开这项操作。')
  return manual(s,action,values)
 })
 if(layers&&guard.layer&&guard.layer!==top())return
 if(layers)close(layers)
 if(st.page==='chat'&&owner===sid()){
  st.active=values.id||'';st.tab='plan';paint()
 }
 toast('已更新至第 '+s.plan.version+' 版。')
 return s
}
function editSheet(type,opts={}){
 const s=activeChat()
 if(!s?.plan)return
 open(type,{sid:s.id,version:s.plan.version,day:st.day,...opts})
}
function guard(d){return {sid:d.sid,version:d.version,layer:d}}
Object.assign(actions,{
 showplan:showPanel,
 routepin:({id})=>{st.active=id;paint();const el=$('.trip-scroll .mapbox');if(el)el.scrollIntoView({block:'nearest'})},
 day:({day})=>{st.day=number(day);st.active='';paint()},
 tour:({city})=>{
  const p=makePlan({city,half:'半天'},citiesMeta[city].ids,{fixed:true})
  if(!p.plan)return toast(p.error)
  openPlan(p.plan,{label:'精选路线 · '+citiesMeta[city].feature})
 },
 startplan:()=>startPlan(top().plan),
 snapshot:({id})=>{const plan=activeChat()?.turns.find(m=>m.id===id)?.plan;if(plan)openPlan(plan,{label:'第 '+plan.version+' 版快照'})},
 seeproposal:({id})=>{const a=activeChat().proposal;if(a?.id===id)openPlan(a.plan,{proposal:id,label:'调整预览 · 尚未采用'})},
 alt:async({action})=>{
  const id=sid(),day=st.day
  await changeChat(id,'turn',s=>{
   const r=suggest(s.plan,action,{day},currentFacts(s,profile()))
   if(!r.plan)throw Error(r.error)
   const a=propose(s,r.plan)
   addTurn(s,action==='rain'?'看看雨天备选':'想走得轻松一点',{kind:'proposal',proposalId:a.id,reply:'先看预览，原行程仍然保留。'})
  })
  if(id===sid()){st.workspace=null;paint({bottom:true});if(!mobile())$('.trip-scroll .proposal')?.scrollIntoView({block:'nearest'})}
 },
 accept:async({id})=>{
  const s=await changeChat(sid(),'accept',s=>accept(s,id))
  if(!s)return
  if(top()?.proposal===id)close()
  st.day=Math.min(st.day,s.plan.days.length-1);st.active='';st.tab='plan'
  paint({bottom:true});toast('已采用第 '+s.plan.version+' 版行程。')
 },
 dismiss:async({id})=>{
  await changeChat(sid(),'dismiss',s=>{if(s.proposal?.id!==id)return false;s.proposal=null})
  paint();toast('原行程没有变化。')
 },
 moveup:({day,index,id})=>edit('reorder',{id,index:number(index),day:number(day),target:number(index)-1}),
 movedown:({day,index,id})=>edit('reorder',{id,index:number(index),day:number(day),target:number(index)+1}),
 removestop:({day,index,id})=>{
  const a=activeChat()
  return confirmDialog('从当天移除这一站？',here(id).name+' · 其余地点会自动重新排时。','移除',
   ()=>edit('remove',{day:number(day),index:number(index)},0,{sid:a.id,version:a.plan.version}),{danger:true})
 },
 duration:({day,index})=>editSheet('duration',{day:number(day),index:number(index)}),
 starttime:({day})=>editSheet('starttime',{day:number(day)}),
 plandate:()=>editSheet('plandate'),origin:()=>editSheet('origin'),transport:()=>editSheet('transport'),
 chooseadd:({day})=>editSheet('chooseadd',{day:number(day),size:'wide'}),
 addstop:({id})=>{
  const s=activeChat()
  if(!s?.plan)return toast('请先打开一份行程。')
  const choices=s.plan.days.map((d,i)=>[i,d.city]).filter(x=>x[1]===here(id).city)
  if(choices.length>1)return editSheet('addday',{id,choices})
  if(choices.length===1)return actions.addhere({id,day:choices[0][0]})
 },
 addhere:async({id,day})=>{
  const d=top()
  await edit('add',{day:number(day),id},st.layers.length,guard(d||{}))
  st.day=number(day);st.active=id
  if(st.page!=='chat')navigate('chat',{id:sid()})
  showPanel()
 },
 saveplan:async()=>{
  const plan=activeChat()?.plan
  if(plan){const copy={...plan,origin:routeOrigin(activeChat())};await library(lib=>saveCopy(lib,copy));toast(st.user?'已收藏这版路线。':'已临时收藏，刷新后会清空。')}
 },
 saveview:async()=>{
  const p=top().plan
  await library(lib=>saveCopy(lib,{...p,version:p.version||1}));toast(st.user?'已收藏这版路线。':'已临时收藏，刷新后会清空。')
 },
 opencopy:({id})=>{const p=st.lib.copies.find(x=>x.id===id)?.plan;if(p)openPlan(p,{label:'收藏的路线 · '+p.title})},
 removecopy:({id})=>confirmDialog('移除收藏的路线？','主对话中的当前行程仍然保留。','移除',
  ()=>library(lib=>{lib.copies=lib.copies.filter(x=>x.id!==id)}),{danger:true})
})
const editor=(title,body,label='保存')=>sheet(title,`<form class="stack" data-form="editplan">${body}${submit(label)}</form>`)
dialogs.duration=d=>{
 const x=activeChat().plan.days[d.day].stops[d.index]
 return editor(here(x.id).name,'<label>停留分钟数<input name="minutes" type="number" min="10" max="480" step="1" required value="'+x.minutes+'"></label>')
}
dialogs.origin=()=>editor('修改出发地','<label>公开地标或车站<input name="origin" maxlength="42" placeholder="留空可清除" value="'+esc(routeOrigin(activeChat()))+'"></label><p class="fine">出发地只影响前往第一站的建议。时间表从到达首站开始。</p>')
dialogs.starttime=d=>editor('调整首站到达时间','<input aria-label="首站时间" type="time" required name="start" value="'+fmt(activeChat().plan.days[d.day].start)+'">')
dialogs.plandate=()=>editor('设置出发日期','<label>首日日期<input type="date" name="date" required value="'+esc(activeChat().plan.date||dateAdd(''))+'"></label><p class="fine">使用北京时间。行程日期与地图、日历和行程长图共用。</p>')
dialogs.transport=()=>editor('整段行程如何接驳',select('move',transportNames,activeChat().plan.move,'交通方式')+'<p class="fine">更改后会重新估算所有路段，已选的单段交通回执需要重新查询。</p>')
forms.editplan=async(v)=>{
 const d=top(),keys={duration:'duration',starttime:'start',plandate:'date',origin:'origin',transport:'transport'}
 const time=v.start?Number(v.start.slice(0,2))*60+Number(v.start.slice(3)):null
 await edit(keys[d.type],{day:d.day,index:d.index,minutes:number(v.minutes),time,mode:v.move,date:v.date,origin:v.origin},1,guard(d))
}
dialogs.addday=d=>sheet('加到哪一天？','<div class="chipbox">'+d.choices.map(([day,city])=>B('addhere','第 '+(day+1)+' 天 · '+esc(city),'chip',{id:d.id,day})).join('')+'</div>')
function addList(d){
 const plan=activeChat().plan,city=plan.days[d.day].city,used=stops(plan)
 const ps=searchPlaces(d.q||'',city).filter(p=>!used.includes(p.id))
 return ps.map(p=>B('addhere',photograph(p.photo,p.name)+'<span><b>'+esc(p.name)+'</b><small>'+esc(p.title)+'</small></span>'+I('Plus',18),'add-row',{day:d.day,id:p.id})).join('')||empty('Search','没有找到可添加的地点')
}
dialogs.chooseadd=d=>sheet('给第 '+(d.day+1)+' 天加一站','<div class="stack"><input type="search" value="'+esc(d.q||'')+'" placeholder="搜索本城地点" id="addQuery"><div id="addList">'+addList(d)+'</div></div>')
document.addEventListener('input',e=>{if(e.target.id==='addQuery'){top().q=e.target.value;$('#addList').innerHTML=addList(top())}})
let drag
document.addEventListener('dragstart',e=>{
 const elem=e.target.closest('.stop[draggable]')
 if(!elem)return
 drag={day:number(elem.dataset.day),index:number(elem.dataset.index),sid:sid(),version:activeChat().plan.version}
 e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','行遇站序')
})
document.addEventListener('dragover',e=>{
 const elem=e.target.closest('.stop[draggable]')
 if(drag&&elem){e.preventDefault();elem.classList.add('dragging')}
})
document.addEventListener('dragleave',e=>e.target.closest('.stop')?.classList.remove('dragging'))
document.addEventListener('dragend',()=>{drag=null;$$('.dragging').forEach(x=>x.classList.remove('dragging'))})
document.addEventListener('drop',e=>{
 const elem=e.target.closest('.stop[draggable]')
 if(!drag||!elem||sid()!==drag.sid||drag.day!==number(elem.dataset.day))return
 e.preventDefault()
 const target=number(elem.dataset.index),prev=drag
 drag=null
 if(prev.index!==target)edit('reorder',{day:prev.day,index:prev.index,target},0,prev).catch(showError)
})

function estimateLegs(d){
 const a=here(d.start),b=here(d.end),pos=d.landmark&&locate(d.landmark,b.city)
 const options=legOptions(a,b,pos)
 const rail=!a&&b.city==='北京'?railRoute(d.landmark,b.station):null
 if(rail&&!options.length)options.push({mode:'transit',label:'轨道参考',minutes:rail.minutes,hint:rail.text})
 else if(rail){
  const transit=options.find(x=>x.mode==='transit')
  if(transit){transit.hint=rail.text;transit.minutes=rail.minutes}
 }
 return options
}
function legTable(data,d){
 return `<div class="stack tight">${data.map((v,k)=>`<div class="connection">
 <div class="row between"><b>${I(modes[v.mode],17)} ${esc(transportNames[v.mode])}</b>
 ${v.minutes?'<span>'+span(v.minutes)+(v.dist?' · '+v.dist+' km':'')+'</span>':'<small>暂未查到</small>'}</div>
 ${v.hint||v.error?'<p class="fine">'+esc(v.hint||v.error)+'</p>':''}
 ${v.live&&v.minutes?`<div class="row between">${v.line?.length?B('pathline','查看轨迹','inline',{index:k}):'<span class="fine">暂无可绘制轨迹</span>'}
 ${d.start&&d.version?B('useride','采用这个耗时','inline',{index:k}):''}</div>`:''}
 </div>`).join('')}</div>`
}
actions.compareleg=({day,index})=>{
 const d=number(day),i=number(index),stops=activeChat().plan.days[d].stops
 editSheet('compareleg',{day:d,index:i,start:stops[i-1].id,end:stops[i].id,size:'wide'})
}
actions.directions=({id,from})=>{
 const a=activeChat()
 const landmark=from==='route'||st.page==='chat'?routeOrigin(a):''
 open('compareleg',{end:id,landmark:landmark||'',size:'wide'})
}
dialogs.compareleg=d=>{
 const a=here(d.start),b=here(d.end),estimates=estimateLegs(d)
 const rows=d.rows||estimates
 return sheet(a?'比较接驳方式':'怎么去这里',`<div class="stack">
 <h3>${a?esc(a.name)+' → ':''}${esc(b.name)}</h3>
 ${a?'':`<form data-form="landmark" class="row"><input name="landmark" placeholder="从哪个地标或车站出发" maxlength="42" required value="${esc(d.landmark)}">${submit('本地估算','small')}</form>`}
 ${d.origin?'<p>高德匹配起点 · '+esc(d.origin)+'</p>':''}
 ${b.tip?'<p class="fine">'+esc(b.tip)+'</p>':''}
 ${d.loading?spin('在比较不同交通方式'):rows.length?legTable(rows,d):'<p class="callout">暂无可用的本地接驳估算，可以更换地标或使用在线路线。</p>'}
 ${d.error?'<p class="callout warn">'+esc(d.error)+'</p>':''}
 <p class="fine">${d.rows?'高德返回 · '+dayTime(d.at*1000)+'。实际耗时受道路和班次影响。':'以上为本地距离与站序估算，不代表实时交通。'}联网查询仅向高德提供此路段的两个公开地点。</p>
 </div>`,link(destination(b.city,'',b),'用高德打开')+B('liveroute',I('Navigation2',16)+'查询高德路线','btn primary',{},'',d.loading),'Route')
}
forms.landmark=({landmark})=>{
 const d=top();d.landmark=landmark.trim();d.rows=null;d.error='';d.origin='';paint({onlyLayer:true})
}
actions.liveroute=async()=>{
 const d=top()
 if(!isOnline())return open('mode')
 if(d.loading)return
 const b=here(d.end),a=here(d.start)
 const landmark=a?'':$('input[name=landmark]')?.value?.trim()
 if(!a&&!landmark)return toast('请填入一个公开地标或车站。')
 d.landmark=landmark||'';d.loading=true;d.error='';paint({onlyLayer:true})
 try{
  const r=await api('/tools/route','POST',{city:b.city,start:a?point(a):null,end:point(b),landmark:d.landmark},{timeout:19500})
  d.rows=r.options;d.origin=r.origin;d.at=r.at
 }catch(e){d.error=e.message}
 finally{d.loading=false;if(top()===d)paint({onlyLayer:true})}
}
actions.useride=async({index})=>{
 const d=top(),r=d.rows[number(index)]
 if(!r.live)return
 const ride={from_id:d.start,to_id:d.end,mode:r.mode,minutes:r.minutes,dist:r.dist,at:d.at}
 await edit('ride',{day:d.day,index:d.index,ride},1,guard(d))
}
actions.pathline=({index})=>{
 const d=top(),r=d.rows[number(index)]
 open('line',{r,from:here(d.start)?.name||d.origin,to:here(d.end).name,size:'wide'})
}
dialogs.line=d=>{
 const lng=d.r.line.map(p=>p[0]),lat=d.r.line.map(p=>p[1])
 const x=Math.min(...lng),y=Math.max(...lat),fx=Math.cos(y*Math.PI/180)
 const width=(Math.max(...lng)-x)*fx,height=y-Math.min(...lat)
 const sc=Math.min(490/(width||.0001),258/(height||.0001))
 const coords=d.r.line.map(([a,b])=>[280+((a-x)*fx-width/2)*sc,165+((y-b)-height/2)*sc])
 return sheet('高德路线轨迹',`<div class="stack"><h3>${esc(d.from)} → ${esc(d.to)}</h3>
 <svg viewBox="0 0 560 330" class="path-drawing" aria-label="高德轨迹示意，北向上"><polyline stroke="#087e73" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="4.5" points="${coords.map(a=>a.join(',')).join(' ')}"/>
 ${[coords[0],coords.at(-1)].map(([a,b],i)=>`<circle cx="${a}" cy="${b}" r="15" stroke="white" stroke-width="3" fill="${i?'#bc6a34':'#087e73'}"/><text x="${a}" y="${b+5}" font-size="14px" fill="white" text-anchor="middle">${i?'终':'起'}</text>`).join('')}</svg>
 <p class="fine">${esc(transportNames[d.r.mode])} · ${d.r.dist} km · 约 ${d.r.minutes} 分钟。按接口回执描绘，北向上，仅供参考。</p></div>`)
}
actions.weather=({city})=>open('weather',{city,day:st.day,canChange:activeChat()?.plan?.days[st.day]?.city===city})
dialogs.weather=d=>{
 const data=d.data
 const day=d.canChange?activeChat()?.plan?.date:''
 return sheet(d.city+' · 天气',`<div class="stack">
 ${d.loading?spin('获取近期预报'):''}${d.error?'<p class="callout warn">'+esc(d.error)+'</p>':''}
 ${data?`<p class="fine">高德天气 · ${esc(data.city)} · ${esc(data.reported)}</p>${data.days.map(v=>`<div class="row between weatherline"><b>${esc(v.date.slice(5))}</b><span>${esc(v.dayweather)} / ${esc(v.nightweather)}</span><span>${esc(v.nighttemp)} – ${esc(v.daytemp)}℃</span></div>`).join('')}${day&&!data.days.some(v=>v.date===dateAdd(day,d.day))?'<p>本次出行日期不在近期预报范围。</p>':''}`:
 '<p class="intro">天气尚未查询。'+(d.canChange?'可以先按下雨的情况预览室内备选。':'联网后可查看近期预报。')+'</p>'}
 <p class="fine">只向高德提供城市名称对应的区域编码。查询和预览都不会自动改写行程。</p></div>`,
 B('loadweather','查询近期天气','btn',{},'',d.loading)+(d.canChange?B('weatheralt','雨天备选','btn primary'):''),'CloudSun')
}
actions.loadweather=async()=>{
 const d=top()
 if(!isOnline())return open('mode')
 d.loading=true;d.error='';paint({onlyLayer:true})
 try{d.data=await api('/tools/weather/'+encodeURIComponent(d.city))}
 catch(e){d.error=e.message}finally{d.loading=false;if(top()===d)paint({onlyLayer:true})}
}
actions.weatheralt=()=>{close();return actions.alt({action:'rain'})}

actions.exportplan=()=>{
 const p=activeChat()?.plan
 if(!p)return
 editSheet('exportplan',{plan:p})
}
dialogs.exportplan=d=>{
 const p=d.plan,calc=schedule(p),bad=calc.days.some(d=>d.end>1440)
 return sheet('导出这版行程',`<div class="stack"><h3>${esc(p.title)}</h3><p class="fine">第 ${p.version} 版 · ${calc.count} 站 · 北京时间。只导出当前确认的行程和时间，不包含私人起点与对话。</p>
 ${!p.date?'<p class="callout">日历需要确定日期。'+B('setexportdate','先设置日期','inline')+'</p>':''}
 ${bad?'<p class="callout warn">有站点已经跨过午夜，请先调整再导出日历。</p>':''}
 <div class="option-list">
 ${B('imagefile',I('Image',23)+'<span><b>保存行程长图</b><small>PNG 格式 · 分享给同行的人</small></span>'+I('Download',18),'option')}
 ${B('calendarfile',I('CalendarPlus',23)+'<span><b>导入日历</b><small>ICS 文件 · 每一站一个日程</small></span>'+I('Download',18),'option',{},'',!p.date||bad)}
 </div></div>`,'','Download')
}
function requireCurrent(d){
 if(!d.plan||sid()!==d.sid||activeChat()?.plan?.version!==d.version)throw Error('行程有变动，请重新导出。')
}
actions.setexportdate=()=>{close();actions.plandate()}
actions.imagefile=async()=>{const d=top();requireCurrent(d);await downloadImage(d.plan);toast('行程长图已生成。')}
actions.calendarfile=()=>{const d=top();requireCurrent(d);downloadICS(d.plan,d.sid);toast('日历文件已生成。')}
actions.shareplan=()=>{
 if(!st.user)return packed?toast('离线版可用行程长图分享。'):open('auth',{mode:'login'})
 const plan=activeChat()?.plan
 if(!plan)return
 if(stops(plan).some(id=>here(id)?.live))return toast('这条路线有临时检索地点，请改用行程长图。')
 open('shareview',{value:shareContent(plan),size:'wide',sid:sid(),version:plan.version})
}
dialogs.shareview=d=>sheet('分享内容预览',`<div class="stack">
 <p class="callout">仅分享公开站点、停留时间和交通偏好。已隐藏聊天、个人日期、起点和画像，并重新估算接驳时间。这个链接仅在运行行遇的电脑上可用。</p>
 ${readonlyPlan(sharedPlan(d.value))}</div>`,B('close','取消','btn')+B('createshare','确认创建链接','btn primary'),'Share2')
actions.createshare=async()=>{
 const d=top()
 if(d.pending)return
 if(sid()!==d.sid||d.version!==activeChat()?.plan?.version)throw Error('行程已变化，请重新预览。')
 d.pending=true
 try{
  const out=await api('/shares','POST',d.value)
  st.shares.unshift(out)
  if(top()===d)replace('sharelink',{id:out.id})
 }finally{d.pending=false}
}
actions.linkview=({id})=>open('sharelink',{id})
dialogs.sharelink=d=>sheet('本机分享链接',`<div class="stack"><p>可在此电脑的其他浏览器查看。异地分享请使用行程图片。</p>
 <input readonly aria-label="本机分享链接" value="${esc(publicLink(d.id))}"><div class="row between">${link(publicLink(d.id),'查看分享页')}${B('copylink','复制链接','btn primary',{id:d.id})}</div></div>`)
actions.copylink=async({id})=>{
 try{await navigator.clipboard.writeText(publicLink(id));toast('已复制本机链接。')}
 catch{$('input[readonly]')?.select();toast('请复制选中的链接。')}
}
actions.unshare=({id})=>confirmDialog('撤销分享？','已经发出的这个链接将无法继续访问。','撤销',async()=>{
 await api('/shares/'+id,'DELETE')
 st.shares=st.shares.filter(v=>v.id!==id)
},{danger:true})
views.share=()=>`<header class="topbar"><div class="bar-inner">${logo()}<span>旅行分享</span></div></header>
 <main class="share-wrap">${st.share?`<h1>${esc(sharedPlan(st.share).title)}</h1>
 <p class="fine">公开路线副本 · 私人出发地和日期已隐藏</p>${readonlyPlan(sharedPlan(st.share))}
 ${B('useshare','复制到我的旅行','btn primary')}`:empty('Link2','分享已撤销或不存在','',B('go','返回首页','btn primary',{page:'home'}))}</main>${footer()}`
actions.useshare=()=>startPlan(sharedPlan(st.share))
