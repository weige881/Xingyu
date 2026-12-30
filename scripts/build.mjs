import {build} from 'vite'
import {readdir,readFile,writeFile,mkdir,stat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const root=fileURLToPath(new URL('..',import.meta.url))
const web=path.join(root,'web'),dist=path.join(root,'dist')
const quick=process.argv.includes('--quick')
const assets=path.join(dist,'assets')
await mkdir(assets,{recursive:true})
await build({
 root:web,mode:'production',envDir:false,configFile:false,publicDir:'public',logLevel:'warn',
 build:{
  outDir:dist,emptyOutDir:false,copyPublicDir:true,target:'es2022',cssCodeSplit:false,minify:'esbuild',
  lib:{entry:path.join(web,'src/main.js'),name:'Xingyu',formats:['iife'],fileName:()=>'assets/site.js',cssFileName:'styles'},
  rollupOptions:{output:{inlineDynamicImports:true,assetFileNames:'assets/[name][extname]'}}
 }
})
const html=await readFile(path.join(web,'index.html'),'utf8')
const css=await readFile(path.join(assets,'styles.css'),'utf8')
const js=await readFile(path.join(assets,'site.js'),'utf8')
await writeFile(path.join(dist,'index.html'),html)
console.log('本机页面已生成',Math.ceil((js.length+css.length)/1024),'KB')
if(!quick){
 const bundle={}
 const fonts={}
 for(const file of await readdir(assets,{recursive:true})){
  const name=file.split(path.sep).join('/')
  const type={'.webp':'image/webp','.woff2':'font/woff2','.ttf':'font/ttf'}[path.extname(name)]
  if(!type)continue
  if(!/^(photo\/[\w-]+\.webp|map-[\w-]+\.webp|display\.ttf|noto-sans-sc\.woff2)$/.test(name))throw Error('存在未列入清单的静态文件')
  const data='data:'+type+';base64,'+(await readFile(path.join(assets,file))).toString('base64')
  if(type.startsWith('font'))fonts[name]=data
  else bundle[name]=data
 }
 const packedCSS=css.replaceAll(/\/assets\/([\w.-]+\.(?:ttf|woff2))/g,(_,file)=>fonts[file])
 const packedJS='window.__XY_PACK__='+JSON.stringify(bundle)+';\n'+js.replaceAll(/<\/script/ig,'<\\/script')
 const single=html.replace('<link rel="stylesheet" href="/assets/styles.css">',()=>'<style>'+packedCSS+'</style>')
  .replace('<script src="/assets/site.js" defer></script>','')
  .replace('</body>',()=>'<script>'+packedJS+'</script></body>')
  .replace('<!-- offline-policy -->',()=>`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">`)
 if(/<script[^>]*\bsrc=|<link[^>]+href="\/|url\(\s*["']?\/assets\//.test(single)||!single.includes('data:font/ttf'))throw Error('发现离线依赖未内联')
 const target=path.join(root,'行遇-离线体验.html')
 await writeFile(target,single)
 console.log('离线单文件已生成',((await stat(target)).size/1048576).toFixed(1),'MB')
}
