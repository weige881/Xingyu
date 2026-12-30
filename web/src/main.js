import {st,views,initState,api,paint,toast,packed,startEvents,fromURL} from './runtime.js'
import './home.js'
import './places.js'
import './chat.js'
import './personal.js'
import './consult.js'
import './portal.js'
import './base.css'
import './home.css'
import './places.css'
import './chat.css'
import './personal.css'
import './portal.css'

async function launch(){
 startEvents()
 if(!packed){
  try{initState(await api('/bootstrap','GET',undefined,{timeout:4200}))}
  catch{toast('本机服务暂时不可用，本次只保留临时内容。',6000)}
 }
 if(!packed&&location.pathname==='/staff'&&views.staff){st.page='staff';paint();return}
 if(!packed&&location.pathname==='/admin'&&views.admin){st.page='admin';paint();return}
 if(!packed&&location.pathname.startsWith('/s/')&&views.share){
  st.page='share'
  try{st.share=(await api('/shares/'+location.pathname.split('/').at(-1))).value}catch{}
  paint();return
 }
 fromURL()
}
launch().catch(()=>{document.querySelector('#app').textContent='行遇启动遇到问题。请用新版 Chrome 或 Edge 浏览器重新打开。'})
