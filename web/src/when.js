import {dateAdd} from './planner.js'
const digits={零:0,〇:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10}
export function cn(n){
 if(!n)return 0
 if(Object.hasOwn(digits,n))return digits[n]
 if(/^\d+([.]\d+)?$/.test(n))return Number(n)
 for(const [unit,mult] of [['万',10000],['千',1000],['百',100],['十',10]]){
  if(n.includes(unit)){
   const [a,b]=n.split(unit)
   return (a?cn(a):1)*mult+cn(b.replace(/^[零〇]/,''))
  }
 }
 return NaN
}
export function money(t){
 const b=t.match(/(?:经费|预算|人均|每人|每位|大概花|控制在|不超过|不多于|最多|[¥￥])\s*(?:大约|是|为|差不多|不超过|只有|最多|每人|人均|每位|在|约|有|[¥￥：:])*\s*([一二两三四五六七八九十百千零万\d]{1,10})(?![一二两三四五六七八九十百千零万\d天日站人晚点时分公步个里小])/u)
  ||t.match(/([一二两三四五六七八九十百千零万\d]{1,10})\s*(?:元|块钱|块)/u)
 const n=b?cn(b[1]):NaN
 if(/不花钱|零预算|免费(?!吗|么|不|的?吗)/.test(t)&&!/不是免费|不需要免费/.test(t))return 0
 const people=t.match(/([一二两三四五六七八九十\d]+)\s*(?:个)?人(?:一共|合计|共|总(?:共|计|预算)|加起来|合起来)/)
  ||t.match(/一家([二两三四五六七八九十\d]+)口.{0,8}(?:预算|一共|合计|总共)/)
  ||t.match(/(?:我们|全家|一行)?([一二两三四五六七八九十\d]+)个?人[,，、\s]*(?:预算|总预算)/)
 if(people&&cn(people[1])>1&&!/每人|人均|每位/.test(t)&&Number.isSafeInteger(n)&&n>=0&&n<=99999)return Math.floor(n/cn(people[1]))
 if(Number.isSafeInteger(n)&&n>=0&&n<=99999)return n
}
function readClock(m,prefix){
 const period=m[1]||prefix,h=cn(m[2]),mins=m[3]==='半'?30:m[3]==='一刻'?15:m[3]==='三刻'?45:cn(m[3])
 let hour=h
 if(h<12&&(/下午|傍晚|晚上|晚间|今晚|明晚|后晚/.test(period)||period==='中午'&&h<6))hour+=12
 if(h===12&&period==='凌晨')hour=0
 return hour<24&&mins>=0&&mins<60?hour*60+mins:null
}

export function calendar(t,base=dateAdd('')){
 const changes={}
 const day=t.match(/(下下|下个|下|本|这)?(?:周|星期|礼拜)([一二三四五六天日末])/)
 const explicit=t.match(/(?:(20\d\d)[-年/])?(\d{1,2})[-月/](\d{1,2})(?:号|日)?/)
 if(explicit){
  let year=Number(explicit[1]||base.slice(0,4))
  const tail='-'+explicit[2].padStart(2,'0')+'-'+explicit[3].padStart(2,'0')
  if(!explicit[1]&&year+tail<base)year++
  if(dateAdd(year+tail)===year+tail)changes.date=year+tail
  else changes.invalidDate=true
 }else if(/大后天/.test(t))changes.date=dateAdd(base,3)
 else if(/后天|后晚/.test(t))changes.date=dateAdd(base,2)
 else if(/明天|明日|明早|明晚/.test(t))changes.date=dateAdd(base,1)
 else if(/今天|今日|今早|今晚/.test(t))changes.date=base
 else if(day){
  const to=['日','天'].includes(day[2])?7:day[2]==='末'?6:cn(day[2])
  const current=new Date(base+'T12:00:00+08:00').getUTCDay()||7
  const offset=day[1]?.startsWith('下')?to-current+(day[1]==='下下'?14:7):(to-current+7)%7
  changes.date=dateAdd(base,offset)
 }
 const times=[...t.matchAll(/(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|晚间|今晚|明晚|后晚|明早|今早)?\s*([零一二两三四五六七八九十\d]{1,3})(?:[:：点]|时(?!间))([零一二两三四五六七八九十\d]{1,3}|半|一刻|三刻)?(?:分)?/g)].filter(m=>m[1]||m[2]!=='一'||m[3]||/(?:从|约|在|到|过|后|于|至|前|最晚|开始|早|晚|凌晨)$/.test(t.slice(0,m.index))||/^(?:出发|钟|见|到|前|后|结束|启程)/.test(t.slice(m.index+m[0].length)))
 if(times.length){
  const m=times[0],one=readClock(m),two=times[1]
  const next=t.slice(m.index+m[0].length)
  if(two&&/^(?:钟)?\s*(?:到|至|~|—|－|-)/.test(next)){
   let end=readClock(two,m[1])
   if(one!=null&&end!=null&&!two[1]&&two[0].includes('点')&&one>=420&&end>=60&&end<420&&end+720>one){end+=720;changes.endPeriodGuess=true}
   if(one!=null&&end!=null){changes.start=one;changes.finishBy=end;changes.limitMinutes=null}
   else changes.invalidTime=true
  }else if(one==null)changes.invalidTime=true
  else if(/^(?:钟)?\s*(以前|之前|前|收工|结束|得回|必须回|离开|返回|回家|回学校|回宿舍|回酒店|回单位|回公司|赶车|要走|走人|得走|要赶|返程|出发回)/.test(next)||/最晚|必须在|赶在/.test(t.slice(0,m.index))){
   const guess=!m[1]&&m[0].includes('点')&&one>=60&&one<420&&!/通宵|凌晨|一早|看日出|赶早|早班|早起|半夜|清晨/.test(t)
   changes.finishBy=guess?one+720:one
   if(guess)changes.endPeriodGuess=true
  }
  else changes.start=one
 }
 if(!/停留|第.{1,2}站|交通|地铁|公交|开车|步行|路程|车程|等车|走路/.test(t)){
  const d=t.match(/([一二两三四五六七八九十百零\d.]{1,6})\s*个?(半)?小时(半|[一二两三四五六七八九十零\d]{1,3}分(?:钟)?)?|半(?:个)?小时|([一二两三四五六七八九十百零\d]{1,4})分钟/)
  if(d){
   const n=d[1]?Math.round(cn(d[1])*60)+(d[2]||d[3]==='半'?30:cn(d[3]?.split('分')[0])):d[4]?cn(d[4]):30
   if(n>0&&n<=1440)changes.limitMinutes=n
  }
 }
 if(/(?:清空|删掉|删除|不设|清除|不限|忘掉).{0,3}(?:日期|哪天)|日期不限/.test(t))changes.date=null
 if(/(?:清空|删掉|删除|不设|清除|不限|忘掉).{0,3}(?:时间|时段|时长)|时间不限|时长不限/.test(t))Object.assign(changes,{start:null,finishBy:null,limitMinutes:null,half:null})
 return changes
}
