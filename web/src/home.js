import {st,actions,dialogs,forms,views,$,esc,open,close,paint,top,navigate,dayTime,toast} from './runtime.js'
import {heroes,prompts,themes,here,deep,citiesMeta,cityOptions,installed} from './catalog.js'
import {I,header,footer,B,IB,submit,sheet,photograph,select,choiceDict,section,credit,heart,empty} from './ui.js'
import {dateAdd} from './planner.js'
export const people=['独自','两人','朋友','家人','亲子','长辈']
export function composer(key='home'){
 const home=key==='home',p=st.picks,draft=st.drafts[key]||''
 const loading=Boolean(st.requests[key])
 return `<form class="composer ${home?'first':'follow'}" data-form="composer" data-key="${esc(key)}">
 <textarea maxlength="1300" rows="${home?2:1}" name="text" data-draft="${esc(key)}" data-enter aria-label="${home?'告诉小遇你的想法':'继续对话'}" placeholder="${home?'说说你现在的心情，或想去的地方…':'再和小遇说点什么…'}">${esc(draft)}</textarea>
 <div class="composer-row"><div class="filters-row">${home?
 B('pickcity',I('MapPin',17)+esc(p.city||'目的地')+I('ChevronDown',14),'picker '+(p.city?'filled':''),{target:'home'})+
 B('pickdate',I('CalendarDays',17)+esc(p.date?p.date.slice(5).replace('-','月')+'日':'出发日期')+I('ChevronDown',14),'picker '+(p.date?'filled':''))+
 B('pickpeople',I('UsersRound',17)+esc(p.company||'同行人')+I('ChevronDown',14),'picker '+(p.company?'filled':'')):
 B('ideas',I('SlidersHorizontal',16)+'我的想法','picker')+B('prompt',I('Image',16)+'看照片','picker',{text:'只想看看这里的照片'})}</div>
 ${loading?B('stop',I('CirclePause',22),'send',{id:key},'停止生成'):`<button type="submit" class="send" aria-label="发送" title="发送">${I('ArrowUp',26)}</button>`}
 </div></form>`
}
export function tourCard(city,compact=false){
 const c=citiesMeta[city]
 return `<article class="tour ${compact?'compact':''}">
 ${B('tour',photograph(c.cover,city)+'<span class="touroverlay"><span>'+I('Route',15)+c.ids.length+' 站 · 半日</span></span>','tour-photo',{city},'查看'+city+'精选行程')}
 <div><h3>${B('tour',city+' · '+c.feature.split(' · ')[1],'title-button',{city})}</h3>
 <p>${esc(c.story)}</p><div class="row between"><span class="meta">${I('MapPin',15)}${esc(c.feature.split(' · ')[0])}</span>${B('tour','查看路线'+I('ArrowRight',16),'inline',{city})}</div></div></article>`
}
export function feature(p){
 return `<article class="feature">${B('place',photograph(p.photo,p.name)+`<span class="feature-info"><span>${I('MapPin',14)}${esc(p.city)}</span><strong>${esc(p.name)}</strong></span>`,'photo-action',{id:p.id},p.name)}${heart(p)}</article>`
}
const themeIcons=['Waves','Utensils','Leaf','Landmark','Moon','UsersRound']
views.home=()=>{
 const h=heroes[st.hero]
 return `<main class="home"><section class="hero" aria-label="从一句话开始">
 ${photograph(h.pic,h.label,'hero-photo',true)}
 <div class="shade"></div>${header(true)}
 <div class="hero-center"><div class="greeting">
 <h1>今天，想怎么过？</h1>
 <p>和小遇聊聊，找到适合此刻的旅行</p></div>
 ${composer()}
 <div class="starter">${prompts.map((t,i)=>B('prompt',I(['Waves','Coffee','Landmark'][i],16)+esc(t),'idea',{text:t})).join('')}</div>
 </div>
 <div class="hero-end"><div class="location-caption">${B('place',I('MapPin',16)+h.label,'',{id:h.id})}${credit(h.pic)}</div>
 <div class="carousel">${IB('hero','ChevronLeft','上一张风景',{step:-1},'glass',18)}
 <div class="slide-dots">${heroes.map((_,k)=>B('hero','<i></i>',k===st.hero?'active':'',{index:k},'第 '+(k+1)+' 张风景')).join('')}</div>
 ${IB('hero','ChevronRight','下一张风景',{step:1},'glass',18)}</div></div>
 </section>
 <div class="wrap home-content">
 <section class="themes">${section('找点旅行灵感',B('go','全部探索'+I('ArrowRight',17),'inline',{page:'explore'}))}
 <div class="grid-four">${themes.slice(0,4).map((t,i)=>B('theme',photograph(t.pic,t.title,'',true)+`<span class="theme-glyph">${I(themeIcons[i],20)}</span><span class="theme-text"><strong>${esc(t.title)}</strong><small>${esc(t.description)}</small></span>${I('ArrowUpRight',21,'tir')}`,'theme-card',{index:i})).join('')}</div>
 </section>
 <section>${section('挑一条路，慢慢逛',B('tourmore','更多行程'+I('ArrowRight',17),'inline'))}<div class="grid-three">${deep.map(c=>tourCard(c)).join('')}</div></section>
 <section>${section('那些值得停一停的地方',B('fresh','换一组'+I('RefreshCw',16),'inline'))}<div class="grid-four">${[['river','cottage','bridge_sh','xiamen'],['west','yuyuan_sh','daligu','qingdao_bay'],['bamboo','tea','pagoda','forestsh']][st.fresh||0].map(i=>feature(here(i))).join('')}</div></section>
 </div>${footer()}</main>`
}
Object.assign(actions,{
 hero:({step,index})=>{st.hero=index!=null?Number(index):(st.hero+Number(step)+heroes.length)%heroes.length;paint()},
 fresh:()=>{st.fresh=((st.fresh||0)+1)%3;paint()},
 theme:({index})=>{
  Object.assign(st.filter,{city:'',q:'',tag:'',time:'',radius:'',theme:Number(index),map:false,limit:12,liveOnly:null,issue:'',searchID:''})
  navigate('explore',{reset:true})
 },
 tourmore:()=>{st.mine='featured';navigate('mine',{reset:true})},
 pickcity:({target})=>open('city',{target}),
 pickpeople:()=>open('people'),
 pickdate:()=>open('date'),
 choosecity:({city})=>{
  const {target,selectCity}=top()
  if(selectCity){close();selectCity(city);return}
  if(target==='home')st.picks.city=city
  else{Object.assign(st.filter,{city,theme:null,q:'',origin:'',radius:'',limit:12,liveOnly:null,searchID:'',issue:''});st.active='';st.devicePos=null}
  close(1,true)
 },
 choosepeople:({value})=>{st.picks.company=value;close(1,true)},
 choosedate:({value})=>{st.picks.date=value;close(1,true)}
})
dialogs.people=()=>sheet('这次和谁一起去？',`<div class="chipbox">${[...people,''].map(v=>B('choosepeople',v||'暂时不选','chip '+((st.picks.company||'')===v?'active':''),{value:v})).join('')}</div>`,'','UsersRound')
dialogs.date=()=>sheet('什么时候出发？',`<form class="stack" data-form="date"><input type="date" aria-label="出发日期" name="date" value="${esc(st.picks.date||dateAdd(''))}"><div class="row">${B('choosedate','明天','chip',{value:dateAdd('',1)})}${B('choosedate','暂时不选','chip',{value:''})}</div>${submit('确定日期')}</form>`,'','CalendarDays')
forms.date=({date})=>{st.picks.date=date;close(1,true)}
function cityResults(q){
 const names=cityOptions(q)
 if(!names.length)return empty('MapPin','暂时没有匹配的城市','试试城市简称或所在省份')
 const group=(label,list,cls='')=>list.length?`<section class="city-group ${cls}"><div class="city-label">${esc(label)}<span>${list.length}</span></div><div class="cities">${list.map(city=>B('choosecity',esc(city),deep.includes(city)?'featured-city':'',{city})).join('')}</div></section>`:''
 const other=names.filter(n=>!installed.includes(n))
 const online=st.server&&st.mode!=='demo'&&st.caps.amap
 const search=group(online?'需联网查询':'需联网版查询',other)
 return group('精选城市 · 可离线',names.filter(n=>deep.includes(n)),'city-top')+
  group('有离线地点',names.filter(n=>installed.includes(n)&&!deep.includes(n)))+
  (other.length>20?`<details class="city-more"><summary>更多城市 · ${other.length} 座</summary>${search}</details>`:search)
}
dialogs.city=d=>sheet('选择目的地',`<div class="stack"><label class="search"><span>${I('Search',18)}</span><input id="cityQuery" autocomplete="off" autofocus aria-label="搜索城市或省份" placeholder="搜索城市或省份" maxlength="25" value="${esc(d.q||'')}"></label>
 <div class="row between"><span class="fine">${installed.length} 座城市可离线探索</span>${B('choosecity','不限城市','inline',{city:''})}</div>
 <div id="cityOptions" aria-live="polite">${cityResults(d.q||'')}</div></div>`)
document.addEventListener('input',e=>{
 if(e.target.id==='cityQuery'){
  const q=e.target.value.trim()
  top().q=q;$('#cityOptions').innerHTML=cityResults(q)
 }
})
