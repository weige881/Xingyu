import {here,matchPlaces,findCities,installed,cityNames,labels,locate,db,photos} from './catalog.js'
import {makePlan,rankPlaces,suggest,railRoute,dateAdd,schedule} from './planner.js'
export const uid=()=>globalThis.crypto.randomUUID()
export const factsTitle={city:'目的地',origin:'从哪里出发',company:'同行人',pace:'节奏',days:'天数',date:'出行日期',budget:'每人预算',start:'到达首站',move:'交通',half:'时段',tags:'偏好',radius:'半径',blockTags:'避开',extra:'其他想法'}
export const memories={city:'常去城市',company:'常见同行人',pace:'出行节奏',tags:'喜欢'}
export const STRATEGIES=[
 {key:'gentle',label:'先听再问',axis:'mood'},
 {key:'scene',label:'给一个画面',axis:'scene'},
 {key:'direct',label:'先给去处',axis:'direct'},
 {key:'pace',label:'从节奏问起',axis:'pace'},
 {key:'radius',label:'先看距离',axis:'distance'},
 {key:'company',label:'同行人与氛围',axis:'group'},
 {key:'time',label:'先看空闲时间',axis:'time'}
]
export const emptyProfile=()=>({mode:'confirm',fields:{},blocked:[],pending:{},locked:[],deniedAreas:[]})
export function newChat(city='',sid=uid()){
 return {id:sid,title:'新对话',time:Date.now(),rev:0,turns:[],cities:city?[city]:[],facts:city?{city}:{},declined:[],asked:[],focus:'',lastIds:[],prevFocus:'',plan:null,proposal:null,photoIds:[],photoIndex:0,seen:[],quiet:false}
}
export function currentFacts(s,profile){
 const f={...(profile?.mode!=='off'?profile?.fields||{}:{}),...s.facts}
 for(const key of s.declined||[])delete f[key]
 return f
}
export function editFields(s,fields){
 for(const [k,v] of Object.entries(fields)){
  if(!Object.hasOwn(factsTitle,k)&&k!=='exclude')continue
  const clear=v==null||v===''||Array.isArray(v)&&!v.length
  if(clear){delete s.facts[k];if(!s.declined.includes(k))s.declined.push(k)}
  else{s.facts[k]=v;s.declined=s.declined.filter(x=>x!==k)}
  if(k==='company'&&v!=='亲子'&&s.facts.tags?.includes('family'))s.facts.tags=s.facts.tags.filter(t=>t!=='family')
  if(k==='city'){
   if(s.cities[0]!==v){s.focus='';s.lastIds=[];s.prevFocus='';s.photoIds=[]}
   s.cities=clear?[]:[v]
  }
 }
}
const tagRules={
 quiet:/安静|人少|清静|清净|不想.*[挤吵闹]|独处|少点人|发呆|放空|不想说话|静静/,
 water:/看水|湖|水边|水岸|小河|河边|河岸|海边|江边|滨江|沿河|吹.*风|水景/,
 sit:/坐(会|一|坐|着)|不想走|歇歇|歇脚|歇一|长椅|发呆|喝茶/,
 easy:/轻松|[有太好]累|很累|慢慢|不想走|不想太折腾|省力|别太累|少走|老人/,
 green:/自然|公园|树|森林|竹林|绿[地色荫意]|草坪|林子|绿道|草地/,
 walk:/散步|慢走|走一走|走走|徒步|漫步/,
 photo:/拍照|摄影|拍摄|机位|出片/,
 sunset:/夕阳|日落|黄昏|落日/,
 night:/夜景|晚上|夜里|夜游|灯光|夜市/,
 street:/胡同|街巷|小巷|老街|逛街|城市漫步|citywalk/i,
 history:/历史|古迹|人文|古建|古街|老建筑|文化|故宫|古镇/,
 family:/孩子|亲子|小朋友|带娃|小孩/,
 tea:/喝茶|茶馆|茶社|下午茶/,
 food:/美食|小吃|吃点|好吃|吃饭|餐馆|吃一|烟火气/,
 indoor:/下雨|雨天|室内|躲雨|展览|博物馆|看展|美术馆|展馆|图书馆/,
 art:/艺术|美术|画展|看展|展览/,busy:/热闹|繁华|人多些/,read:/看书|阅读/,bird:/看鸟|观鸟/,local:/小众|冷门|不想去景点|日常|本地人|街坊|不想打卡/,animal:/熊猫|动物园/
}
const mapCN={'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10}
export function cn(n){
 if(!n)return 0
 if(mapCN[n])return mapCN[n]
 if(n==='零')return 0
 if(/^\d+$/.test(n))return Number(n)
 for(const [unit,mult] of [['万',10000],['千',1000],['百',100],['十',10]]){
  if(n.includes(unit)){
   const [a,b]=n.split(unit)
   return (a?cn(a):1)*mult+cn(b.replace(/^零/,''))
  }
 }
 return NaN
}
export const explicitListen=t=>/只[是想要]*(?:随便)?聊|聊聊天|不想出门|不想出去|随便聊|先别推荐|别给我推荐|不需要推荐|听我说|先不想|就想说说|别问了我|纯聊天|陪我聊|陪我说说|只想吐槽|没(有)?(打算|计划|心思)(出门|出去|出游)|不想去(哪[里儿]?|任何地方)|不(需要|想听|要)[^，。]{0,4}(旅行建议|攻略|行程)|先?别.{0,4}(推荐|安排|规划|排路线)|只想(待|呆)在家/.test(t)
export const planWanted=t=>/行程|路线|排(一下|个|一条|[半一两二三四五六七八九十0-9]|一份|一日|一趟|起来|好|吧|个)|帮.*安排|规划|安排.*(天|游|半日|下午)|一日游|半日游|[一二两三四五六七八九十0-9]+(日游|天游|天的旅行)|[逛玩游][一二两三四五六七八九十0-9半]+天|慢慢逛一天|开始这趟|[一二两三四五六七八九十0-9]+天[一二两三四五六七八九十0-9]+晚|[去游玩].{0,6}[一二两三四五六七八九十0-9]+天(?:怎么|$)|怎么安排/.test(t)&&!/不(用|要|想)?.{0,4}(排|规划|行程|路线|安排)|先不排|别[给我]*排|(?:先?别|不需要|不要|不用|不想|不必|没打算).{0,8}(?:排|规划|行程|路线|安排|推荐)|只.*看图/.test(t)
const photo=/照片|看看图|图片|看图|看一看图|实景|相片|来张图|看张图|看看风景/
const refuseAgency=/(?:不用|不必|别|不要|不想|无需|先不|不需要).{0,9}(?:文旅|当地|代问|转交|转发|外发|联系机构)|(?:文旅|当地|机构|代问).{0,7}(?:不用|不要|算了|先别|不用了|不必|先不)/
const rejectPreview=/不改|不调整|不换了|不要改|不用调整|不用替换|不采用|不要这版|取消(预览|调整)|放弃(修改|预览|调整)|按原来|保留(原|现在)|原(计划|行程|方案|样).{0,3}(照旧|不变|就好)/
const less=/不想|不要|不去|不喜欢|不爱|避开|别去|排除|去掉|不看/
const task=/想去|出去|透透气|想找|想看|找个|适合|哪里|去哪|去处|好玩|有啥|什么地方|有什么|周末|推荐|给我|想逛|玩|散步|走走|逛逛|出门|喝茶|坐会|水边|看展|公园|看景|玩点|换个环境|散散心|散心|换换空气|出去逛|出门逛|闲逛|找一|想选|日落|发呆|心情不好想|给(个|点)建议|没想好|没头绪/
const stop=/^(算了|先停|不看了|停|到这里|结束|不用了|取消|就这样|够了|谢谢|先不排|不聊了|好了|就这些)[。！!吧了]*$/
const wipe=/不说|不想说|别问|随便|不用知道|不告诉|先跳过|不提供|不想透露|保密|先不填/
const clearField=/清空|取消|删掉|删除|忘了|忘掉|不设|不说|清除/
export function parseFacts(text,s,geo={},directCities=[]){
 const t=text.trim()
 const changes={}
 const cityList=directCities.length?directCities:findCities(t)
 if(cityList.length)changes.city=cityList[0]
 if(/换个城市|不限城市|全国都可以/.test(t))changes.city=null
 if(/(清空|删除|忘掉|删掉)(.*)(起点|出发地|位置)|(不说|不想说|不提供|不告诉|不想透露|别问|拒绝|跳过).*(起点|出发|位置|定位)|不[用想]定位/.test(t)||s.waiting==='origin'&&wipe.test(t))changes.origin=null
 else {
  const origin=t.match(/(?:从|出发地[是为：:]?|起点[是为：:]?|我在|我住在|我人在|我住)([^，。！？,、；\s]{2,23}?)(?=去|出发|附近|到|开始|，|,|。|；|$)/)?.[1]
  if(origin&&!/^(北京|上海|成都|杭州|全国)$/.test(origin)&&!/(哪|不|出发)/.test(origin))changes.origin=origin
  else if(/北邮|西土城校区/.test(t))changes.origin='北邮西土城校区'
  else if(s.waiting==='origin'&&t.length<18&&!/推荐|想|安排|看|行程|去|别|不|跳过|拍|聊天|走走|附近就行/.test(t))changes.origin=t
 }
 if(/自己[走去来出一]?|独自|一个人|独行|就我|只剩我|我单独/.test(t))changes.company='独自'
 else if(/带娃|带孩子|和孩子|亲子|小孩|小朋友/.test(t))changes.company='亲子'
 else if(/爸妈|父母|妈妈|爸爸|爷爷|奶奶|长辈/.test(t))changes.company=/不(去了|去|来)/.test(t)?null:'长辈'
 else if(/家[里]?人|一家人|全家/.test(t))changes.company='家人'
 else if(/朋友|同学|室友|搭子/.test(t))changes.company='朋友'
 else if(/约会|恋人|情侣|对象|女友|男友|爱人/.test(t))changes.company='两人'
 const budget=t.match(/(?:预算|不超过|不多于|最多|人均|大概花|控制在)\s*(\d{1,5})|(\d{1,5})\s*(?:元|块)/)
 if(budget)changes.budget=Number(budget[1]||budget[2])
 const money=t.match(/(?:预算|最多|人均|不超过)\s*([一二两三四五六七八九十百千零万]{1,10})(?!天|日|站|人|晚|小时)/)
 if(!budget&&money&&Number.isFinite(cn(money[1]))&&cn(money[1])<=99999)changes.budget=cn(money[1])
 if(/免费|不花钱|零预算/.test(t))changes.budget=0
 if(/预算|花费|费用/.test(t)&&(clearField.test(t)||/不限|随意|无所谓/.test(t)))changes.budget=null
 const stay=t.match(/(?<![月\d])([一二两三四五六七八九十\d]+)[天日](?:游|行程|都|的|[，,。！]|$|在|怎么|[路计规]|[一二两三四五六七八九十\d]+晚)/)
 if(stay&&cn(stay[1])>0){changes.days=Math.min(14,cn(stay[1]));changes.half=null}
 if(/半天|半日|一个下午|只有下午|只[有能]上午|一上午|一下午/.test(t)){changes.days=1;changes.half=/下午/.test(t)?'下午':/上午/.test(t)?'上午':'半天'}
 if(/一天|一整天|全天|一日游/.test(t)&&!stay){changes.days=1;changes.half=null}
 if(/晚上|夜游/.test(t)&&!changes.days&&planWanted(t)){changes.days=1;changes.half='晚上'}
 const day=geo.today||dateAdd('')
 if(/今天|今日/.test(t))changes.date=day
 else if(/明天|明日/.test(t))changes.date=dateAdd(day,1)
 else if(/后天/.test(t))changes.date=dateAdd(day,2)
 else if(/周[六日天末]/.test(t)){
  const offset=(Number(/周日|周天/.test(t)?7:6)-new Date(day+'T12:00:00+08:00').getUTCDay()+7)%7
  changes.date=dateAdd(day,offset+(/下周/.test(t)?7:0))
 }
 const dat=t.match(/(20\d\d)[-年/](\d{1,2})[-月/](\d{1,2})/)
 if(dat){
  const d=[dat[1],dat[2].padStart(2,'0'),dat[3].padStart(2,'0')].join('-')
  if(dateAdd(d)===d)changes.date=d
 }
 const hour=t.match(/(凌晨|早上|上午|下午|傍晚|晚上)?\s*(\d{1,2})[:点时](\d{1,2}|半)?(?:分)?/)
 if(hour){
  let h=Number(hour[2]);if(h<12&&['下午','傍晚','晚上'].includes(hour[1]))h+=12
  const m=hour[3]==='半'?30:Number(hour[3]||0)
  if(h<24&&m<60)changes.start=h*60+m
 }
 if(/慢|轻松|累|少走|省力/.test(t))changes.pace='慢慢来'
 if(/多逛|紧凑|特种兵/.test(t))changes.pace='多逛逛'
 if(/坐地铁|公交|公共交通/.test(t))changes.move='transit'
 if(/打车|开车|自驾/.test(t))changes.move='driving'
 if(/全程[走步]|步行路线/.test(t))changes.move='walking'
 const tags=new Set(s.facts.tags||[]), block=new Set(s.facts.blockTags||[])
 let touched=false
 for(const [k,re]of Object.entries(tagRules)){
  const match=t.match(re);if(!match)continue
  const before=t.slice(Math.max(0,match.index-5),match.index)
  if(less.test(before)&&!['quiet','easy','local','sit'].includes(k)&&!/[，,。]/.test(before)){
   block.add(k);tags.delete(k)
  }else{
   tags.add(k);block.delete(k)
   if(k==='quiet')tags.delete('busy')
   if(k==='busy')tags.delete('quiet')
  }
  touched=true
 }
 if(changes.company&&changes.company!=='亲子'&&tags.has('family')){tags.delete('family');touched=true}
 if(touched){changes.tags=[...tags];if(block.size||s.facts.blockTags?.length)changes.blockTags=[...block]}
 if(/(删除|清空|不要原来的|换掉).*(偏好|要求|喜好)/.test(t)){changes.tags=null;changes.blockTags=null}
 return {changes,cityList}
}
function listen(t){
 if(/开.*会|加班|赶工|工作做不完/.test(t))return '忙完这么一长段，总算能喘口气了。要是还有什么话没说完，我在听。'
 if(/想睡|困了|睡一会/.test(t))return '那就先睡个好觉吧。醒来有想聊的事，随时再来。'
 if(/开心|高兴|愉快/.test(t)&&!/不开心|不高兴|不愉快/.test(t))return '听得出你心情很好。愿意的话，和我分享一点今天的好事吧。'
 if(/不想出门|先别推荐|没打算出|不需要旅行建议/.test(t))return '好，今天就不安排去哪儿了。想聊什么都行。'
 if(/累|疲惫|没劲|不想动|忙了一天/.test(t))return '辛苦了。先歇一会儿吧。想说说今天的事，我就在这儿听。'
 if(/烦|难过|压力|焦虑|不开心|崩溃/.test(t))return '听起来这阵子过得挺不容易。你可以慢慢说，我在听。'
 if(/只想|随便聊|不用安排|不想出门/.test(t))return '好呀，就在这儿聊聊。今天不赶路，也不用做计划。'
 if(/你好|嗨|hi|在吗/i.test(t))return '你好，我是小遇。可以聊聊最近的生活，也可以一起找个想去的地方。'
 return '我在听。想到什么就慢慢说吧。'
}
function question(axis,s,f){
 const questions=[
  ['mood','如果只留一小段属于自己的时间，你更想怎么过？',['找个地方坐坐','去水边走走','想要一点热闹']],
  ['scene','现在更想看见什么样的景色？',['有树荫的小路','开阔的水面','热闹的老街']],
  ['pace','你想随意走走，还是找个地方坐下来？',['慢慢走走','只想坐会儿','安排得充实点']],
  ['group','这次想和谁一起出门？',['我自己','和家人','和朋友']],
  ['time','想给这次出门留多久？',['一个下午','半天','一整天']],
  ['distance','想从哪里出发？说个地标就好，不方便也可以跳过。',['北邮西土城校区','先不说位置']]
 ]
 const pick=axis==='distance'&&f.city!=='北京'?'scene':axis
 let q=questions.find(x=>x[0]===pick)||questions[0]
 if((f.tags?.length>1&&axis==='mood')||s.asked.length)q=questions[2]
 if(!f.city&&!s.declined.includes('city')&&s.asked.length)q=['city','哪座城市离你比较近？不确定的话，也可以让我挑。',['北京','成都','上海','你来选']]
 else if(f.city&&!f.origin&&!s.asked.includes('origin')&&!s.declined.includes('origin')&&(f.tags?.some(x=>['easy','sit'].includes(x))||axis==='distance'))q=['origin','从哪儿出发会方便些？说个附近的地标就好。',f.city==='北京'?['北邮西土城校区','先不说位置']:['先不说位置','直接给我推荐']]
 else if(q[0]==='distance')q=f.origin||s.declined.includes('origin')?questions[0]:['origin',q[1],q[2]]
 if(q[0]==='group'&&(f.company||s.declined.includes('company'))||q[0]==='time'&&(f.days||s.declined.includes('days')))q=questions[0]
 return q
}

function proposalResult(s,computed){
 if(computed.error)return {kind:'notice',reply:computed.error}
 const plan=computed.plan
 if(!s.plan){
  plan.version=1;s.plan=plan
  return {kind:'plan',mode:'task',reply:'先按这个节奏走，站序和停留时间都能随时调。'+(schedule(plan).conflicts.length?'有几处时间需要先看一下，已经在行程里标出。':''),plan:structuredClone(plan),choices:['看看雨天备选','想走得轻松一点','怎么去第一站']}
 }
 s.proposal={id:uid(),base:s.plan.version,plan}
 return {kind:'proposal',reply:'把调整放在这里了。先看看变化，确认后我再改原来的行程。',proposalId:s.proposal.id}
}
export function message(text,result){
 return {id:uid(),at:Date.now(),text,kind:'text',mode:'task',choices:[],ids:[],...result}
}
export function addTurn(s,text,result){
 const m=message(text,result)
 if(!s.turns.length)s.title=text.replace(/\s+/g,' ').slice(0,22)||'新对话'
 s.time=Date.now();s.turns.push(m)
 if(s.turns.length>100)s.turns=s.turns.slice(-100)
 return m
}
export function pin(s,p){
 if(p&&s.focus!==p.id){s.prevFocus=s.focus;s.focus=p.id}
}
export function localTurn(s,raw,options={}){
 const t=String(raw||'').trim().slice(0,1300)
 const profile=options.profile||emptyProfile()
 const policy=STRATEGIES.find(x=>x.key===options.strategy)||STRATEGIES[0]
 const finish=r=>addTurn(s,t,{strategy:policy.key,...r})
 const cityNamesHit=findCities(t)
 const globalHits=matchPlaces(t)
 const direct=/(直接|别问|不用问|不要问|不想回答|跳过|你来选|就给|不纠结|随便选|别再问|随你|帮我选|你挑|替我选|直接选|你决定)/.test(t)
 const existing=s.plan
 const explicit=planWanted(t)
 const wantsPhoto=photo.test(t)&&!/不想看|不看/.test(t)
 const navigating=/怎么去|导航|交通|坐地铁|公交|怎么走|怎么到|换乘|回去|远吗|多远|坐什么/.test(t)
 const rating=/评分|打分|几分|评价|口碑|怎么样|靠谱吗|来源|出处/.test(t)
 const adjustment=Boolean(existing&&/停留|第.{1,2}站|慢一点|松一点|轻松一点|别太赶|走少点|下雨|换个室内|雨天/.test(t))
 const personal=/和家人|带爸妈|带父母|和朋友|家里人|和同学|和孩子|带孩子|亲子|我自己|一个人|独行|就我|独自|预算|出发地|不想说位置|起点|删除|改口|我喜欢|我偏爱|我平时|我经常|我通常|偏好|更喜欢|我一般/.test(t)
 const detailQuery=/安静吗|人[多少]吗|拥挤|人流|有座|座位|坐[一坐会]|能坐|适合.*吗|适不适合|能不能|开[门放]|营业|闭馆|几点|门票|票价|多少钱|收费|免费吗|要钱吗|要不要预约|预约|有什么|有什么好玩|要多久|逛多久|停留多久|值得吗|无障碍|厕所|卫生间|入口|需要注意|下雨能去|可以带|有[没无]有|介绍一下|哪里好/.test(t)
 const intentional=options.signal&&['recommend','explore','detail'].includes(options.signal.action)&&/要|来|给|想|去哪|哪里|找|求|附近|出行|出门|周末|度假|景色|放松|旅行|打算/.test(t)&&!explicitListen(t)
 if(s.proposal&&rejectPreview.test(t)){
  s.proposal=null;s.waiting='';s.asked=[]
  return finish({kind:'notice',reply:'好，预览已经收起。保留原来的行程。'})
 }
 if(refuseAgency.test(t)){
  const p=here(s.focus)
  return finish({kind:'notice',reply:'好，这次不代问。'+(p?'只看手头的资料，'+p.detail+' '+p.risk:'我们就用现有的资料。'),ids:p?[p.id]:[]})
 }
 if(s.photoIds.length&&/谁拍|摄影师|拍摄者|照片.*(来自|来源|出处|署名|作者|版权)|这张.*(来源|出处|作者|版权|署名)|图源/.test(t)&&!explicit){
  const p=here(s.photoIds[s.photoIndex]),c=photos[p?.photo]
  if(c)return finish({kind:'photo',reply:p.name+'的这张图由 '+c.artist+' 拍摄，采用 '+c.license+' 许可。点照片下方的署名可查看原始页面。',ids:[p.id],index:0,credit:p.photo})
 }
 const takingAction=direct||explicit||wantsPhoto||navigating||rating||adjustment||intentional||detailQuery&&s.focus||/改成|取消|删掉|下雨|调整|换掉|备选|删去|雨天|替换|去掉/.test(t)
 if(stop.test(t)){
  s.waiting='';s.asked=[];s.photoIds=[];s.quiet=true;s.proposal=null
  return finish({mode:'non_task',kind:'listen',reply:/谢/.test(t)?'不客气，祝你今天过得舒服。':'好，先停在这儿。'})
 }
 const glance=/下一张|再(来|看)?一张|换(一)?张|上一张|这是哪儿|在哪拍|这张.*哪/.test(t)
 if(s.photoIds.length&&glance&&!explicit){
  const ids=s.photoIds
  s.photoIndex=(s.photoIndex+(/上一张/.test(t)?-1:/下一|再|换/.test(t)?1:0)+ids.length)%ids.length
  const p=here(ids[s.photoIndex]);pin(s,p)
  return finish({kind:'photo',reply:p.city+' · '+p.name+'。'+(ids.length===1?'这里目前只有这张实景。':''),ids:[...ids],index:s.photoIndex})
 }
 const home=/不想出门|不出门|只想聊|随便聊|先不排|不推荐/.test(t)
 const emotional=/^([我啊唉哎，,。 ]*)(今天|最近|现在)?[真好特别太很有一点]*[累烦]|只是想说说/.test(t)&&!task.test(t)
 const onlyChat=explicitListen(t)&&!wantsPhoto&&!glance&&!/取消下午|去掉下午|删掉第|直接(给|排)|但.{0,4}想(看|出去)|只想(看|要)图/.test(t)
 if(onlyChat||!takingAction&&!glance&&(explicitListen(t)||home||emotional&&!personal&&!cityNamesHit.length||!personal&&!s.waiting&&!task.test(t)&&!globalHits.length&&!cityNamesHit.length&&!/换一|再来|就这个|第[一二三两\d]个|附近|预算|清空|不说位置|文旅|记住|家里人|时间|回到|约会|树荫|不要水|下班想|遛娃|不去|改口|别的|其他|换个|还有吗|还有呢/.test(t))){
  s.waiting='';s.asked=[];s.quiet=true
  return finish({mode:'non_task',kind:'listen',reply:listen(t)})
 }
 if(!existing&&/取消下午|删掉第.{1,2}站|取消(?:这个|我的|原来的)?行程/.test(t))return finish({kind:'notice',reply:'现在还没有需要取消的行程。先歇一会儿吧。'})
 if(existing&&/雨天|下雨|换个室内|室内备选|如果有雨/.test(t))return finish(proposalResult(s,suggest(existing,'rain',{},currentFacts(s,profile))))
 if(existing&&/取消下午|下午.*(取消|不去)|去掉下午/.test(t))return finish(proposalResult(s,suggest(existing,'afternoon',{day:options.day||0})))
 if(existing&&/轻松一点|慢一点|松一点|别太赶|走少点/.test(t))return finish(proposalResult(s,suggest(existing,'pace',{day:options.day||0})))
 if(existing){
  const k=t.match(/第([一二三四五六七八\d])站/),index=k?cn(k[1])-1:0
  const r=t.match(/(?:待|玩|停留|改成|改为|逛)\s*(\d{1,3})\s*分钟/)
  if(r&&(k||/停留/.test(t)))return finish(proposalResult(s,suggest(existing,'duration',{day:options.day||0,index,minutes:Number(r[1])})))
  if(k&&/去掉|取消|删/.test(t))return finish(proposalResult(s,suggest(existing,'remove',{day:options.day||0,index})))
 }
 let directCities=cityNamesHit
 if(/从.+(?:出发|前往|去)/.test(t)&&cityNamesHit.length>1&&!/再去|然后去|跨城/.test(t))directCities=cityNamesHit.slice(1)
 const parsed=parseFacts(t,s,{today:options.today},directCities)
 const wait=s.waiting
 if(options.signal?.city&&t.includes(options.signal.city)&&cityNames.includes(options.signal.city)&&!directCities.length&&!s.facts.city&&!s.declined.includes('city'))parsed.changes.city=options.signal.city
 if(wait==='city'&&(/你来选|随便|跳过|不说|不想告诉|不提供/.test(t)||wipe.test(t)))parsed.changes.city=null
 const current=parsed.changes.city||currentFacts(s,profile).city
 const matched=[]
 let ambiguous=[]
 for(const g of globalHits){
  let variants=g.places
  if(variants.length>1&&current&&variants.some(x=>x.city===current))variants=variants.filter(x=>x.city===current)
  if(variants.length>1){ambiguous=variants;break}
  if(variants[0]&&!matched.includes(variants[0]))matched.push(variants[0])
 }
 if(ambiguous.length){
  s.waiting='disambiguate';s.lastIds=ambiguous.map(x=>x.id)
  return finish({kind:'clarify',reply:'有几个名字很接近的地方，你指的是哪一处？',ids:s.lastIds,choices:ambiguous.map(p=>p.city+'的'+p.name)})
 }
 const which=t.match(/第([一二两三四五六\d])个/)
 if(which&&s.lastIds[cn(which[1])-1])matched.unshift(here(s.lastIds[cn(which[1])-1]))
 if(/回到刚才|上一个地方/.test(t)&&s.prevFocus)matched.unshift(here(s.prevFocus))
 if(navigating&&existing&&/第一站/.test(t))matched.unshift(here(existing.days[0].stops[0].id))
 if(matched.length&&!directCities.length)parsed.changes.city=matched[0].city
 if(matched.length&&less.test(t)&&!wantsPhoto&&!explicit&&!navigating&&/不去|别去|不要去|不喜欢/.test(t)){
  parsed.changes.exclude=[...new Set([...(s.facts.exclude||[]),...matched.map(p=>p.id)])]
  matched.length=0
 }
 if(options.signal?.tags?.length&&!s.declined.includes('tags')&&!less.test(t)&&!wantsPhoto&&!navigating&&!rating&&!detailQuery)parsed.changes.tags=[...new Set([...(parsed.changes.tags||s.facts.tags||[]),...options.signal.tags.filter(k=>labels[k])])].slice(0,20)
 const oldFocus=here(s.focus)
 if(parsed.changes.city===s.facts.city)delete parsed.changes.city
 editFields(s,parsed.changes)
 if(directCities.length>1)s.cities=directCities
 else if(directCities.length===1&&s.cities.length>1)s.cities=[directCities[0]]
 let f=currentFacts(s,profile)
 const focus=matched[0]||here(s.focus)||(!Object.hasOwn(parsed.changes,'city')?oldFocus:null)
 if(matched.length)pin(s,matched[0])
 s.quiet=false;s.waiting=''
 const fCity=f.city||'北京'
 const withCity={...f,city:fCity}
 const firstChoice=here(s.lastIds?.[0])
 const nearby=/附近|周围|最近的|近点/.test(t)
 if(/文旅|问一下当地|问问当地|找官方/.test(t)){
  if(!focus&&!firstChoice)return finish({kind:'notice',reply:'先选一个地点，我可以帮你找到对应地区的咨询入口。',choices:['给我推荐几个地方']})
  const x=focus||firstChoice;pin(s,x)
  return finish({kind:'agency',reply:'可以把这一问交给 '+x.city+' · '+x.district+' 的文旅助手。发送前可以修改问题或取消。',ids:[x.id],request:t})
 }
 if(navigating){
  const a=matched.at(-1)||focus||firstChoice
  if(a){
   pin(s,a)
   const line=a.city==='北京'?railRoute(f.origin,a.station):null
   return finish({kind:'travel',reply:(line?'按本地站序参考，'+line.text+'。换乘和步行请留余量。':a.tip||'目的地是'+a.city+a.district+'的'+a.name+'。可以在地图里查看位置。')+(a.station?' 参考站点为'+a.station+'。':'')+(!f.origin&&!s.declined.includes('origin')?' 填写起点后可以比较路线。':''),ids:[a.id]})
  }
 }
 if(rating&&focus)return finish({kind:'evidence',reply:focus.surrounding?'这里只能查到周边地点的资料，不能拿来给这段河岸打分。':focus.scores?.scores?.length?'这是不同平台在采集时的评分。样本量和统计范围不同，建议分开看。':'还没有这处地点可核实的独立评分。我把已有的资料列在下面。',ids:[focus.id]})
 if(focus&&detailQuery&&!explicit&&!wantsPhoto&&!/推荐|换一批|再来|其他|附近有什么/.test(t)){
  const p=focus
  let reply=p.detail+' '+p.risk
  if(/安静|拥挤|人[多少]|人流/.test(t))reply=(p.tags.includes('quiet')?'按已有资料，这里适合找个角落安静一会儿。':'我不确定这里能不能满足你对安静的期待。')+p.risk+' 目前没有实时客流。'
  else if(/开[门放]|营业|闭馆|几点|预约/.test(t))reply='我还没有拿到当日开放和预约的可靠回执。'+p.risk+' 可以展开资料来源，出发前以场馆最新通知为准。'
  else if(/多少钱|门票|要钱|收费|免费|票价/.test(t))reply=(p.budget==null?'暂无费用信息。':p.budget?'建议先预留 '+p.budget+' 元，实际票价仍需核对。':'本地方案未预留门票费用，额外项目可能收费。')+' 出发前请再核对当日安排。'
  else if(/多久|停留|多长时间/.test(t))reply='按轻松的节奏，这一站可以先留 '+p.stay+' 分钟。'+p.detail
  else if(/能坐|座位|有座|坐[一坐会]/.test(t))reply=(p.tags.includes('sit')?'这里有适合歇脚的区域，但无法确认此刻是否有空位。':'还没有可靠资料说明这里有座位。')+p.risk
  else if(/厕所|卫生间|无障碍|可以带/.test(t))reply='这个细节目前没有可核实的答案，可以查阅最新公告或请当地文旅助手确认。'
  return finish({kind:'details',reply,ids:[p.id],choices:['只看这里的照片','怎么去','围绕这里排半天']})
 }
 const repeat=/换一批|换一个|再推荐|其他|别的|换几个|换一组|还有吗|换个吧|还有呢/.test(t)
 const nearbyOnly=nearby&&focus&&!matched.length
 const suitable=rankPlaces(withCity,nearbyOnly?focus:null,repeat?s.lastIds:nearbyOnly?[focus.id]:[])
 if(wantsPhoto){
  let ps=(matched.length?matched:focus&&/这里|这儿|它|这个/.test(t)?[focus]:suitable.filter(p=>p.photo)).filter(Boolean)
  if(/河|水|湖/.test(t)&&!matched.length)ps=ps.filter(p=>p.tags.includes('water'))
  const ids=ps.filter(p=>p.photo).slice(0,7).map(p=>p.id)
  if(!ids.length)return finish({kind:'notice',reply:'这里还没有可核对来源的实景图。你可以先看文字介绍。',ids:ps.slice(0,1).map(p=>p.id)})
  s.photoIds=ids;s.photoIndex=0;pin(s,here(ids[0]))
  return finish({kind:'photo',reply:home?'好，先在这里看风景。':'先看看'+here(ids[0]).name+'的实景。',ids,index:0})
 }
 s.photoIds=[]
 if(directCities.length>1&&!explicit&&/对比|比较|还是|哪个|选哪|之间|区别/.test(t)){
  const ids=directCities.map(city=>rankPlaces({...f,city})[0]?.id).filter(Boolean)
  return finish({kind:'compare',reply:directCities.map(city=>{const p=ids.map(here).find(x=>x?.city===city);return p?city+'可以从'+p.name+'开始，'+p.detail:city+'的详细资料还需要联网补充。'}).join('\n'),ids})
 }
 const wantsPlan=explicit||options.signal?.action==='plan'&&!home&&/帮我|帮忙|我想去|我要|做个|定一个|设计/.test(t)
 if(!suitable.length&&!installed.includes(fCity)&&![...db.values()].some(p=>p.city===fCity)){
  s.waiting='citylookup'
  return finish({kind:'lookup',city:fCity,seek:f.tags?.includes('indoor')?'博物馆':f.tags?.includes('food')?'美食街':'公园',wantsPlan,reply:fCity+'目前是基础覆盖。可以查询当地真实地点，再根据结果安排。离线时只提供已收录城市的资料。'})
 }
 if(wantsPlan){
  const pinned=matched.length?matched.map(p=>p.id):focus&&/这里|就这个|围绕|按它|第一站|刚才|这个地方/.test(t)?[focus.id]:[]
  if(s.cities.length>1&&s.cities.some(c=>!installed.includes(c)&&![...db.values()].some(p=>p.city===c)))return finish({kind:'lookup',city:s.cities.find(c=>!installed.includes(c)&&![...db.values()].some(p=>p.city===c)),wantsPlan:true,reply:'先补充这段跨城行程中还缺少的城市资料，避免凭空编排站点。'})
  const computed=makePlan(withCity,pinned,{cities:s.cities.length?s.cities:[fCity]})
  if(computed.plan&&!f.city)computed.plan.notes.unshift('目的地暂以北京为例，可以直接更换。')
  return finish(proposalResult(s,computed))
 }
 if(matched.length&&!repeat&&!nearby){
  const p=matched[0]
  s.lastIds=matched.map(x=>x.id)
  return finish({kind:'details',reply:p.detail+' '+p.risk,ids:s.lastIds,choices:['看看这里的照片','怎么去','围绕这里排半天']})
 }
 if((personal||/记住/.test(t))&&!task.test(t)&&!wait&&!matched.length&&Object.keys(parsed.changes).length&&!clearField.test(t))return finish({kind:'preference',reply:'好，本次想法已经更新。'+(existing?'现有行程还没动，想按新条件调整时可以先看预览。':'等你想看去处时，我会把这些考虑进去。'),choices:existing?['按新要求重新规划']:['按这些想法推荐']})
 if(clearField.test(t)&&Object.values(parsed.changes).includes(null)&&!/推荐|怎么|去哪里/.test(t))return finish({kind:'notice',reply:'已更新本次想法。清掉的条件不会自己加回来。'})
 const qualified=Boolean(f.city||f.origin||f.tags?.length>=2)
 const askLocation=nearby&&!focus&&!f.origin&&!s.declined.includes('origin')&&!s.asked.includes('origin')
 const needsGuide=!direct&&!repeat&&!wipe.test(t)&&!(/告诉我|推荐|附近有|有哪些|哪[些个]|去处|去哪儿|帮我找|不想回答|附近有没有/.test(t)&&qualified)
 const vague=/透透气|累|心情|随意|不知道|放松|想出门|出去|去哪|散心|想找|想逛|想玩|想走|走走|休息|坐会/.test(t)
 if(policy.axis!=='direct'&&s.asked.length<2&&!direct&&!repeat&&!wipe.test(t)&&(askLocation||needsGuide&&vague&&(!qualified||s.asked.length===0||!f.city))){
  const [key,q,choices]=question(askLocation?'distance':policy.axis,s,f)
  if(!s.asked.includes(key)){
   s.asked.push(key);s.waiting=key
   return finish({kind:'ask',reply:(/累/.test(t)?'那就把今天过得轻一点。':'')+q,choices:[...choices,'直接推荐']})
  }
 }
 if(!suitable.length)return finish({kind:'notice',reply:'还没找到同时满足这些条件的地点。可以在「我的想法」里放宽一项，已经确定的选择会保留。'})
 const show=suitable.slice(0,3)
 s.lastIds=show.map(p=>p.id);pin(s,show[0])
 const matches=show[0].tags.filter(x=>f.tags?.includes(x)&&labels[x])
 const why=matches.length?'照着你想要的「'+matches.slice(0,2).map(k=>labels[k]).join('、')+'」挑了这几处。':'先挑了几处容易开始的去处。'
 const location=nearby&&!f.origin?'还没有起点，这些只按偏好选，距离待确认。':f.origin&&!locate(f.origin,fCity)?'起点需要联网核对，暂未按距离排序。':''
 return finish({kind:'recommend',reply:(!f.city?'先用北京举个例子。':'')+why+location+'我会先去'+show[0].name+'，'+show[0].title+'。',ids:s.lastIds,choices:['围绕这里排半天','换一批','只想看看照片']})
}
