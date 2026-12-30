import {st,packed,esc,api,isOnline,initState,announceAccount,navigate,close,top,open,replace,dialogs,forms,actions,activeChat,profile,library,views,toast,paint,dayTime,showError,drawer} from './runtime.js'
import {I,IB,B,select,choiceDict,header,footer,sheet,empty,submit,spin,modeButton,confirmDialog,link,section,logo} from './ui.js'
import {memories,emptyProfile} from './dialog.js'
import {remember,rememberable,wipeProfile,memoryText} from './state.js'
import {citiesMeta,deep,here} from './catalog.js'
import {tourCard,people} from './home.js'
import {locationCard} from './places.js'
import {historyEntry,tagChoices,cityInput} from './chat.js'
import {summaryCard} from './routes.js'

const sections={places:['Heart','收藏地点'],routes:['Bookmark','收藏路线'],history:['History','对话历史'],featured:['Route','精选路线'],profile:['UserRound','旅行偏好'],privacy:['ShieldCheck','隐私与分享']}
export const portal=()=>!packed&&['/staff','/admin'].includes(location.pathname)
function tabView(name,isFirst=false){
 const [icon,label]=sections[name]
 return B('minetab',I(icon,17)+label,(st.mine===name?'selected ':'')+(isFirst?'primary-tab':''),{key:name})
}
const exploreBtn=B('go','去探索','btn primary',{page:'explore'})
function needLogin(){
 return empty('UserRound','登录后管理旅行偏好',packed?'单文件版为临时访客模式，可回到本机完整版保存画像。':'地点和路线会跟随账号。你可以逐项确认哪些偏好值得保留。',
  packed?'':B('account','登录或注册','btn primary'))
}
function preferenceView(){
 const p=profile()
 if(!p)return needLogin()
 return `<div class="profile-content">
 <h3>小遇怎么记住我</h3>
 <div class="memory-modes">
 ${[['off','关闭','不再读取或新增旅行偏好，已存偏好仍保留。'],['confirm','候选确认','先让我看一眼，确认后再用于今后的推荐。'],['auto','自动记忆','只记录明确表达的稳定喜好。随时可以修改。']].map(([k,label,help])=>B('remembermode',
 I(p.mode===k?'CircleCheck':'CircleDot',19)+'<span><b>'+label+'</b><small>'+((k==='auto'&&!st.autoMemory)?'平台暂未开启自动记忆。':help)+'</small></span>',
 'option '+(p.mode===k?'checked':''),{mode:k},'',k==='auto'&&!st.autoMemory)).join('')}
 </div>
 ${p.mode!=='off'&&Object.keys(p.pending).length?
 `<div class="memory-group candidates"><h3>等你确认</h3>
 ${Object.entries(p.pending).map(([k,v])=>`<div class="preference-row"><span>${memories[k]}</span><b>${esc(memoryText(v))}</b>
 <div>${B('confirmmemory','记住','btn small primary',{key:k})}${B('rejectmemory','不记','btn small',{key:k})}</div></div>`).join('')}</div>`:''}
 <div class="memory-group"><div class="row between"><h3>我的旅行偏好</h3>
 ${B('wipeprofile','清空全部','inline danger')}</div>
 ${Object.keys(rememberable).map(key=>{
  const value=p.fields[key]
  return `<div class="preference-row"><span>${esc(memories[key])}</span>
  <b>${esc(value?memoryText(value):p.blocked.includes(key)?'暂不记忆':'未设置')}</b>
  <div>${p.mode!=='off'?IB('setmemory',value?'PenLine':'Plus','设置'+memories[key],{key}):''}
  ${value?IB('deletememory','Trash2','删除'+memories[key],{key}):''}</div></div>`
 }).join('')}
 <p class="fine">直接说“请记住我喜欢逛博物馆”，或者点上面的编辑按钮。已删除的喜好不会自动恢复。精确位置和敏感原文不进入这份摘要。</p></div></div>`
}
function privacyView(){
 const denied=st.lib.profile.deniedAreas
 return `<div class="stack privacy-panels">
 <div class="memory-group">
 <div class="row between"><h3>账号与数据</h3>${modeButton()}</div>
 <p>${st.user?'本机账号只同步到使用同一服务登录的窗口。可分别删除对话、收藏和已记住的偏好。':'对话与收藏只保留在当前页面，刷新、退出或切换身份时将清空。'}</p>
 <div class="row wrap-row">${B('privacy','查看数据说明','inline')}${B('logout',st.user?'退出登录':'结束临时会话','btn small')}</div></div>
 <div class="memory-group">
 <h3>我分享的路线</h3>
 ${st.shares.length?st.shares.map(x=>`<div class="preference-row">
 <b>${esc([...new Set(x.value.days.map(d=>d.city))].join(' · '))} · ${x.value.days.length} 天<small>${dayTime(x.created*1000)}</small></b>
 <div>${B('linkview','查看链接','inline',{id:x.id})+B('unshare','撤销','inline danger',{id:x.id})}</div></div>`).join(''):
 '<p>暂无分享。已登录后可在行程里预览并创建本机链接，或直接导出图片。</p>'}</div>
 <div class="memory-group"><h3>文旅咨询提示</h3>
 <p>每次外发都要单独确认。已关闭主动提示的地区仍可从地点详情手动咨询。</p>
 ${denied.length?denied.map(v=>`<div class="row between"><span>${esc(v)}</span>${B('restorearea','恢复提示','inline',{value:v})}</div>`).join(''):'<small>尚未关闭任何地区的提示</small>'}
 </div>
 ${!packed&&st.user?`<div class="memory-group"><h3>机构服务</h3><p>如需代表文旅机构提供地区咨询，可申请审核或进入机构工作台。</p>
 <div class="row wrap-row"><a href="/staff" class="inline">机构工作台 ${I('ArrowRight',15)}</a>${st.user.admin?'<a class="inline" href="/admin">平台管理</a>':''}</div></div>`:''}
 </div>`
}
function pageContent(){
 if(st.mine==='history')return st.chats.length?'<div class="history-list">'+st.chats.map(s=>historyEntry(s,true)).join('')+'</div>':empty('MessagesSquare','还没有对话','想好去哪儿了，或者还没想好，都可以聊聊。',B('newchat','新对话','btn primary'))
 if(st.mine==='profile')return preferenceView()
 if(st.mine==='privacy')return privacyView()
 if(st.mine==='featured')return '<div class="grid-three">'+deep.map(c=>tourCard(c)).join('')+'</div>'
 if(st.mine==='routes')return st.lib.copies.length?'<div class="grid-three copies">'+st.lib.copies.map(o=>summaryCard(o.plan,'',false,o.id)).join('')+'</div>':empty('Bookmark','还没有收藏路线','在行程里按下收藏，会留下当时的路线副本。',B('minetab','看精选路线','btn primary',{key:'featured'}))
 return st.lib.bookmarks.length?'<div class="place-grid">'+st.lib.bookmarks.map(id=>locationCard(here(id))).join('')+'</div>':empty('Heart','给喜欢的地方留个记号','点击照片上的爱心，就能在这里找到它。',exploreBtn)
}
views.mine=()=>`${header()}<main class="wrap mine">
 <div class="heading row between"><div><h1>我的旅行</h1><p class="fine">${st.user?esc(st.user.name)+' · 已收藏 '+st.lib.bookmarks.length+' 处地点和 '+st.lib.copies.length+' 份路线':'临时访客 · 这些内容只保留在当前页面'}</p></div>
 ${st.user?B('account',I('UserRound',16)+'账号','btn'):packed?'':B('account','登录或注册','btn primary')}</div>
 <nav class="mine-tabs" data-scroll="mine-tabs">${Object.keys(sections).map((k,i)=>tabView(k,i===0)).join('')}</nav>
 <div class="mine-content">${pageContent()}</div>
 </main>${footer()}`

actions.minetab=({key})=>{st.mine=key;paint()}
actions.account=()=>{
 if(!st.user&&!packed){
  if(!st.server)return toast('暂时未连接本机服务。')
  open('auth',{mode:'login'})
 }else open('account')
}
dialogs.account=()=>sheet(st.user?.name||'临时访客',`<div class="stack">
 <p class="fine">${st.user?'已登录本机行遇。切换账号后会清空当前页面的临时草稿。':'浏览与对话可以直接使用，本页面关闭后临时内容消失。'}</p>
 ${B('myprofile',I('Luggage',17)+'我的旅行','btn soft')}
 ${st.user?B('memoryview',I('Bookmark',17)+'旅行偏好','btn'):''}
 ${B('privacy',I('ShieldCheck',17)+'数据与隐私','btn')}
 ${B('logout',I('LogOut',17)+(st.user?'退出登录':'清除临时内容'),'btn')}
 </div>`,'','CircleUserRound')
actions.myprofile=()=>{st.mine='places';navigate('mine')}
dialogs.auth=d=>{
 const create=d.mode==='register'
 return sheet(create?'创建本机账号':'欢迎回到行遇',`<form class="stack" data-form="account">
 <p class="fine">${create?'一个账号就能管理对话、收藏和旅行偏好。':'用本机账号继续你的旅行。'}</p>
 ${st.chats.length||st.lib.bookmarks.length||st.lib.copies.length?'<p class="callout warn">登录或注册将结束当前临时会话。访客的路线与对话不会转入账号，有需要请先导出。</p>':''}
 <label>用户名<input type="text" name="name" autofocus autocomplete="username" required minlength="2" maxlength="24" placeholder="2 至 24 个字符" value="${esc(d.name||'')}"></label>
 <label>密码<input name="password" type="password" minlength="8" maxlength="128" required placeholder="至少 8 位" autocomplete="${create?'new-password':'current-password'}"></label>
 ${create?'<label>再次输入密码<input type="password" name="confirm" required minlength="8" maxlength="128" autocomplete="new-password"></label>':''}
 ${d.error?'<p class="callout warn">'+esc(d.error)+'</p>':''}
 ${submit(create?'注册并登录':'登录')}
 ${B('authmode',create?'已有账号，去登录':'还没有账号？立即注册','inline',{mode:create?'login':'register'})}</form>`,'','UserRound')
}
actions.authmode=({mode})=>replace('auth',{mode})
forms.account=async({name,password,confirm})=>{
 const d=top()
 if(d.mode==='register'&&confirm!==password){toast('两次输入的密码不一致。');return}
 d.name=name.trim();d.error=''
 try{
  const info=await api('/auth/'+d.mode,'POST',{name:d.name,password})
  const prev=st.page
  initState(info);announceAccount()
  if(portal()){location.reload();return}
  navigate(['home','mine','explore'].includes(prev)?prev:'mine',{replace:true})
  toast('已登录 '+st.user.name)
 }catch(e){if(d===top()){d.error=e.message;paint({onlyLayer:true})}}
}
actions.logout=()=>confirmDialog(st.user?'退出登录？':'结束本次临时会话？',st.user?'账号记录仍保留在本机，当前页面的临时草稿会清除。':'访客的对话、草稿、临时收藏和路线都会被清除。','确定',async()=>{
 const info=st.server?await api('/logout','POST',{}):{}
 initState(info);announceAccount()
 if(portal())location.reload()
 else navigate('home',{replace:true})
})
async function updateProfile(fn,n=0){
 await library(lib=>fn(lib.profile,lib))
 if(n)close(n,true)
 else paint()
}
actions.remembermode=({mode})=>updateProfile(p=>{p.mode=mode})
actions.confirmmemory=({key})=>updateProfile(p=>remember(p,key,p.pending[key]))
actions.rejectmemory=({key})=>updateProfile(p=>{
 delete p.pending[key]
 if(!p.fields[key])remember(p,key,null)
 else if(!p.locked.includes(key))p.locked.push(key)
})
actions.deletememory=({key})=>confirmDialog('删除“'+memories[key]+'”？','删除后，小遇不会自动记回这一项。','删除',()=>updateProfile(p=>remember(p,key,null)),{danger:true})
actions.wipeprofile=()=>confirmDialog('清空旅行偏好？','已记住和未确认的偏好会全部删除，对话和收藏仍保留。','清空',()=>updateProfile((p,lib)=>{lib.profile=wipeProfile(p)}),{danger:true})
actions.restorearea=({value})=>updateProfile(p=>{p.deniedAreas=p.deniedAreas.filter(x=>x!==value)})
actions.setmemory=({key})=>open('setmemory',{field:key})
dialogs.setmemory=d=>{
 const k=d.field,value=profile().fields[k]
 return sheet(memories[k],`<form data-form="remember" class="stack">
 ${k==='tags'?tagChoices(value):k==='city'?cityInput(value):select('value',choiceDict(rememberable[k]),value)}
 <p class="fine">手动修改的偏好会保留，直到你亲自修改或撤回。</p>
 ${submit('记住这项偏好')}</form>`)
}
forms.remember=async(data,form)=>{
 const k=top().field
 const v=k==='tags'?new FormData(form).getAll('tags'):k==='city'?data.city.trim().replace(/市$/,''):data.value
 if(!v?.length)throw Error('请先选一项。')
 await updateProfile(p=>{if(!remember(p,k,v))throw Error('请使用列表中的选项。')},1)
}
