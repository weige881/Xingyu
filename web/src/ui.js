import {st,switchMode,esc,pic,packed,open,close,top,actions,dialogs,modeNames,api,paint,toast,dayTime,isOnline,activeChat} from './runtime.js'
import {photos,safeURL,here,labels,tagsFor,cityOptions,deep} from './catalog.js'
import {icon as I,bird} from './icons.js'
import {span,fmt,transportNames} from './planner.js'
import {factsTitle} from './dialog.js'
export {I,bird}
export const attrs=(d={})=>Object.entries(d).filter(([,v])=>v!=null).map(([k,v])=>'data-'+k+'="'+esc(v)+'"').join(' ')
export function B(act,body,cls='',params={},title='',disabled=false){
 return `<button type="button" data-a="${act}" class="${cls}" ${attrs(params)} ${title?'aria-label="'+esc(title)+'" title="'+esc(title)+'"':''} ${disabled?'disabled':''}>${body}</button>`
}
export const IB=(act,name,title,params={},cls='',size=18)=>B(act,I(name,size),'ib '+cls,params,title)
export const submit=(label,cls='primary')=>`<button type="submit" class="btn ${cls}">${label}</button>`
export const spin=(txt='正在加载')=>`<div class="spinbox" role="status"><i class="spin"></i>${esc(txt)}</div>`
export const logo=(big=false)=>B('go',bird(big?43:36)+'<span>行遇</span>','logo '+(big?'large':''),{page:'home'},'行遇首页')
export const badge=()=>`<span class="badgeBot">${bird(22)}</span>`
export const link=(url,label,cls='text-link')=>safeURL(url)?`<a href="${esc(safeURL(url))}" class="${cls}" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer" target="_blank">${esc(label)}${I('ArrowUpRight',14)}</a>`:esc(label)
export const empty=(name,txt,hint='',more='')=>`<div class="empty"><span>${I(name,27)}</span><h3>${esc(txt)}</h3>${hint?'<p>'+esc(hint)+'</p>':''}${more}</div>`
export const submitLine=(name,placeholder,value='',maxlength=80)=>`<input name="${name}" placeholder="${esc(placeholder)}" value="${esc(value)}" maxlength="${maxlength}" autocomplete="off">`
export const select=(name,opts,value='',optsLabel='')=>`<select name="${name}" ${optsLabel?'aria-label="'+esc(optsLabel)+'"':''}>${Object.entries(opts).map(([k,v])=>`<option value="${esc(k)}" ${String(value)===k?'selected':''}>${esc(v)}</option>`).join('')}</select>`
export const choiceDict=a=>Object.fromEntries(a.map(k=>[k,k]))
export function sheet(title,body='',footer='',icon='',special=''){
 return `<header class="sheet-h">${icon?I(icon,21):''}<h2>${esc(title)}</h2>${special}${IB('close','X','关闭',{},'quiet',21)}</header>
 <div class="sheet-body" data-scroll="layer">${body}</div>${footer?'<footer class="sheet-f">'+footer+'</footer>':''}`
}
export const section=(title,more='')=>`<div class="row between section-heading"><h2>${esc(title)}</h2>${more}</div>`
export function photograph(photo,alt='',cls='',priority=false){
 const valid=photo&&photos[photo]
 return `<span class="photograph ${cls} ${valid?'':'no-photo'}">
 ${valid?`<img src="${pic(photo)}" alt="${esc(alt)}" decoding="async" ${priority?'loading="eager" fetchpriority="high"':'loading="lazy"'}>`:''}
 <span class="sketch"><svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="300" height="130" fill="#d4e9ec"/><circle fill="#f9d28c" cx="201" cy="46" r="22"/><path fill="#aed5d4" d="M0 45 60 67 104 32 200 88 250 41 300 67V130H0Z"/><path fill="#6cb0aa" d="M0 77 45 58 145 101 240 78 300 44V130H0Z"/><path fill="#3b8279" d="M0 60Q60 88 160 112Q242 94 300 83V130H0Z"/><path fill="#c4e5df" d="M0 110 Q155 99 300 110L300 130H0Z"/><path fill="none" stroke="#fff" stroke-width="1.5" d="M105 116h36m42 4h22m-47-7h20"/></svg>
 <small>${valid?'图片暂未加载':'风景示意'}</small></span></span>`
}
export function creditBlock(name){
 const p=photos[name]
 if(!p)return ''
 return `<div class="credit"><strong>${esc(p.title)}</strong><div>摄影 · ${esc(p.artist)}</div><div>${link(p.source,'Wikimedia Commons')} · ${link(p.terms,p.license)}</div><small>页面使用缩放、裁切和转码后的版本，沿用原图许可。</small></div>`
}
export const credit=name=>photos[name]?IB('credit','Camera','摄影与授权',{name},'credit-button',15):''
export const heart=(p,cls='')=>{
 const yes=st.lib.bookmarks.includes(p.id)
 return IB('heart','Heart',(yes?'取消收藏':'收藏')+p.name,{id:p.id},'heart '+cls+(yes?' on':''),19)
}
export const cityBadge=p=>`<span class="location">${I('MapPin',14)}${esc(p.city)} · ${esc(p.district||'城市范围')}</span>`
export const pills=(p,n=3)=>`<div class="tags">${tagsFor(p).slice(0,n).map(t=>'<span>'+esc(t)+'</span>').join('')}</div>`
export const count=(value,unit)=>value==null?'待核实':esc(value)+unit
export const cardTime=p=>`<span>${I('Clock3',14)}建议 ${span(p.stay)}</span>`
export function factsDisplay(k,v){
 if(k==='tags'||k==='blockTags')return (v||[]).map(x=>labels[x]||x).join('、')
 if(k==='budget')return v+' 元'
 if(k==='days')return v+' 天'
 if(k==='start'||k==='finishBy')return fmt(v)
 if(k==='move')return transportNames[v]
 if(k==='radius')return v+' 公里'
 if(k==='walkLimit'||k==='limitMinutes')return v+' 分钟'
 return v
}
export const chips=facts=>Object.entries(facts).filter(([k])=>Object.hasOwn(factsTitle,k)).map(([k,v])=>`<span>${esc(factsTitle[k])} · ${esc(factsDisplay(k,v))}</span>`).join('')
export function modeButton(cls=''){
 const online=isOnline()
 return B('mode',I(online?'Globe2':st.mode==='demo'?'Play':'Laptop',16)+'<span>'+esc(packed?'离线':modeNames[st.mode])+'</span>'+I('ChevronDown',13),'mode-btn '+cls,{},'切换运行模式')
}
export const avatar=()=>B('account',st.user?'<span class="initial">'+esc(st.user.name.slice(0,1))+'</span>':I('CircleUserRound',21)+'<span class="account-caption">'+(packed?'访客':'登录')+'</span>','account '+(st.user?'signed':''),{},st.user?'个人账号':packed?'访客资料':'登录或注册')
export function header(hero=false){
 const tab=(page,txt)=>B('go',txt,'nav-item'+((page===st.page)?' chosen':''),{page})
 return `<header class="topbar ${hero?'over':''}"><div class="bar-inner">${logo(hero)}
 <nav>${tab('home','首页')}${tab('explore','探索')}${tab('mine','我的旅行')}</nav>
 <div class="bar-actions">${st.chats.length?IB('recent','MessagesSquare','返回对话',{},'history-btn',20):''}${modeButton()}${avatar()}</div></div></header>`
}
export function footer(){
 return `<footer class="footer"><span>行遇 · 让旅行轻松一点</span><div>${B('mode',(packed?'离线':modeNames[st.mode])+'模式')}${B('privacy','数据与隐私')}${B('credits','图片与地图来源')}</div></footer>`
}
export function confirmDialog(title,text,yes,callback,options={}){
 return open('confirm',{title,text,yes,callback,...options})
}
dialogs.confirm=d=>sheet(d.title,`<p class="intro">${esc(d.text)}</p>${d.extra||''}`,B('close',d.no||'取消','btn subtle')+B('confirm',esc(d.yes),'btn '+(d.danger?'danger':'primary')))
actions.confirm=async()=>{const d=top();if(d.pending)return;d.pending=true
 try{const res=await d.callback();if(d===top()&&res!==false)close(1,true)}finally{d.pending=false}}
dialogs.conflict=d=>sheet('内容已更新','<p class="intro">'+esc(d.text)+'</p>',B('close','稍后','btn')+B('reload','读取最新内容','btn primary'),'RefreshCw')
actions.credit=({name})=>open('credit',{name})
dialogs.credit=d=>sheet('摄影与授权',photograph(d.name,photos[d.name]?.title,'inset-image')+creditBlock(d.name),'','Camera')
actions.credits=()=>open('credits',{size:'wide'})
dialogs.credits=()=>sheet('图片与地图来源',`<p class="intro">地点照片展示城市或园区环境，具体入口请以现场为准。地点依据可在详情中逐项查看。</p>
 <h3>区域图与地理资料</h3>
 <p>${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')} · ${link('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')} · ${link('https://openfreemap.org','OpenFreeMap')} · ${link('https://openmaptiles.org/','OpenMapTiles')}</p>
 <p>${link('https://www.wikidata.org/wiki/Wikidata:Licensing','Wikidata · CC0')} 提供部分参考坐标。城市索引 · ${link('https://github.com/modood/Administrative-divisions-of-China','行政区划数据')}。字体 Noto Sans SC 与 Noto Serif SC。图标 ${link('https://lucide.dev/','Lucide')}。</p>
 <h3>旅行摄影 · ${Object.keys(photos).length} 张</h3>
 ${Object.keys(photos).map(name=>'<div class="credit-row">'+photograph(name,photos[name].title)+creditBlock(name)+'</div>').join('')}`)
actions.mode=()=>open('mode')
dialogs.mode=()=>sheet('运行模式',`<div class="option-list">${[
 ['local','Laptop','本地模式','在这台电脑上对话、找去处和排行程，无需外网。'],
 ['online','Globe2','联网模式','允许小遇调用北邮模型，必要时使用智谱备用。可用高德地图和 Tavily 检索。'],
 ['demo','Play','固定演示','使用本地数据、固定对话策略与模拟机构，不计入正式统计。']
 ].map(([id,i,title,text])=>{
 const disabled=id==='online'&&!st.server
 return B('choosemode',I(i,22)+'<span><b>'+title+'</b><small>'+text+(disabled?' 需要在本机完整版中开启。':'')+'</small></span>'+(st.mode===id?I('CircleCheck',19):''),'option '+(st.mode===id?'checked':''),{id},'',disabled)
 }).join('')}</div><p class="fine">联网对话会提供本轮文字、上一轮联网回复的简短语境、当前城市和必要意图。地图会使用所选地点并加载高德网页组件，组件会向高德提供常规浏览器与设备信息。检索只提供地点和问题类别。切换模式不会重发之前的对话。文旅机构每次都要单独确认。</p>`,'','Globe2')
actions.choosemode=async({id})=>{
 if(st.mode===id){close();return}
 if(st.server)await api('/mode','PUT',{mode:id})
 switchMode(id)
 close(1,true);toast('已切换到'+modeNames[id]+'模式')
}
actions.privacy=()=>open('privacy')
dialogs.privacy=()=>sheet('数据与隐私',`<div class="article">
 <h3>临时会话</h3><p>访客的对话、地点收藏和行程保存在当前页面，刷新或关闭页面就会消失。登录后仅保存该账号下新建的记录，访客内容不会自动转入。</p>
 <h3>个人记忆</h3><p>可在「我的旅行」中选择关闭、候选确认或自动记忆，随时撤回。只记录你选择的出行偏好。定位坐标、个人地址与聊天原文不进入长期偏好。</p>
 <h3>外部服务</h3><p>本地与固定演示模式不会自动向外部发起请求。主动点开来源与导航链接会访问对应网站。联网时请避免输入证件号、家庭住址等隐私。外部服务按其规则处理所收内容。</p>
 <h3>停止与删除</h3><p>已登录用户可在会话列表和个人页逐项删除内容。分享链接可以撤销。服务用量只记请求类型、耗时、计数和结果状态等运行信息。</p></div>`,'','ShieldCheck')
