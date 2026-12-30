import {schedule,fmt,dateAdd,span} from './planner.js'

const esc=s=>String(s).replaceAll('\\','\\\\').replace(/\r?\n/g,'\\n').replaceAll(';','\\;').replaceAll(',','\\,')
const encoder=new TextEncoder()
export function fold(s){
 const lines=[]
 let line='',size=0
 for(const ch of s){
  const n=encoder.encode(ch).length
  if(size+n>75){lines.push(line);line=' ';size=1}
  line+=ch;size+=n
 }
 return [...lines,line].join('\r\n')
}
const compactDate=s=>s.replaceAll('-','')
function local(date,day,minute){
 const d=dateAdd(date,day+Math.floor(minute/1440))
 return compactDate(d)+'T'+fmt(minute%1440).replace(':','')+'00'
}
export function calendarText(plan,sid,stamp=new Date()){
 if(!plan.date)throw Error('请先设置出行日期。')
 const r=schedule(plan)
 if(r.days.some(d=>d.end>1440))throw Error('有行程超过午夜，请先调整。')
 const dt=stamp.toISOString().slice(0,19).replaceAll('-','').replaceAll(':','')+'Z'
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Xingyu//Trip Planner 1.0//ZH',
 'CALSCALE:GREGORIAN','X-WR-TIMEZONE:Asia/Shanghai','X-WR-CALNAME:'+esc(plan.title),
 'BEGIN:VTIMEZONE','TZID:Asia/Shanghai','BEGIN:STANDARD','DTSTART:19920101T000000',
 'TZOFFSETFROM:+0800','TZOFFSETTO:+0800','TZNAME:CST','END:STANDARD','END:VTIMEZONE']
 r.days.forEach((d,i)=>d.rows.forEach((row,j)=>{
  const {p,start,end,minutes,leg,warn,rest}=row
  const details=[plan.title,'第 '+(i+1)+' 天 · 第 '+(j+1)+' 站 · 停留 '+span(minutes),
   leg?leg.label+'约 '+span(leg.minutes):j?'交通待核实':'从首站计时',
   rest?'另留休息 '+span(rest):'',...warn,'出发前核对最新开放与预约要求。'].filter(Boolean).join('\n')
  lines.push('BEGIN:VEVENT','UID:'+sid+'-'+p.id+'@xingyu.local','SEQUENCE:'+plan.version,
   'DTSTAMP:'+dt,'DTSTART;TZID=Asia/Shanghai:'+local(plan.date,i,start),'DTEND;TZID=Asia/Shanghai:'+local(plan.date,i,end),
   'SUMMARY:'+esc(p.name),'LOCATION:'+esc(p.city+' '+p.district+' '+p.name),
   'DESCRIPTION:'+esc(details),'END:VEVENT')
 }))
 lines.push('END:VCALENDAR')
 return lines.map(fold).join('\r\n')+'\r\n'
}
export function download(blob,filename){
 const url=URL.createObjectURL(blob)
 const a=document.createElement('a');a.href=url
 a.download=filename.replace(/[<>:"/\\|?*\0]/g,'-')
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),20000)
}
const nameOf=p=>'行遇-'+p.days[0].city+'-'+(p.date||p.days.length+'天')+'-v'+p.version
export function downloadICS(plan,sid){
 download(new Blob([calendarText(plan,sid)],{type:'text/calendar;charset=utf-8'}),nameOf(plan)+'.ics')
}
export async function imageCanvas(p){
 await document.fonts.ready
 const canvas=document.createElement('canvas'),r=schedule(p)
 const accent='#067a70',dark='#143f3a'
 canvas.width=1110;canvas.height=430+r.days.length*110+r.count*120
 const ctx=canvas.getContext('2d')
 const line=(x,y,x2,y2,color,weight=2)=>{
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.lineWidth=weight;ctx.strokeStyle=color;ctx.stroke()
 }
 const text=(value,x,y,size,weight=400,color=dark,width=970)=>{
  ctx.font=weight+' '+size+'px "Microsoft YaHei",Wander,sans-serif'
  ctx.fillStyle=color
  let s=String(value)
  while(s&&ctx.measureText(s).width>width)s=s.slice(0,-1)
  if(s!==String(value))s=s.slice(0,-1)+'…'
  ctx.fillText(s,x,y)
 }
 const round=(x,y,rr,color)=>{ctx.beginPath();ctx.arc(x,y,rr,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()}
 ctx.fillStyle='#fcfbf6';ctx.fillRect(0,0,canvas.width,canvas.height)
 const wash=ctx.createLinearGradient(0,0,1050,200)
 wash.addColorStop(0,'#073f3c');wash.addColorStop(1,'#328d80')
 ctx.fillStyle=wash;ctx.fillRect(0,0,1110,269)
 ctx.save();ctx.beginPath();ctx.rect(0,0,1110,269);ctx.clip()
 round(905,117,59,'#f4c477')
 for(let k=0;k<3;k++){
  ctx.beginPath();ctx.moveTo(490,269);ctx.lineTo(570,269)
  for(let x=570;x<1120;x+=2){const h=190+23*k+Math.cos(x/(68-k*11))*41+Math.sin((x-120)/(31+k*20))*16;ctx.lineTo(x,269-(269-h)*Math.min((x-570)/165,1))}
  ctx.lineTo(1110,269);ctx.fillStyle=['#c6e4ce45','#85c0b17c','#237367'][k];ctx.fill()
 }
 ctx.restore()
 text('行遇    /    我的旅行',62,64,28,600,'#d1f5e9')
 text(p.title,60,148,54,700,'white',773)
 text((p.date||'日期待定')+'    ·    '+r.days.length+' 天    ·    '+r.count+' 站    ·    第 '+p.version+' 版',62,219,27,500,'#edf9f3')
 let y=269
 r.days.forEach((d,i)=>{
  text('DAY '+String(i+1).padStart(2,'0'),62,y+70,26,700,accent)
  text(d.city+'    '+(p.date?dateAdd(p.date,i):''),240,y+70,32,650)
  text('约 '+span(d.duration),845,y+69,23,450,'#59716e')
  y+=110
  d.rows.forEach((row,j)=>{
   const mid=y+40
   if(j<d.rows.length-1)line(86,mid,86,mid+120,'#bbd9ce',3)
   round(86,mid,22,accent)
   text(j+1,78,mid+9,25,600,'white')
   text(fmt(row.start)+' – '+fmt(row.end),132,mid+12,28,550)
   text(row.p.name,390,mid+12,32,650,dark,645)
   const access=row.leg?row.leg.label+'约 '+row.leg.minutes+' 分钟':j?'接驳待核实':'首站'
   const extra=row.rest?'  ·  休息 '+row.rest+' 分钟':''
   const warn=row.warn[0]?'  ·  '+row.warn[0]:''
   text(access+extra+'  ·  停留 '+row.minutes+' 分钟'+warn,132,y+94,22,400,warn?'#8e5126':'#57746e',905)
   y+=120
  })
 })
 line(62,y+21,1048,y+21,'#d6dfd6')
 text('地点预留共 ¥'+r.budget+(r.unknown?'，另有 '+r.unknown+' 处待核':'')+'，交通、餐食和住宿另计。',62,y+78,25,550)
 text('北京时间  ·  开放、预约及交通情况请在出发前核对。',62,y+125,22,400,'#637977')
 return canvas
}
export async function downloadImage(plan){
 const canvas=await imageCanvas(plan)
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
 if(!blob)throw Error('没有生成图片，请减小行程或稍后重试。')
 download(blob,nameOf(plan)+'.png')
}
