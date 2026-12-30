import {existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {build} from 'vite'
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const root=fileURLToPath(new URL('..',import.meta.url))
const web=path.join(root,'web'),dist=path.join(root,'dist')
const quick=process.argv.includes('--quick')
const assets=path.join(dist,'assets')
await mkdir(assets,{recursive:true})
await build({
 root:web,mode:'production',envDir:false,configFile:false,publicDir:'public',logLevel:'warn',
 plugins:[{name:'separate-data',enforce:'pre',transform(_src,id){
  if(path.resolve(id)===path.resolve(web,'src/entries.js'))return {code:'export default window.__XY_DATA__',map:null}
 }}],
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
const python=process.env.XY_BUILD_PYTHON||['.venv/Scripts/python.exe','.venv/bin/python','.runtime/python.exe'].map(f=>path.join(root,f)).find(existsSync)||'python'
if(!js.includes('window.__XY_DATA__'))throw Error('独立数据入口缺失')
execFileSync(python,['-X','utf8','-B','-c','from app.bundles import render,ROOT;render(ROOT,'+(quick?'True':'False')+')'],{cwd:root,windowsHide:true,stdio:'inherit'})
if(!quick)console.log('离线单文件已生成',((await stat(path.join(root,'行遇-离线体验.html'))).size/1048576).toFixed(1),'MB')
