import {st,views,dialogs,actions,forms,esc,open,close,replace,drawer,top,api,paint,navigate,isOnline,packed,toast,$,$$,library,activeChat,save,showError} from './runtime.js'
import {I,IB,B,header,footer,section,photograph,credit,creditBlock,cardTime,cityBadge,pills,sheet,empty,spin,select,submit,choiceDict,link,heart} from './ui.js'
import {themes,here,db,matchPlaces,findCities,searchPlaces,referenceView,cityOptions,labels,deep,installed,addLive,destination,locate,km,tagsFor,normal,photos} from './catalog.js'
import {shortAnswer,resumeShort} from './conversation.js'
import {favorite,forkQuestion} from './state.js'
import {why,span,fmt,rankPlaces} from './planner.js'
import {currentFacts} from './dialog.js'
import {mapPanel} from './map.js'

const filterTags=['','quiet','water','green','street','history','indoor','family','photo','sunset','tea','coffee','food','art','local','landmark']
const firstLook=['bamboo','cottage','bund','westlake','river','wide','shmuseum','yangshuo','tea','tianzifang','forestsh','xi','daci','yuyuan_sh','haitang','xiamen']
const providerName={official:'官方资料',map:'地图信息',advisor:'Tripadvisor',trip:'Trip.com',reference:'公开条目',editorial:'编辑整理'}
export function locationCard(p,{compact=false,facts={},distance=null,selected=false,pin=false,mini=false,force=false}={}){
 if(!p)return ''
 const title=esc(p.name)
 const detail=why(p,facts)
 if(compact||mini){
  return `<article class="place-small ${selected?'focused':''} ${mini?'mini':''}" data-pin="${p.id}">
  ${B(pin?'mark':'place',photograph(p.photo,p.name)+`<span class="small-main"><b>${title}</b>${cityBadge(p)}<small>${esc(mini?p.title:detail)}</small></span>`,'small-act',{id:p.id,target:pin?'explore':'place'})}
  <div class="vertical">${heart(p,'bare')}${IB('place','ChevronRight','查看'+p.name,{id:p.id})}</div></article>`
 }
 return `<article class="place-card ${selected?'focused':''}" data-pin="${p.id}">
 <div class="cover">${B('place',photograph(p.photo,p.name,'',force),'photo-action',{id:p.id},'打开'+p.name+'详情')}${heart(p)}${p.live?'<span class="live-label">高德检索</span>':''}</div>
 <div class="card-body">
 <div class="row between">${cityBadge(p)}${distance!=null?'<span class="distance">直线约 '+distance.toFixed(1)+' km</span>':''}</div>
 <h3>${B('place',title,'title-button',{id:p.id})}</h3>
 <p>${esc(detail)}</p>
 <small class="limit">${I('Info',14)}<span>${esc(p.risk)}</span></small>
 <div class="row between card-bottom"><div class="meta">${cardTime(p)}</div>
 ${B('place','看详情'+I('ChevronRight',15),'inline',{id:p.id})}</div></div></article>`
}
export function sources(p,open=false){
 const scores=p.scores?.scores||[], source=referenceView(p,st.weights)
 return `<details class="sources" ${open?'open':''}><summary>${I('BookOpenText',17)}地点依据与口碑<span>${source.length} 条资料 ${I('ChevronDown',16)}</span></summary>
 <div class="source-list"><p class="fine">地点核对 · ${esc(p.checked)}。现场情况和营业信息可能变化。所建议的体验、停留时间与开销为规划参考。</p>
 ${scores.length?`<div class="scores">${scores.map(r=>`<div><b>${esc(r.score)} <small>/ 5</small></b>${link(r.url,providerName[r.provider]||'平台评分')}<small>${r.count!=null?esc(r.count)+' 条评价 · ':''}采集快照</small></div>`).join('')}</div>
 <p class="fine">评分对象为${esc(p.scores.scope||p.name)}。样本与采集时点不同，保留各平台原值。</p>`:`<p class="fine">${p.surrounding?'周边资料只提供背景，不能代表这里的口碑。':'暂无可核实的独立评分。'}</p>`}
 ${source.map(r=>`<article><div class="row between"><b>${esc(r.label)}</b><span class="tag">${esc(r.relation||providerName[r.provider])}</span></div>
 <p>${esc(r.note)}</p>${link(r.url,'打开原始资料')}</article>`).join('')}
 <p class="fine">资料由平台按用途统一排序。地点编辑建议与点评分开呈现。</p>
 ${creditBlock(p.photo)}</div></details>`
}
export function searchPanel(d,p){
 if(d.loading)return spin('正在查找 '+p.name+' 的近期资料')
 if(d.error)return '<p class="callout warn">'+esc(d.error)+'</p>'
 if(!d.search)return ''
 const {sites,date}=d.search
 return `<div class="source-list"><span class="fine">Tavily · ${esc(date)} 检索，以下为相关网页，信息请以原始公告为准。</span>
 ${sites.length?sites.map(site=>`<article>${link(site.url,site.title||site.domain)}<p class="fine">${esc(site.domain)} ${site.official?' · 政府网站':''}</p></article>`).join(''):'<p>没有返回可用的网页资料。</p>'}</div>`
}
export function placeTools(p,offer=true){
 return `<div class="row wrap-row detail-actions">
 ${B('short',I('MessageCircle',16)+'问问小遇','btn small soft',{id:p.id})}
 ${offer?B('consult',I('Building2',16)+'咨询文旅','btn small',{id:p.id}):''}
 ${B('directions',I('Navigation',16)+'怎么去','btn small',{id:p.id})}
 </div>`
}
dialogs.place=d=>{
 const p=here(d.id)
 if(!p)return sheet('地点详情',empty('MapPin','地点资料已失效'))
 const related=rankPlaces({city:p.city},p,[p.id]).slice(0,3)
 const s=activeChat(),plan=s?.plan
 const canAdd=plan?.days.some(a=>a.city===p.city)&&!plan?.days.some(a=>a.stops.some(x=>x.id===p.id))
 return `<div class="sheet-body place-content" data-scroll="layer">
 <div class="place-photo">
 ${photograph(p.photo,p.name,'',true)}${credit(p.photo)}
 <div class="over-buttons">${IB('close','X','关闭',{},'bright',21)}${heart(p,'bare bright')}</div>
 ${p.photo?IB('photo','Expand','查看大图',{name:p.photo,title:p.name},'expand-photo'):''}</div>
 <div class="place-copy stack">
 <div><div class="row between">${cityBadge(p)}${p.live?'<span class="tag">高德检索</span>':''}</div><h2>${esc(p.name)}</h2>${pills(p,6)}</div>
 <div><h4>${esc(p.title)}</h4><p>${esc(p.detail)}</p></div>
 <div class="quick-facts"><div>${I('Clock3',17)}<span>建议停留<b>${span(p.stay)}</b></span></div>
 <div>${I('Wallet',17)}<span>每人预留<b>${p.budget!=null?p.budget+' 元':'待确认'}</b></span></div>
 <div>${I('Sun',17)}<span>建议游览时段<b>${p.window?fmt(p.window[0])+' – '+fmt(p.window[1]):'待确认'}</b></span></div></div>
 <p class="fine">时段和金额为规划估算，不代表当日开放和票价。</p>
 ${p.tip?'<p>'+esc(p.tip)+'</p>':''}
 <div class="callout warn">${I('Info',16)} ${esc(p.risk)}</div>
 ${placeTools(p)}
 ${sources(p,d.evidence)}
 ${!p.live?`<div>${B('searchweb',I('Search',16)+'查最新开放与预约信息','inline',{id:p.id})}
 ${searchPanel(d,p)}</div>`:''}
 ${mapPanel([p.id],{selected:p.id})}
 <div class="row between"><span class="fine">参考点位可能与实际入口不同</span>${link(destination(p.city,'',p),'用高德打开')}</div>
 ${related.length?`<div><h3>附近还可以去</h3>${related.map(x=>locationCard(x,{mini:true})).join('')}</div>`:''}
 </div></div>
 <footer class="sheet-f">${canAdd?B('addstop',I('Plus',17)+'加入当前行程','btn soft',{id:p.id}):B('short',I('MessageCircle',17)+'问问这里','btn',{id:p.id})}
 ${B('around',I('Route',17)+'围绕这里排半天','btn primary',{id:p.id})}</footer>`
}
dialogs.photo=d=>sheet(d.title,photograph(d.name,d.title,'inset-image',true)+creditBlock(d.name))
Object.assign(actions,{
 place:({id,evidence})=>open('place',{id,size:'wide',label:here(id)?.name,evidence:!!evidence}),
 photo:({name,title})=>open('photo',{name,title,size:'larger'}),
 heart:async({id})=>{
  let liked=false
  await library(lib=>{liked=favorite(lib,id)})
  paint();toast(liked?(st.user?'已收藏到我的旅行':'已临时收藏，刷新后会清空'):'已取消收藏')
 },
 searchweb:async({id})=>{
  const d=top()
  if(!isOnline()){open('mode');return}
  if(d.loading)return
  d.loading=true;d.error='';paint({onlyLayer:true})
  try{d.search=await api('/tools/search','POST',{id,topic:'开放与预约'})}catch(e){d.error=e.message}
  finally{d.loading=false;if(d===top())paint({onlyLayer:true})}
 }
})

function results(){
 const f=st.filter
 const target=f.city
 let all
 if(f.theme!=null)all=themes[f.theme].ids.map(here).filter(p=>p&&(!target||p.city===target))
 else{
  all=searchPlaces(f.q,target,f.tag)
  if(!all.length&&f.q){
   const matched=matchPlaces(f.q,target)
   all=matched.flatMap(x=>x.places).filter(p=>!f.tag||p.tags.includes(f.tag))
  }
 }
 const at=st.devicePos||locate(f.origin,target||'北京')
 if(f.time)all=all.filter(p=>p.stay<=Number(f.time))
 if(f.liveOnly)all=all.filter(p=>p.live&&f.liveOnly.includes(p.id))
 const distance=p=>at&&!p.live?km(at,p.xy):null
 if(f.radius&&at)all=all.filter(p=>distance(p)!=null&&distance(p)<=Number(f.radius))
 if(at)all.sort((a,b)=>(distance(a)??9999)-(distance(b)??9999))
 else if(f.theme==null&&!f.liveOnly){
  const value=p=>firstLook.includes(p.id)?firstLook.indexOf(p.id):p.photo?80:p.live?99:110
  all.sort((a,b)=>value(a)-value(b))
 }
 return {all,at,distance}
}
function filters(){
 const f=st.filter
 return `<div class="filter-head"><div class="explore-tools"><form class="search explore-search" data-form="find">
 ${I('Search',19)}<input type="search" name="q" maxlength="42" autocomplete="off" value="${esc(f.q)}" aria-label="搜索地点" placeholder="搜索城市、街区或地点">
 <button type="submit" class="inline">搜索</button></form>
 ${B('pickcity',I('MapPin',16)+esc(f.city||'全国')+I('ChevronDown',14),'btn',{target:'explore'})}
 ${B('morefilters',I('SlidersHorizontal',16)+'筛选'+(f.time||f.radius?' · 已选':''),'btn '+(f.time||f.radius?'soft':''))}
 <div class="switch-view">${IB('viewmode','LayoutGrid','图片列表',{mode:'photos'},f.map?'':'selected')+IB('viewmode','Map','地图模式',{mode:'map'},f.map?'selected':'')}</div></div>
 <div class="scroll-tags" data-scroll="exp-tags">${filterTags.map(k=>B('filtertag',labels[k]||'全部','chip '+(f.tag===k&&f.theme==null?'active':''),{tag:k})).join('')}</div></div>`
}
views.explore=()=>{
 const f=st.filter
 const {all:found,at,distance}=results()
 const choices=[...new Set(found.map(p=>p.city))]
 const mapCity=choices.includes(f.mapCity)?f.mapCity:choices[0]
 const all=f.map?found.filter(p=>p.city===mapCity):found
 const list=all.slice(0,f.map?Math.min(f.limit,40):f.limit)
 const title=f.theme!=null?themes[f.theme].title:f.city?f.city+' · 探索':'探索目的地'
 const canSearch=f.city&&(!installed.includes(f.city)||f.q||!all.length)
 const picked=list.find(p=>p.id===st.active)
 const more=all.length>list.length&&(!f.map||list.length<40)
 const card=p=>locationCard(p,{compact:f.map,pin:f.map,selected:st.active===p.id,distance:distance(p)})
 return `${header()}<main class="wrap explore">
 <div class="row between heading"><h1>${esc(title)}</h1>${B('newchat',I('MessageCircleMore',19)+'和小遇聊聊','inline')}</div>
 ${filters()}
 ${f.map&&choices.length>1?`<div class="scroll-tags city-strip" data-scroll="mapcities"><b>地图城市</b>${choices.map(c=>B('mapcity',esc(c),'chip '+(c===mapCity?'active':''),{city:c})).join('')}</div>`:''}
 <div class="row between counts"><span class="fine">${all.length?'找到 '+all.length+' 处'+(at?' · 按直线距离排序':''):'暂时没有匹配的地点'}${f.map&&all.length>40?' · 地图最多显示 40 处':''}${f.liveOnly?' · 高德检索':''}</span>
 ${B('resetfilter',I('RotateCcw',14)+'重置筛选','inline')}</div>
 ${canSearch&&list.length?B('onlinefind',I('Globe2',16)+'联网查找更多地点','inline space-b'):''}
 ${f.loading?spin('正在查询高德地点'):''}${f.issue?'<p class="callout warn">'+esc(f.issue)+'</p>':''}
 ${!list.length?empty('Compass',f.city&&!installed.includes(f.city)?f.city+'目前为基础覆盖':'换个关键词试试',f.city&&!installed.includes(f.city)?'这座城市还没有随包收录的地点，联网后可以查询。':'你可以试试更短的地名，或去掉一项筛选。',canSearch?B('onlinefind','联网查询'+esc(f.city)+'地点','btn primary'):B('resetfilter','清除筛选','btn')):
 `<div class="${f.map?'explore-map':'list-wrap'}">
 <div class="${f.map?'explore-list':'place-grid'}" data-scroll="results">
 ${list.map(card).join('')}
 ${more?'<div class="more-line">'+B('moreplaces','查看更多'+I('ChevronDown',16),'btn')+'</div>':''}</div>
 ${f.map?`<div class="map-rail">${mapPanel(list.map(p=>p.id),{target:'explore'})}
 ${picked?locationCard(picked,{mini:true}):'<div class="fine">点一个标记，就能在列表找到对应地点。</div>'}</div>`:''}
 </div>`}
 </main>${footer()}`
}
dialogs.filters=()=>{
 const f=st.filter
 return sheet('筛选地点',`<form class="stack" data-form="refine">
 <label>建议停留时长${select('time',{'':'不限时长',40:'40 分钟内',60:'1 小时内',90:'1 个半小时内',120:'2 小时内'},f.time)}</label>
 <label>从哪里出发${st.devicePos?'<div class="row callout">使用本次临时定位 '+B('clearpos','清除','inline')+'</div>':`<input name="origin" maxlength="42" value="${esc(f.origin)}" placeholder="如北邮西土城校区或紫竹院公园">`}</label>
 ${!st.devicePos?B('locate',I('LocateFixed',16)+'只用一次当前位置','inline'):''}
 <label>直线距离${select('radius',{'':'不限距离',1:'1 公里内',3:'3 公里内',5:'5 公里内',10:'10 公里内',25:'25 公里内'},f.radius)}</label>
 <p class="fine">输入已收录地点或北京地铁站。只在当前页面计算距离，精确坐标不写入账号，不传给文旅机构。在线地点坐标基准不同，不参与本地距离计算。</p>
 ${submit('应用筛选')}</form>`,'','SlidersHorizontal')
}
function resetResults(){
 st.filter.limit=12;st.filter.mapCity='';st.active='';st.filter.issue=''
 st.filter.liveOnly=null;st.filter.searchID=''
}
Object.assign(actions,{
 resetfilter:()=>{Object.assign(st.filter,{city:'',tag:'',q:'',theme:null,time:'',origin:'',radius:'',loading:false})
  st.devicePos=null;resetResults();paint()},
 mapcity:({city})=>{st.filter.mapCity=city;st.active='';paint()},
 viewmode:({mode})=>{st.filter.map=mode==='map';paint()},
 filtertag:({tag})=>{resetResults();st.filter.tag=tag;st.filter.theme=null;paint()},
 moreplaces:()=>{st.filter.limit+=12;paint()},
 morefilters:()=>open('filters'),
 clearpos:()=>{st.devicePos=null;st.filter.origin='';st.filter.radius='';paint()},
 locate:()=>{
  const at=top()
  if(!navigator.geolocation)return toast('当前浏览器不支持定位，可以填写一个地标。')
  navigator.geolocation.getCurrentPosition(g=>{
   if(at!==top())return
   st.devicePos=[g.coords.longitude,g.coords.latitude]
   st.filter.origin=''
   paint({onlyLayer:true});toast('已取得本次位置，仅在本页使用。')
  },()=>{if(at===top())toast('没有取得位置，手写地标也可以。')},{enableHighAccuracy:false,timeout:8000,maximumAge:120000})
 },
 onlinefind:async()=>{
  if(!isOnline()){open('mode');return}
  const f=st.filter
  if(f.loading)return
  const key=f.searchID=crypto.randomUUID()
  const q=f.q||({quiet:'公园',green:'公园',water:'河畔公园',tea:'茶馆',coffee:'咖啡馆',landmark:'风景名胜',indoor:'博物馆',history:'历史建筑',street:'步行街',food:'小吃街'})[f.tag]||'公园'
  f.loading=true;f.issue='';paint()
  try{
   const {places}=await api('/tools/places','POST',{city:f.city,q})
   if(f.searchID!==key||!isOnline())return
   addLive(places)
   f.liveOnly=places.map(p=>p.id);f.tag='';f.q='';f.theme=null
   if(!places.length)f.issue='高德没有找到匹配的地点。建议尝试其他关键词。'
  }catch(e){if(f.searchID===key)f.issue=e.message}
  finally{f.loading=false;if(st.page==='explore')paint()}
 }
})
forms.find=({q})=>{
 const f=st.filter,oldCity=f.city
 resetResults()
 const hits=findCities(q)
 if(hits.length===1){
  f.city=hits[0]
  if(q===hits[0]||q===hits[0]+'市')q=''
  else if(q.startsWith(hits[0])&&!matchPlaces(q).length)q=q.slice(hits[0].length).replace(/^(市|的)/,'')
 }
 const named=matchPlaces(q).flatMap(g=>g.places)
 if(named.length===1)f.city=named[0].city
 if(f.city!==oldCity){f.origin='';f.radius='';st.devicePos=null}
 f.q=q.trim();f.theme=null
 if(f.q)f.tag=''
 paint()
}
forms.refine=({time,radius,origin})=>{
 const f=st.filter
 const p=(origin||'').trim()
 if(p||radius){
  const city=matchPlaces(p,f.city)[0]?.places?.[0]?.city||findCities(p)[0]||f.city||'北京'
  if(!st.devicePos&&!locate(p,city))return toast('暂时认不出这个起点。试试收录过的公园或地铁站。')
  if(!st.devicePos)f.city=city
 }
 Object.assign(f,{time,radius,origin:p})
 resetResults();close(1,true)
}

actions.short=({id})=>{
 const d=open('short',{id,controller:new AbortController(),q:'',label:'地点短咨询'})
 d.onClose=()=>d.controller.abort()
}
dialogs.short=d=>{
 const p=here(d.id)
 return sheet('问问这里',`<div class="stack">
 <div class="short-place">${photograph(p.photo,p.name)}<div><h3>${esc(p.name)}</h3>${cityBadge(p)}</div></div>
 <p class="fine">只带这处地点和这一问。关闭后回到原处，主对话和行程都不变。</p>
 <form class="stack" data-form="short">
 <textarea name="q" rows="3" maxlength="360" aria-label="短咨询" data-enter required placeholder="例如，这里适合安静地坐一会儿吗？">${esc(d.q)}</textarea>
 <div class="row wrap-row between">${B('consult',I('Building2',16)+'问当地文旅','btn',{id:p.id})}${submit(I('MessageCircle',16)+'问小遇')}</div>
 </form>
 ${d.loading?spin('小遇正在看这里的资料'):''}
 ${d.result?`<div class="callout"><b>${esc(d.result.origin||'小遇')}</b><p>${esc(d.result.reply)}</p>${d.result.issue?'<p class="fine">'+esc(d.result.issue)+'</p>':''}</div>`:''}
 </div>`,d.result?B('resumequestion','继续聊'+I('ArrowRight',17),'btn primary'):'','MessageCircle')
}
forms.short=async({q})=>{
 const d=top()
 if(!q.trim()||d.loading)return
 d.q=q.trim();d.question=d.q;d.loading=true;d.result=null
 paint({onlyLayer:true})
 const controller=d.controller
 try{
  const res=await shortAnswer(here(d.id),d.q,controller.signal)
  if(drawer(d)&&!controller.signal.aborted)d.result=res
 }catch(e){if(!controller.signal.aborted)throw e}
 finally{if(controller===d.controller){d.loading=false;if(top()===d)paint({onlyLayer:true})}}
}
actions.resumequestion=()=>{
 const d=top(),p=here(d.id)
 if(!d.result)return
 open('reviewshort',{snapshot:forkQuestion(p,d.question,d.result.reply),id:d.id})
}
dialogs.reviewshort=d=>sheet('带着这段对话继续',`<div class="stack">
 <p class="intro">将新建一个会话，原来的对话继续保留。</p>
 <div class="callout"><b>${esc(d.snapshot.city)} · ${esc(d.snapshot.place)}</b>
 <p>${esc(d.snapshot.question)}</p><p>${esc(d.snapshot.reply)}</p></div></div>`,B('close','返回','btn')+B('createshort','确认新建会话','btn primary'))
actions.createshort=async()=>{
 const d=top()
 if(d.submitting)return
 d.submitting=true
 const s=resumeShort(d.snapshot,here(d.id))
 try{await save(s);if(drawer(d))navigate('chat',{id:s.id,bottom:true})}
 finally{d.submitting=false}
}
document.addEventListener('input',e=>{
 const d=top()
 if(d?.type==='short'&&e.target.name==='q')d.q=e.target.value
})
