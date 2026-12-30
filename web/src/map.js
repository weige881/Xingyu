import {st,esc,asset,packed,api,isOnline,afters,actions,dialogs,$$,$,paint,toast,open,top,listeners} from './runtime.js'
import {maps,here,km} from './catalog.js'
import {I,IB,B,sheet} from './ui.js'
export const point=p=>({id:p.id,...(p.live?{xy:p.xy}:{})})
const mounted=new Map()
export function mapPanel(ids,opts={}){
 if(!ids?.length)return ''
 const selected=opts.selected||st.active||''
 const data=ids.filter(id=>here(id)).join(',')
 const online=st.onlineMap&&isOnline()&&st.caps.jsmap
 const controls=IB('zoom','Plus','放大地图',{delta:1})+IB('zoom','Minus','缩小地图',{delta:-1})+IB('zoom','LocateFixed','显示全部站点',{delta:0})
 return `<div class="mapbox ${opts.big?'large-map':''}" data-ids="${esc(data)}" data-route="${opts.route?'1':''}" data-selected="${esc(selected)}" data-target="${opts.target||'place'}" data-active-map="${online?1:0}">
 <div class="map-canvas" aria-label="地点地图"></div><div class="map-buttons">${controls}</div>
 <div class="map-tools">${isOnline()&&st.caps.jsmap?B('togglemap',I(online?'Layers':'Map',14)+(online?'区域图':'高德地图'),'map-pill'):''}${opts.big?'':IB('expandmap','Maximize2','放大查看',{},'',16)}</div>
 <div class="map-notice"></div><div class="map-credit"></div></div>`
}
const projected=(p,base)=>{
 const [lng,lat]=p.xy
 return [((lng/360+.5)*2**base.z-base.x)/base.n,((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2**base.z/2-base.y)/base.n]
}
const clamp=(n,l,h)=>Math.min(h,Math.max(n,l))
function mapInfo(el){
 const places=el.dataset.ids.split(',').map(here).filter(Boolean)
 return {places,route:el.dataset.route==='1',selected:el.dataset.selected,target:el.dataset.target}
}
function offline(el,state){
 if(!el.isConnected)return
 delete el.dataset.loaded
 const {places,route,selected,target}=mapInfo(el)
 if(!places.length)return
 const city=places[0].city,base=maps[city]
 const mixed=places.some(p=>p.city!==city||!p.xy||p.live)
 let positions=base&&!mixed?places.map(p=>projected(p,base)):[]
 const valid=positions.length>0&&positions.every(([x,y])=>x>=0&&x<=1&&y>=0&&y<=1)
 if(!valid){
  const median=places[0].xy||[100,35]
  positions=places.map((p,i)=>p.xy?[.5+(p.xy[0]-median[0])*.7,.5-(p.xy[1]-median[1])]:[.5+i,.5])
 }
 const canvas=$('.map-canvas',el),w=canvas.clientWidth||400,h=canvas.clientHeight||330
 const xs=positions.map(p=>p[0]),ys=positions.map(p=>p[1])
 const x1=Math.min(...xs),x2=Math.max(...xs),y1=Math.min(...ys),y2=Math.max(...ys)
 const maxZoom=valid?Math.max(w,h)*5:9000
 const fit=Math.min(maxZoom,(w-110)/Math.max(x2-x1,.001),(h-125)/Math.max(y2-y1,.001))
 const scale=Math.max(1,fit)*Math.pow(1.36,state.zoom)
 const focus=positions[places.findIndex(p=>p.id===selected)]
 const center=state.zoom>0&&focus?focus:[(x1+x2)/2,(y1+y2)/2]
 const dx=w/2-center[0]*scale+state.x,dy=h/2+4-center[1]*scale+state.y
 const coords=positions.map(([x,y])=>[Math.round(x*scale+dx),Math.round(y*scale+dy)])
 let art=valid?`<img alt="" draggable="false" class="map-art" src="${asset(base.src)}" style="left:${dx}px;top:${dy}px;width:${scale}px;height:${scale}px">`:''
 const placed=[]
 if(valid){
  for(const [name,x,y] of [...base.labels].sort((a,b)=>Number(/区$/.test(b[0]))-Number(/区$/.test(a[0])))){
   const a=x*scale+dx,b=y*scale+dy
   if(a<26||b<15||a>w-20||b>h-24||placed.some(([px,py])=>Math.abs(a-px)<93&&Math.abs(b-py)<54)||coords.some(([xx,yy])=>Math.abs(a-xx)<75&&Math.abs(b-yy)<45))continue
   placed.push([a,b]);art+=`<span class="map-label" style="left:${a}px;top:${b}px">${esc(name.replace(/街道$/,''))}</span>`
  }
 }
 if(route&&places.length>1){
  const points=coords.map(pair=>pair.join(',')).join(' ')
  art+=`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="map-svg"><polyline fill="none" stroke="#fff" stroke-width="6" points="${points}"/><polyline fill="none" stroke="#087e73" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 6" points="${points}"/></svg>`
 }
 const centers=[]
 const pins=places.map((p,i)=>{
  let [x,y]=coords[i]
  let turn=0
  while(centers.some(([a,b])=>Math.hypot(x-a,y-b)<28)&&turn<15){
   const radius=31*Math.ceil((turn+1)/6)
   x=coords[i][0]+Math.cos(turn*1.05)*radius;y=coords[i][1]+Math.sin(turn*1.05)*radius;turn++
  }
  centers.push([x,y])
  const on=p.id===selected,show=on||places.length===1||route&&places.length<=3&&w>500
  return `<button data-a="mark" data-target="${target}" data-id="${p.id}" aria-label="${esc(p.name)}" class="pin ${on?'selected':''}" title="${esc(p.name)}" style="left:${x}px;top:${y}px"><span>${route?i+1:I('MapPin',16)}</span>${show?`<b class="${y<55?'under':''}" style="margin-left:${clamp(x,78,w-78)-x}px">${esc(p.name)}</b>`:''}</button>`
 }).join('')
 canvas.innerHTML='<div class="mapplane">'+art+pins+'</div>'
 const mode=!valid?'站点相对位置示意':route?'离线参考 · 虚线为站序':'离线区域图'
 $('.map-notice',el).textContent=(state.error?'在线地图不可用 · ':'')+mode
 $('.map-credit',el).innerHTML=valid?B('credits','© OpenStreetMap · OpenMapTiles · OpenFreeMap',''):B('credits','地图来源','')
}
function drag(el,state){
 let start
 const canvas=$('.map-canvas',el)
 canvas.addEventListener('pointerdown',e=>{
  if(state.map||e.target.closest('.pin')||e.button!==0)return
  start={x:e.clientX,y:e.clientY}
  canvas.setPointerCapture(e.pointerId)
 })
 canvas.addEventListener('pointermove',e=>{
  const plane=$('.mapplane',el)
  if(!start||!plane)return
  plane.style.transform=`translate(${e.clientX-start.x}px,${e.clientY-start.y}px)`
 })
 for(const name of ['pointerup','pointercancel'])canvas.addEventListener(name,e=>{
  if(start){
   state.x+=e.clientX-start.x;state.y+=e.clientY-start.y;start=null
   offline(el,state)
  }
 })
}
// 每幅在线地图单独持有 SDK 运行环境，离开、切回本地或退出账号时连同页面时钟一起卸载。
function dispose(state){
 state.cancel?.()
 try{state.map?.destroy()}catch{}
 state.map=null
 state.frame?.remove()
 state.frame=null
 state.markers=[]
}
function ready(el){
 return el.isConnected&&isOnline()&&st.onlineMap&&st.caps.jsmap
}
async function sdk(el,state,key){
 const frame=state.frame=document.createElement('iframe')
 frame.title='高德地图'
 frame.className='amap-layer'
 frame.allow="geolocation 'none'; camera 'none'; microphone 'none'"
 frame.src='/_map'
 const load=el=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>done(false),8500)
  const done=ok=>{
   clearTimeout(timer);el.onload=null;el.onerror=null
   state.cancel=null
   if(ok)resolve()
   else reject(Error('地图组件暂时无法加载。'))
  }
  state.cancel=()=>done(false)
  el.onload=()=>done(true);el.onerror=()=>done(false)
 })
 const waiting=load(frame)
 $('.map-canvas',el).append(frame)
 await waiting
 if(!ready(el))throw Error()
 const win=frame.contentWindow,doc=frame.contentDocument
 win._AMapSecurityConfig={serviceHost:location.origin+'/_AMapService'}
 const tag=doc.createElement('script')
 tag.referrerPolicy='strict-origin-when-cross-origin'
 tag.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(key)
 const script=load(tag)
 doc.head.append(tag)
 await script
 tag.remove()
 if(!ready(el)||!win.AMap?.Map)throw Error()
 return {A:win.AMap,doc,layer:doc.getElementById('stage')}
}
async function mountOnline(el,state){
 const {places,route,selected,target}=mapInfo(el)
 if(!places.length||places.length>40||!ready(el))return
 $('.map-notice',el).textContent='正在加载高德地图…'
 const cleanup=()=>{
  if(state.error)return
  state.error=true
  dispose(state)
  if(el.isConnected)offline(el,state)
 }
 try{
  const [{key},{points}]=await Promise.all([api('/tools/jsmap','POST',{}),api('/tools/points','POST',{points:places.map(point)})])
  if(!ready(el))return
  const {A,doc,layer}=await sdk(el,state,key)
  if(!ready(el))return
  // SDK 按自身窗口的数组类型识别标记及边距。
  const list=state.list=doc.defaultView.Array
  const lnglats=list.from(points,xy=>new A.LngLat(xy[0],xy[1]))
  const map=state.map=new A.Map(layer,{viewMode:'2D',zoom:13,center:lnglats[0],resizeEnable:true,scrollWheel:false,showIndoorMap:false})
  const timeout=setTimeout(cleanup,10000)
  state.cancel=()=>clearTimeout(timeout)
  map.on('complete',()=>{
   clearTimeout(timeout)
   if(!ready(el)||state.error)return
   $('.map-notice',el).textContent=route?'高德地图 · 虚线为站序':'高德地图'
   $('.map-credit',el).replaceChildren()
   $('.mapplane',el)?.remove()
   el.dataset.loaded='true'
  })
  map.on('error',cleanup)
  state.markers=list.from(places,(p,i)=>{
   const content=doc.createElement('div')
   content.className='live-pin'+(p.id===selected?' selected':'')
   content.textContent=route?String(i+1):'●'
   content.setAttribute('aria-label',p.name)
   const marker=new A.Marker({position:lnglats[i],title:p.name,content,anchor:'center'})
   marker.on('click',()=>{if(ready(el))actions.mark({target,id:p.id})})
   return marker
  })
  map.add(state.markers)
  if(route&&places.length>1)map.add(new A.Polyline({path:lnglats,strokeColor:'#087e73',strokeWeight:4,strokeStyle:'dashed',showDir:true}))
  if(points.length>1)map.setFitView(state.markers,true,list.of(64,55,60,55),16)
 }catch{cleanup()}
}
export function mountMaps(){
 for(const [el,state] of mounted){
  if(!el.isConnected){
   dispose(state);state.observer?.disconnect()
   mounted.delete(el)
  }
 }
 for(const el of $$('.mapbox')){
  if(mounted.has(el)||!el.clientWidth)continue
  const state={zoom:0,x:0,y:0}
  mounted.set(el,state)
  offline(el,state);drag(el,state)
  state.observer=new ResizeObserver(()=>{
   if(state.map)state.map.resize?.()
   else if(!state.pending)offline(el,state)
  })
  state.observer.observe(el)
  if(el.dataset.activeMap==='1'){
   state.pending=true
   mountOnline(el,state).finally(()=>state.pending=false)
  }
 }
}
afters.push(mountMaps)
listeners.push(()=>{for(const state of mounted.values())dispose(state)})
actions.togglemap=()=>{st.onlineMap=!st.onlineMap;paint()}
actions.zoom=({delta},btn)=>{
 const el=btn.closest('.mapbox'),s=mounted.get(el),n=Number(delta)
 if(!s)return
 if(s.pending)return
 if(s.map){
  if(n>0)s.map.zoomIn()
  else if(n<0)s.map.zoomOut()
  else s.map.setFitView(s.markers,true,s.list.of(58,55,58,55),16)
  return
 }
 s.zoom=n?clamp(s.zoom+n,-2,6):0
 s.x=0;s.y=0
 offline(el,s)
}
actions.mark=({id,target})=>{
 if(target==='place'||top()?.type==='fullmap')return actions.place({id})
 st.active=id;paint()
 const row=$('[data-pin="'+id+'"]')
 if(row)row.scrollIntoView({behavior:'instant',block:'nearest'})
}
actions.expandmap=(_,el)=>{
 const d=el.closest('.mapbox').dataset
 open('fullmap',{ids:d.ids.split(','),route:d.route==='1',selected:d.selected,size:'larger'})
}
dialogs.fullmap=d=>sheet(d.route?'查看全部站点':'查看地图',mapPanel(d.ids,{big:true,route:d.route,selected:d.selected}),'','MapPinned')
