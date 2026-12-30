import {emptyLibrary,storeLive} from './state.js'
import {uid,newChat} from './dialog.js'
import {db,addLive,useFixedDirectory} from './catalog.js'

export const packed=Boolean(window.__XY_PACK__)||location.protocol==='file:'
export const $=(s,el=document)=>el.querySelector(s)
export const $$=(s,el=document)=>[...el.querySelectorAll(s)]
export const esc=raw=>String(raw??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const assets=new Map()
export function asset(file){
 if(!packed)return '/assets/'+file
 if(!assets.has(file)){
  const raw=window.__XY_PACK__?.[file]
  if(!raw)return ''
  const data=atob(raw.split(',')[1]),bytes=Uint8Array.from(data,c=>c.charCodeAt(0))
  assets.set(file,URL.createObjectURL(new Blob([bytes],{type:'image/webp'})))
 }
 return assets.get(file)
}
export const pic=name=>asset('photo/'+name+'.webp')
export const mobile=()=>matchMedia('(max-width:820px)').matches
export const dayTime=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
export const actions={},views={},dialogs={},afters=[],listeners=[]
export const modeNames={local:'本地',online:'联网',demo:'演示'}
const extensions={}
const boundary=!packed&&globalThis.BroadcastChannel?new BroadcastChannel('xingyu-session-v1'):null
const toolCalls=new Set()
export function announceAccount(){boundary?.postMessage('account')}
function expireWindow(){
 if(st.expired)return
 initState()
 st.expired=true
 // 旧窗口不自动打开后来登录的账号。
 const app=$('#app')
 app.inert=false
 document.body.classList.remove('covered')
 $('#overlay').replaceChildren()
 app.innerHTML='<main class="wrap"><div class="empty"><h2>账号状态已变化</h2><p>已清空这个窗口的临时内容。重新进入可查看当前账号。</p><a class="btn primary" href="/">重新进入行遇</a></div></main>'
 afters.forEach(fn=>fn({navigate:true}))
}
export function switchMode(id,announce=true){
 for(const [key,request] of Object.entries(st.requests)){
  request.abort?.()
  if(request.text)st.drafts[key] ||= request.text
  delete st.requests[key]
 }
 for(const c of toolCalls)c.abort()
 st.mode=id;st.onlineMap=false
 useFixedDirectory(id==='demo')
 if(id==='demo'&&st.filter.liveOnly){st.filter.liveOnly=null;st.filter.limit=12;st.active=''}
 for(const d of st.layers){
  if(d.type==='consult'){d.expired=true;d.control?.abort()}
  if(d.type==='short'&&d.controller&&d.loading){d.controller.abort();d.controller=new AbortController();d.loading=false}
 }
 if(announce)boundary?.postMessage(id)
}
if(boundary)boundary.onmessage=({data})=>{
 if(st.expired)return
 if(data==='account'){expireWindow();return}
 // 其他页面可收紧外发范围，永远不能替当前页面打开联网。
 if((data==='local'||data==='demo')&&st.mode!==data&&st.server){
  switchMode(data,false)
  paint()
  toast('另一个窗口已切换至'+modeNames[data]+'模式。')
 }
}
function baseline(){
 return {
  page:'home',hero:0,filter:{city:'',tag:'',q:'',time:'',radius:'',origin:'',theme:null,map:false,limit:12},
  drafts:{home:''},picks:{},layers:[],positions:{},chatId:'',chats:[],share:null,shares:[],lib:emptyLibrary(),
  user:null,caps:{},weights:{},mode:'local',channel:'',server:false,autoMemory:true,strategy:'gentle',
  mine:'places',side:true,sideMobile:false,day:0,tab:'plan',active:'',workspace:null,
  requests:{},loading:false,epoch:uid(),session:uid(),admin:null,staff:null,devicePos:null,onlineMap:false,
  ...extensions
 }
}
export const st=baseline()
export const activeChat=()=>st.chats.find(s=>s.id===st.chatId)
export const profile=()=>st.user?st.lib.profile:null
export const isOnline=()=>st.mode==='online'&&st.server
export const top=()=>st.layers.at(-1)
export const drawer=d=>st.layers.includes(d)
export const key=()=>st.page==='chat'?st.chatId:st.page
let toastID
export function toast(msg,ms=3200){
 if(!msg)return
 const el=$('#toast');el.textContent=String(msg);el.classList.add('show')
 clearTimeout(toastID)
 toastID=setTimeout(()=>el.classList.remove('show'),ms)
}
export function showError(err){
 if(err?.name==='AbortError'||err?.ignored)return
 if(err?.status===409&&err?.message?.includes('刷新')){
  open('conflict',{text:err.message})
 }else toast(err?.message||'没有完成，稍后再试一下。')
}
export async function api(path,method='GET',body,extra={}){
 if(st.expired)throw Object.assign(Error('窗口已过期。'),{ignored:true})
 if(packed)throw Error('单文件版仅在本机运行。请在本机完整版使用这项服务。')
 const epoch=st.epoch
 const controller=new AbortController()
 if(path.startsWith('/tools/'))toolCalls.add(controller)
 const timer=setTimeout(()=>controller.abort(),extra.timeout||12000)
 const cancel=()=>controller.abort()
 if(extra.signal?.aborted)cancel()
 extra.signal?.addEventListener('abort',cancel,{once:true})
 try{
  const r=await fetch('/api'+path,{
   method,cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal,
   headers:{'Content-Type':'application/json','X-Xingyu':'1','X-XY-Channel':st.channel,'X-XY-Mode':st.mode},
   body:body===undefined?undefined:JSON.stringify(body)
  })
  if(epoch!==st.epoch)throw Object.assign(Error('窗口状态已更新。'),{ignored:true})
  const data=await r.json()
  if(epoch!==st.epoch||controller.signal.aborted||st.expired)throw Object.assign(Error('窗口状态已更新。'),{ignored:true})
  if(!r.ok&&/会话已过期|窗口里的账号状态已经变化/.test(data.detail)){
   expireWindow()
   throw Object.assign(Error('请重新进入。'),{ignored:true})
  }
  if(!r.ok)throw Object.assign(Error(data.detail||'这次请求未成功。'),{status:r.status})
  return data
 }catch(e){
  if(e.ignored||extra.signal?.aborted||e.status)throw e
  throw Error(controller.signal.aborted?'等得有点久，先保留当前内容。':'暂时连不上本机服务。请确认行遇正在运行。')
 }finally{toolCalls.delete(controller);clearTimeout(timer);extra.signal?.removeEventListener('abort',cancel)}
}
export function release(){
 for(const c of toolCalls)c.abort()
 clearTimeout(toastID)
 const notice=$('#toast')
 if(notice){notice.classList.remove('show');notice.textContent=''}
 for(const v of Object.values(st.requests))v.abort?.()
 for(const [id,p]of db)if(p.live)db.delete(id)
 for(const d of st.layers)d.onClose?.()
 st.layers=[]
 listeners.forEach(fn=>fn('release'))
}
export function initState(info={},keepPage=false){
 const {page,chatId,mine}=st
 release()
 for(const key of Object.keys(st))delete st[key]
 Object.assign(st,baseline(),{user:info.user||null,server:Boolean(info.channel),channel:info.channel||'',
  mode:info.mode||'local',caps:info.caps||{},strategy:info.strategy||'gentle',autoMemory:info.autoMemory??true,
  weights:info.weights||{},chats:info.chats||[],shares:info.shares||[],lib:info.library||emptyLibrary()})
 useFixedDirectory(st.mode==='demo')
 if(!st.autoMemory&&st.lib.profile.mode==='auto')st.lib.profile.mode='confirm'
 for(const obj of [...st.chats,st.lib])addLive(obj.live)
 if(keepPage){
  st.page=page;st.mine=mine
  if(st.chats.some(s=>s.id===chatId))st.chatId=chatId
  else if(page==='chat')st.page='home'
 }
}
export async function reload(){
 const saved=await api('/bootstrap')
 initState(saved,true)
 navigate(st.page,{replace:true})
}
export function begin(city=''){
 const s=newChat(city)
 st.chats.unshift(s)
 return s
}
export function includeChat(s){
 const i=st.chats.findIndex(x=>x.id===s.id)
 if(i>=0)st.chats.splice(i,1)
 st.chats.unshift(s)
}
const queue=new Map()
export async function serial(id,fn){
 const prev=queue.get(id)||Promise.resolve()
 const epoch=st.epoch
 const work=prev.catch(()=>{}).then(()=>{if(epoch===st.epoch)return fn()})
 queue.set(id,work)
 try{return await work}finally{if(queue.get(id)===work)queue.delete(id)}
}
export async function save(s,action='turn',opts={}){
 storeLive(s)
 if(st.user){
  const response=await api('/chats/'+s.id,'PUT',{action,op:opts.op||uid(),chat:s},opts)
  s.rev=response.rev
 }else s.rev++
 if(opts.signal?.aborted)return
 includeChat(s)
}
export async function changeChat(id,action,fn){
 return serial(id,async()=>{
  const original=st.chats.find(s=>s.id===id)
  if(!original)throw Error('这个会话已经关闭。')
  const next=structuredClone(original)
  const outcome=await fn(next)
  if(outcome?.error)throw Error(outcome.error)
  if(outcome===false)return false
  next.time=Date.now()
  await save(next,action)
  return next
 })
}
export async function library(change){
 return serial('library',async()=>{
  const next=structuredClone(st.lib)
  const result=change(next)
  if(result===false)return false
  const ids=[...new Set([...next.bookmarks,...next.copies.flatMap(x=>x.plan.days.flatMap(d=>d.stops.map(p=>p.id)))])]
  next.live=ids.map(i=>db.get(i)).filter(p=>p?.live)
  if(st.user)next.rev=(await api('/library','PUT',next)).rev
  st.lib=next
  return result
 })
}

function snapshot(el){
 const pos={}
 for(const node of $$('[data-scroll]',el))pos[node.dataset.scroll]=[node.scrollLeft,node.scrollTop]
 return pos
}
function restore(el,pos={}){
 for(const node of $$('[data-scroll]',el)){
  const saved=pos[node.dataset.scroll]
  if(saved)node.scrollTo(...saved)
 }
}
function rememberPosition(){
 st.positions[key()]={y:scrollY,panels:snapshot($('#app'))}
}
function focusField(target,offset){
 const el=target?$(target):null
 if(el){el.focus({preventScroll:true})
  if(offset!=null&&el.setSelectionRange)try{el.setSelectionRange(offset,offset)}catch{}
 }
}
export function paint({navigate=false,onlyLayer=false,focus,offset,bottom=false}={}){
 if(st.expired)return
 const a=$('#app'),o=$('#overlay')
 const at=st.positions[key()]
 const prior=top()
 if(!onlyLayer){
  const y=navigate?at?.y??0:scrollY
  const saved=navigate?at?.panels:snapshot(a)
  if(!views[st.page])st.page='home'
  const html=views[st.page]()
  a.innerHTML=html
  document.body.dataset.page=st.page
  restore(a,saved)
  if(bottom||st.page==='chat'&&navigate&&!saved){
   const list=$('[data-scroll="messages"]',a)
   if(list)list.scrollTop=list.scrollHeight
  }
  window.scrollTo(0,y)
 }
 if(prior){
  const scroll=prior.key===o.dataset.key?snapshot(o):prior.pos
  const fn=dialogs[prior.type]
  if(!fn){close();return}
  const inside=fn(prior)
  o.innerHTML=`<div class="veil" data-a="outside"><section class="sheet ${esc(prior.size||'')}" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(prior.label||'行遇')}">${inside}</section></div>`
  o.dataset.key=prior.key
  restore(o,scroll)
 }else{o.innerHTML='';o.dataset.key=''}
 document.body.classList.toggle('covered',!!prior)
 a.inert=Boolean(prior)
 if(focus)focusField(focus,offset)
 else if(prior)focusField('#overlay [autofocus], #overlay .sheet[tabindex]')
 for(const fun of afters)fun({onlyLayer,navigate,bottom})
}
export function open(type,config={}){
 if(top())top().pos=snapshot($('#overlay'))
 const desc={type,key:uid(),...config}
 st.layers.push(desc);paint({onlyLayer:true})
 const el=$('#overlay [autofocus]')
 if(el&&!mobile())el.focus({preventScroll:true})
 return desc
}
export function close(n=1,refresh=false){
 for(let i=0;i<n;i++)st.layers.pop()?.onClose?.()
 paint({onlyLayer:!refresh})
}
export function replace(type,config={}){
 st.layers.pop()?.onClose?.()
 return open(type,config)
}
export function clearLayers(){
 for(const layer of st.layers)layer.onClose?.()
 st.layers=[]
}
export function navigate(page,{id='',replace=false,history=false,bottom=false,reset=false}={}){
 rememberPosition()
 clearLayers()
 st.sideMobile=false
 st.workspace=null
 if(page==='chat'){
  if(!id)id=st.chatId||st.chats[0]?.id
  if(!st.chats.some(s=>s.id===id))id=begin().id
  if(id!==st.chatId){
   st.active='';st.day=0;st.tab='plan';st.devicePos=null
  }
  st.chatId=id
 }
 st.page=page
 if(reset)delete st.positions[key()]
 if(!history){
  const hash='#'+page+(page==='chat'?'/'+st.chatId:'')
  if(location.hash!==hash)try{window.history[replace?'replaceState':'pushState']({},'',hash)}catch{}
 }
 paint({navigate:true,bottom})
}
export function fromURL(){
 if(st.expired)return
 const [page,id]=(location.hash.slice(1)||'home').split('/')
 if(['staff','admin','share'].includes(st.page)&&!packed)return
 if(page==='chat'&&!st.chats.some(s=>s.id===id))return navigate('home',{replace:true})
 navigate(['chat','explore','mine'].includes(page)?page:'home',{id,history:true})
}
export const forms={}
export function startEvents(){
 window.addEventListener('popstate',fromURL)
 if(!packed)window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 document.addEventListener('click',ev=>{
  const el=ev.target.closest('[data-a]')
  if(!el||el.disabled||el.dataset.busy)return
  const a=el.dataset.a
  if(a==='outside'&&el!==ev.target)return
  const handler=actions[a]
  if(!handler)return
  ev.preventDefault()
  el.dataset.busy='1'
  Promise.resolve().then(()=>handler(el.dataset,el,ev)).catch(showError).finally(()=>{delete el.dataset.busy})
 })
 document.addEventListener('submit',ev=>{
  const f=ev.target,name=f.dataset.form
  if(!name||!forms[name])return
  ev.preventDefault()
  if(f.dataset.busy)return
  const data=Object.fromEntries(new FormData(f))
  f.dataset.busy='1'
  const submit=$('[type="submit"]',f)
  if(submit)submit.disabled=true
  Promise.resolve().then(()=>forms[name](data,f,ev)).catch(showError).finally(()=>{
   delete f.dataset.busy;if(submit)submit.disabled=false
  })
 })
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
   if(top())close()
   else if(st.sideMobile||st.workspace){st.sideMobile=false;st.workspace=null;paint()}
  }
  if(e.key==='Tab'&&top()){
   const options=$$('#overlay :is(button,input,textarea,select,a[href],summary):not(:disabled)').filter(a=>a.offsetWidth)
   const first=options[0],last=options.at(-1)
   if(!first)return
   if(e.shiftKey&&(document.activeElement===first||!options.includes(document.activeElement))){last.focus();e.preventDefault()}
   else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault()}
  }
  if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey&&e.target.matches('textarea[data-enter]')&&(!mobile()||e.ctrlKey)){
   e.preventDefault();e.target.form?.requestSubmit()
  }
 })
 document.addEventListener('input',e=>{
  const k=e.target.dataset.draft
  if(k)st.drafts[k]=e.target.value
 })
 document.addEventListener('error',e=>{
  const el=e.target
  if(el instanceof HTMLImageElement){
   el.closest('.photograph')?.classList.add('failed')
   el.hidden=true
  }
 },true)
}
Object.assign(actions,{
 close:()=>close(),outside:()=>close(),reload,
 go:({id,page})=>navigate(page,{id}),
 back:()=>window.history.back(),
 newchat:()=>navigate('chat',{id:begin().id}),
 recent:()=>navigate('chat'),
})
