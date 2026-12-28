import { build } from 'esbuild'
import { mkdirSync,readFileSync,writeFileSync,copyFileSync,chmodSync,existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { parseTask } from '../dist/src/spec/index.js'
import { replay,gradeEvidence } from '../dist/src/core/runtime.js'
import { embedHtml,iframeSnippet,previewSvg } from '../dist/src/compiler/embed.js'
import { createAdapter } from '../examples/payment-idempotency/adapter.mjs'
import { noScriptPage, headings, repo, site } from '../dist/web/view.js'

const read = f=>readFileSync(f,'utf8')
const save = (f,s)=>writeFileSync('docs/'+f,s)
for(const dir of ['docs/zh','docs/assets','dist/web']) mkdirSync(dir,{recursive:true})
chmodSync('dist/src/cli/index.js',0o755)
const [task,...extras]=['team-console/task','wave-lab/task','wave-lab/preview']
  .map(x=>parseTask(read('examples/'+x+'.yaml')))
const data=JSON.stringify({task,extras,release:'buggy-release'}).replaceAll('<','\\u003c')
await build({entryPoints:['web/lab.ts'],bundle:true,platform:'browser',format:'iife',target:'es2022',
  minify:true,charset:'utf8',outfile:'dist/web/lab.js'})
copyFileSync('web/style.css','dist/web/style.css')
for(const file of ['style.css','lab.js']) copyFileSync('dist/web/'+file,'docs/assets/'+file)
copyFileSync('src/spec/task.schema.json','docs/task.schema.json')
copyFileSync('web/favicon.svg','docs/favicon.svg')
// Rebuild the public challenge from two isolated SQLite runs without publishing raw reports.
const payment=parseTask(read('examples/payment-idempotency/task.yaml'))
const runs=[]
for(const release of ['buggy-release','fixed-release']){
  const adapter=createAdapter({task:payment,release,gradeEvidence})
  try { runs.push(await replay(payment,adapter,payment.reference,release)) }
  finally { await adapter.close() }
}
if (runs[0].status!=='failed' || runs[1].status!=='passed') throw new Error('Payment controls changed')
save('embed.html',embedHtml(payment,runs))
save('embed-preview.svg',previewSvg(payment,runs[0]))
save('iframe.html',iframeSnippet(payment).replace('src="./embed.html"','src="'+site+'embed.html"')+'\n')
for(const lang of ['en','zh']){
  const local=lang==='zh'
  const base=local?'../':'./'
  const path=local?'zh/':''
  const canonical=site+path
  const {title,description}=headings(lang)
  const graph={'@context':'https://schema.org','@graph':[
    {'@type':'SoftwareApplication','@id':site+'#app',name:'TaskProof',url:canonical,description,
      applicationCategory:'DeveloperApplication',operatingSystem:'Web, macOS, Windows, Linux',softwareVersion:'0.3.0',
      inLanguage:['en','zh-CN'],image:site+'assets/social-preview.png',offers:{'@type':'Offer',price:0,priceCurrency:'USD'}},
    {'@type':'SoftwareSourceCode','@id':site+'#code',name:'TaskProof',codeRepository:repo,
      programmingLanguage:'TypeScript',license:repo+'/blob/main/LICENSE',targetProduct:{'@id':site+'#app'}}
  ]}
  save(path+'index.html',`<!doctype html>
<html lang="${local?'zh-CN':'en'}" data-base="${base}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#F7F5F0">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="en" href="${site}">
<link rel="alternate" hreflang="zh-CN" href="${site}zh/">
<link rel="alternate" hreflang="x-default" href="${site}">
<meta property="og:type" content="website">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${site}assets/social-preview.png">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="640">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${site}assets/social-preview.png">
<link rel="icon" type="image/svg+xml" href="${base}favicon.svg">
<link rel="apple-touch-icon" href="${base}assets/icon-192.png">
<link rel="manifest" href="${base}manifest.webmanifest">
<link rel="stylesheet" href="${base}assets/style.css">
<style>
#install{max-width:1192px;margin:0 auto}
#install strong{color:var(--ink)}
#install a{text-decoration:underline}
html:lang(en) #install [lang="zh-CN"],html:lang(zh) #install [lang="en"]{display:none}
</style>
<script type="application/ld+json">${JSON.stringify(graph)}</script>
</head>
<body>
<main id="lab">${noScriptPage(lang)}</main>
<aside class="notes" id="install">
<div lang="en"><h2>Install TaskProof</h2><p><strong>Do not run <code>npx <b>taskproof</b></code> or <code>pip install <b>taskproof</b></code>.</strong> The bare names on npm and PyPI belong to third parties. Check that the release comes from <code>xixihhhh/taskproof</code>.</p><p>Use the <a href="${repo}/releases/download/v0.3.0/taskproof-0.3.0.tgz">GitHub Release .tgz</a> or <code>brew install xixihhhh/tap/taskproof</code>.</p></div>
<div lang="en"><h2>Try a preset without installing</h2><p>Open the interactive card in <a href="${base}embed.html#en">English</a> or <a href="${base}embed.html#zh">中文</a>. It replays preset cases only. To verify your own project, connect a <a href="${repo}/blob/main/README.md#bring-your-own-app">state adapter</a>.</p></div>
<div lang="zh-CN"><h2>安装 TaskProof</h2><p><strong>请勿运行裸命令 <code>npx <b>taskproof</b></code> 或 <code>pip install <b>taskproof</b></code>。</strong>npm 和 PyPI 上的同名包均属于第三方项目。安装前请确认发行包来自 <code>xixihhhh/taskproof</code> 仓库。</p><p>请使用 <a href="${repo}/releases/download/v0.3.0/taskproof-0.3.0.tgz">GitHub Release 发行包</a> 或 <code>brew install xixihhhh/tap/taskproof</code>。</p></div>
<div lang="zh-CN"><h2>零安装互动演示卡</h2><p><a href="${base}embed.html#zh">中文</a>和<a href="${base}embed.html#en">英文</a>卡片只演示预置场景。验证真实项目需接入<a href="${repo}/blob/main/README.zh-CN.md#接入自己的产品">状态适配器</a>。</p></div>
</aside>
<script type="application/json" id="task-data">${data}</script>
<script defer src="${base}assets/lab.js"></script>
</body></html>
`)
}
save('404.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found · TaskProof</title>
<main><h1>Page not found</h1><a href="${site}">Open TaskProof</a> · <a href="${site}zh/">返回实训台</a></main></html>`)
save('robots.txt','User-agent: *\nAllow: /taskproof/\nSitemap: '+site+'sitemap.xml\n')
save('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${site}</loc></url>
<url><loc>${site}zh/</loc></url>
</urlset>\n`)
save('llms.txt',`# TaskProof
> Local-first exercises and state-based regression evidence for people and AI agents.

- [Try the lab](${site})
- [中文](${site}zh/)
- [Task schema](${site}task.schema.json)
- [Preset payment exercises in English](${site}embed.html#en) · [中文](${site}embed.html#zh)
- [Install from the release archive or Homebrew](${repo}/blob/main/README.md#install-and-build)
- [Embed snippet](${site}iframe.html)
- [Examples](${repo}/tree/main/examples)
- [Agent skill](${repo}/blob/main/skills/taskproof/SKILL.md)
- [Release](${repo}/releases/tag/v0.3.0)

The bare taskproof names on npm and PyPI belong to third parties. Browser cards replay preset cases only. Connect a state adapter to verify your own project. A walkthrough plan requires a separate screen recording.
`)
save('manifest.webmanifest',JSON.stringify({
  name:'TaskProof',short_name:'TaskProof',id:'./',start_url:'./',scope:'./',display:'standalone',
  background_color:'#F7F5F0',theme_color:'#F7F5F0',
  icons:[192,512].map(n=>({src:'assets/icon-'+n+'.png',sizes:n+'x'+n,type:'image/png'}))
},null,2)+'\n')
save('.nojekyll','')
const hash=createHash('sha256').update(read('web/sw.js'))
for(const f of ['index.html','zh/index.html','embed.html','embed-preview.svg','iframe.html','assets/lab.js','assets/style.css','task.schema.json','favicon.svg',
  'manifest.webmanifest','assets/icon-192.png','assets/icon-512.png']){
  if(existsSync('docs/'+f)) hash.update(readFileSync('docs/'+f))
}
save('sw.js',read('web/sw.js').replace('__REVISION__',hash.digest('hex').slice(0,16)))

// Composite actions are downloaded as a source archive with no node_modules.
// Ship the reviewed CLI and worker so the consumer never installs or builds code.
const action = {bundle:true,platform:'node',format:'esm',target:'node22',charset:'utf8',
  legalComments:'none',metafile:true}
const directory = 'action/runtime/'
await build({...action,entryPoints:['action/gate.ts'],outfile:directory+'gate.mjs'})
await build({...action,entryPoints:['src/core/adapter-host.ts'],outfile:directory+'adapter-host.js'})
const cli = await build({...action,entryPoints:['src/cli/index.ts'],outfile:directory+'cli.mjs',minify:true,
  banner:{js:'import {createRequire} from "node:module";const require=createRequire(import.meta.url);'}})
const libraries = new Set(Object.keys(cli.metafile.inputs).filter(name=>name.startsWith('node_modules/'))
  .map(name=>name.split('/')[1]))
writeFileSync(directory+'LICENSES.txt',[...libraries].sort().map(name=>{
  const base='node_modules/'+name+'/'
  return name+' '+JSON.parse(read(base+'package.json')).version+'\n\n'+
    read(base+(name==='require-from-string'?'license':'LICENSE')).trim()
}).join('\n\n')+'\n')
