import entries from './entries.js'
const {catalog:records,geo:coords,credits:photos,cities,stations,rail,maps}=entries
export { cities, photos, maps, rail }
export const deep=['北京','成都','上海']
export const catalog=records.map(p=>({...p,xy:coords[p.id]}))
export const db=new Map(catalog.map(p=>[p.id,p]))
export const here=id=>db.get(id)
// 查看旧路线时仍能读到保存过的站点。固定演示的新检索只使用随包数据。
let fixed=false
export function useFixedDirectory(value){fixed=Boolean(value)}
export const candidates=()=>fixed?catalog:[...db.values()]
export const hasCity=city=>candidates().some(p=>p.city===city)
export function searchTerm(tags=[]){
 const terms={coffee:'咖啡馆',tea:'茶馆',food:'美食街',art:'美术馆',indoor:'博物馆',street:'步行街',history:'历史建筑',water:'河畔公园',green:'公园',local:'老街',photo:'风景名胜'}
 return terms[Object.keys(terms).find(k=>tags.includes(k))]||'公园'
}
export const installed=[...new Set(catalog.map(p=>p.city))]
export const cityNames=[...new Set([...installed,...Object.keys(cities)])].sort((a,b)=>b.length-a.length)
export const normal=s=>String(s??'').normalize('NFKC').replace(/[\s·•，。…,、-]/gu,'').toLowerCase()
export const labels={water:'水边',green:'绿意',quiet:'清静',local:'街坊日常',easy:'省体力',sit:'能坐坐',walk:'散步',history:'人文',photo:'出片',family:'亲子',sunset:'日落',tea:'喝茶',coffee:'咖啡',landmark:'城市地标',read:'阅读',food:'美食',art:'艺术',indoor:'室内',street:'街巷',bird:'观鸟',culture:'文化',night:'夜景',run:'跑步',busy:'热闹',talk:'聊天',garden:'园林',animal:'动物',picnic:'野餐',riverbank:'河岸',lakefront:'湖畔',flower:'赏花',stairs:'台阶'}
export const citiesMeta={
 北京:{hint:'从城墙走到河岸',cover:'kunming14',feature:'海淀 · 紫竹院水岸',ids:['bamboo','canal','library'],story:'绕过竹林，走到南长河，最后去书页里歇一会儿。'},
 成都:{hint:'让一壶茶把时间泡开',cover:'chengdu9',feature:'青羊 · 浣花溪畔',ids:['cottage','huan','sichuan'],story:'从草堂的竹篱走向溪边，最后在博物院看一件古蜀器物。'},
 上海:{hint:'沿江听风，拐进老街',cover:'shanghai5',feature:'黄浦 · 苏州河口',ids:['post','bridge_sh','huangpu','bund'],story:'从邮政老楼走到外白渡桥，让两岸的灯光慢慢亮起来。'},
 杭州:{cover:'hangzhou6'},苏州:{cover:'suzhou10'},桂林:{cover:'guilin10'},西安:{cover:'xian3'},青岛:{cover:'qingdao6'},大理:{cover:'dali7'},厦门:{cover:'xiamen6'},南京:{cover:'nanjing2'},天津:{cover:'tianjin3'}
}
export const heroes=[
 {pic:'guilin10',label:'广西 · 阳朔',id:'yangshuo',pos:'center 58%'},
 {pic:'hangzhou6',label:'杭州 · 西湖',id:'westlake',pos:'center 60%'},
 {pic:'kunming14',label:'北京 · 颐和园',id:'lake',pos:'center 55%'},
 {pic:'shanghai5',label:'上海 · 黄浦江',id:'bund',pos:'center 56%'}
]
export const themes=[
 {title:'沿着水边慢慢走',description:'湖畔、河岸与海风',pic:'hangzhou6',tag:'water',ids:['westlake','moon','bridge','xi','river','bund','yangshuo','elephant','xiamen']},
 {title:'去老街里找烟火气',description:'巷口小食与街头日常',pic:'chengdu9',tag:'food',ids:['wide','jinli','qian','yang','tianzifang','nanjingroad','pingjiang','qinhuai']},
 {title:'在树影里放个空',description:'安静、有绿意的角落',pic:'suzhou11',tag:'green',ids:['suzhougarden','bamboo','fuxing','tea','ditan','lake','rending','forestsh']},
 {title:'和一座城聊聊过去',description:'古迹、展馆与建筑',pic:'shanghai3',tag:'history',ids:['yuyuan_sh','cottage','cap','sichuan','tianfu','architecture','shmuseum','heaven','clocktower']},
 {title:'等一盏灯亮起来',description:'夜游与城市灯火',pic:'nanjing2',tag:'night',ids:['qinhuai','river','bridge','tianjin','nanjingroad','clocktower']},
 {title:'带着孩子一起发现',description:'适合全家一起去的地方',pic:'chengdu10',tag:'family',ids:['panda','natural_sh','forestsh','changfeng','bamboo','natural']}
]
export const prompts=['想找个安静的水边','在成都慢慢逛一天','上海有哪些值得去的展馆？']
const cityAliases={'魔都':'上海','蓉城':'成都','帝都':'北京','北邮':'北京','阳朔':'桂林','外滩':'上海','春熙路':'成都','西湖':'杭州','鼓浪屿':'厦门','姑苏':'苏州','西土城':'北京','沪上':'上海','鹤鸣茶社':'成都'}
// 分隔符保留为边界，避免把“今天，水边”里的两个字拼成天水。
const lexical=s=>normal(String(s).replace(/[，,。；;？！!?、\s]+/g,'|'))
function overlapsWords(s,i,name){
 const before=s.slice(0,i),after=s.slice(i+name.length)
 if(name==='六安'&&/(?:星期|周|礼拜)$/.test(before))return true
 if((name==='天水'||name==='天门')&&/(?:今|昨|明|后|半|[一二三两四五六七八九十\d]|周|星期|每天|雨|晴|夏|秋|冬|春|每|这两|当天|那|当)$/.test(before)&&/^(?:边|岸|景|面|畔|里|票|口|开|关|上|下)/.test(after))return true
 if(name==='上海'&&/(早|晚|夜|去看|登)$/.test(before)&&/^(?:边|岸|景|浪|面|水|风|滩|拔|鲜)/.test(after))return true
 if(name==='苏州'&&/^河/.test(after))return true
 if(/^(?:西|东|北|南)?(?:大道|路|大街|东街|西街|南街|北街|胡同)(?:口|段|站|边|附近|上|怎么|有|步|$)/.test(after))return true
 return false
}
export function findCities(text){
 const s=lexical(text), hits=[]
 const protectedPlaces=matchPlaces(s).map(g=>({start:s.indexOf(normal(g.label)),length:normal(g.label).length,cities:g.places.map(p=>p.city)}))
 for(const name of [...cityNames,...Object.keys(cityAliases)]){
  if(name.length<2)continue
  const n=normal(name)
  let i=s.indexOf(n)
  while(i>=0&&overlapsWords(s,i,name))i=s.indexOf(n,i+1)
  if(i<0 || ['朝阳','西安','吉林','海南','东方','临夏','巴中','中山','大理','河源','乐山','昆明','长沙','长春','天门','长治','长安'].includes(name)&&new RegExp(name+'(?:区|路|门|桥|公园|站|街|园|湖|胡同|医院|大道|里|大厦|省)').test(s))continue
  if(name==='北京'&&s.includes('北京路')||name==='上海'&&s.includes('上海路'))continue
  const city=cityAliases[name]||name
  if(protectedPlaces.some(p=>p.start<=i&&p.start+p.length>=i+n.length&&!p.cities.includes(city)))continue
  hits.push([i,n.length,city])
 }
 hits.sort((a,b)=>a[0]-b[0]||b[1]-a[1])
 let pos=-1;const result=[]
 for(const [i,n,city] of hits)if(i>=pos){pos=i+n;if(!result.includes(city))result.push(city)}
 return result
}
export function addLive(list){
 for (const p of list||[])if(p?.live && /^live_[a-zA-Z0-9_]+$/.test(p.id) && !db.has(p.id))db.set(p.id,p)
}
export function namesFor(p){
 return [...new Set([p.name,...(p.aliases||[]),...p.name.split('·').filter(n=>n.length>=3)])]
}
export function matchPlaces(text,city){
 const t=lexical(text), groups=[]
 for(const p of candidates()){
  if(city&&p.city!==city)continue
  for(const label of namesFor(p)){
   const a=normal(label)
   if(a.length<2)continue
   const index=t.indexOf(a)
   if(index<0)continue
   // 泛指分类时不把整座城市固定到某个同名样例。探索页仍可通过这些词检索。
   if(['海边','美术馆','艺术区','古城'].includes(label)&&!city&&p.name!==label)continue
   if(label==='北海'&&/(?:广西北海|北海(?:市|银滩|旅游|旅行|[一两二三四五六七八九十\d]+[日天]))/.test(t))continue
   if(label==='海河'&&/上海河南/.test(t))continue
   groups.push({p,index,n:a.length,label})
  }
 }
 groups.sort((a,b)=>a.index-b.index||b.n-a.n)
 const hits=[];let end=-1
 for(const hit of groups){
  if(hit.index<end)continue
  const same=groups.filter(x=>x.index===hit.index&&x.n===hit.n)
  hits.push({label:hit.label,places:[...new Set(same.map(x=>x.p))]})
  end=hit.index+hit.n
 }
 return hits
}
export function searchPlaces(q='',city='',tag=''){
 const t=normal(q)
 return candidates().filter(p=>(!city||p.city===city)&&(!tag||p.tags.includes(tag))&&(!t||[...namesFor(p),p.city+p.name,p.city,p.district,p.title,p.station,...p.tags.map(k=>labels[k])].some(a=>normal(a).includes(t))))
}
export const km=(a,b)=>{if(!a||!b)return null;const r=Math.PI/180,x=(b[0]-a[0])*r,y=(b[1]-a[1])*r
 return 12742*Math.asin(Math.min(1,Math.sqrt(Math.sin(y/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin(x/2)**2)))}
export function locate(start,city){
 if(!start)return
 const p=matchPlaces(start,city)[0]?.places[0]
 if(p)return p.xy
 if(city==='北京'){
  if(/沙河校区|北邮沙河|北京邮电大学沙河/.test(start))return [116.278,40.155]
  if(/西土城校区|北邮|北京邮电大学/.test(start))return [116.352,39.962]
  return stations[start]||stations[String(start).replace(/地铁|站$/g,'')]
 }
}
export function cityOptions(q=''){
 const s=normal(q)
 return [...new Set([...deep,...installed,...Object.keys(cities)])].filter(n=>!s||normal(n).includes(s)||normal(cities[n]?.[1]).includes(s))
}
export const noun=p=>p.name.split('·')[0]
export const safeURL=raw=>{try{const u=new URL(raw);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href}catch{} return ''}
export const photoFor=p=>p?.photo&&photos[p.photo]?p.photo:''
export const tagsFor=p=>[...new Set((p?.tags||[]).map(t=>labels[t]).filter(Boolean))]
export function favoritesRank(list,ids){return [...list].sort((a,b)=>Number(ids.includes(b.id))-Number(ids.includes(a.id)))}
export function destination(city,tag='',place){
 const name=place?.name||tag||'公园'
 return `https://uri.amap.com/search?keyword=${encodeURIComponent(name)}&city=${encodeURIComponent(city)}&callnative=0`
}
export function referenceView(p,weights={}){
 const sources=[...(p.refs||[])].map(x=>({...x}))
 const value=s=>weights[s.provider]?.[s.dimension||(['map'].includes(s.provider)?'location':['advisor','trip'].includes(s.provider)?'opinion':'facts')]??50
 return sources.sort((a,b)=>value(b)-value(a))
}
