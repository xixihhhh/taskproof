import { escapeHtml as safe } from '../src/compiler/artifacts.js'
export type Lang = 'en' | 'zh'
export const repo='https://github.com/xixihhhh/taskproof'
export const site='https://xixihhhh.github.io/taskproof/'
export const logo='<svg aria-hidden="true" viewBox="0 0 40 40" width="36" height="36"><path fill="#14161A" d="M1 1H39V39H1Z"/><path fill="#fff" d="M7 10H33V15H7ZM17 16H23V31H17Z"/><path fill="#19BC83" d="m21 24 4 4 9-10 3 3-12 13-7-7Z"/></svg>'
const paths: Record<string,string>={
  check:'M4 12l5 5 11-11',
  x:'m6 6 12 12M18 6 6 18',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  play:'m7 4 12 8-12 8Z',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  plus:'M12 4v16M4 12h16',
  launch:'M6 18 18 6M7 6h11v11',
  doc:'M5 3h10l4 4v14H5zM14 3v5h5m-11 4h8m-8 4h6',
  book:'M3 4h5q4 0 4 3 0-3 4-3h5v15h-5q-4 0-4 2 0-2-4-2H3zM12 7v14',
  file:'M4 4h16v16H4zM4 10h16M4 15h16M10 10v10',
  group:'M3 20v-2c0-3 3-5 6-5s6 2 6 5v2m2-7c2 0 4 2 4 5v2M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M16 4a3 3 0 0 1 0 6',
  sound:'M3 10v4M7 6v12M12 3v18M17 8v8M21 10v4',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  warning:'M12 3 2 21h20zM12 9v5m0 3v.4',
  audit:'M4 5h16v14H4zM7 9l3 3-3 3m6 0h4',
  record:'M4 6h11v12H4zM15 10l6-4v12l-6-4',
  dot:'M12 4a8 8 0 1 0 .01 0M12 8v5m0 3v.1'
}
export const icon=(id:string)=>'<svg aria-hidden="true" viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>'
export const tr=(lang:Lang)=>(en:string,zh:string)=>lang==='zh'?zh:en
export const headings=(lang:Lang)=>{
  const t=tr(lang)
  return {
    title:t('TaskProof — State-graded practice for humans and AI agents','TaskProof — 人与 AI Agent 共用的实训与状态判分'),
    description:t('Write one task.yaml. Practice in the browser, check persisted state, build regression evidence, bilingual guides and ScreenForge walkthrough plans.','用一份 task.yaml 编译互动练习、状态回归报告、双语指南和 ScreenForge 演示工程。支持浏览器离线练习和本地 SQLite 判分。')
  }
}
export function pageHeader(lang: Lang, standalone: boolean) {
  const t=tr(lang)
  return '<header class="nav"><div class="brand">'+logo+'TaskProof<small>v0.3.1</small></div><nav>'+
    '<button data-do="language" id="language" lang="'+t('zh-CN','en')+'">'+t('中文','English')+'</button>'+
    (standalone?'':'<a href="'+repo+'" target="_blank" rel="noopener">GitHub '+icon('launch')+'</a>')+'</nav></header>'
}
export function staticInfo(lang:Lang, standalone=false, base=lang==='zh'?'../':'./') {
  const t=tr(lang)
  return '<section class="notes"><div><h2>'+t('One task, four outputs','一个任务，四种交付')+'</h2><p>'+
    t('TaskProof turns one task.yaml into a resettable exercise, a state-graded regression report, a bilingual guide and an editable ScreenForge camera plan. Humans and AI agents can take different routes to the same business outcome.',
    'TaskProof 把一份 task.yaml 编译成可重置练习、按实际状态判分的回归报告、双语指南和可编辑的 ScreenForge 镜头计划。人和 AI Agent 可以通过不同路径完成同一个目标。')+
    '</p></div><div><h2>'+t('What this proves','练习的验证范围')+'</h2><p>'+
    t('This browser runs bounded local examples and reads their saved data. No real mail is sent. The CLI replays in SQLite. Neither mode certifies an external product. A walkthrough is a plan and needs your own recording.',
      '浏览器只运行本地样板并回读保存的数据，不会发送邮件。命令行在 SQLite 中重放。两种模式都不能证明外部产品已经通过。演示工程需要另配录屏。')+'</p></div></section>'+
    (standalone?'':'<footer><a href="'+base+'embed.html'+t('#en','#zh')+'">'+t('Try the payment challenge','挑战支付防重扣')+'</a><a href="'+repo+'/blob/main/examples/team-console/task.yaml">task.yaml '+icon('launch')+'</a><a href="'+repo+'/blob/main/README'+t('','.zh-CN')+'.md">'+t('Documentation','使用文档')+'</a><a href="'+repo+'/releases/tag/v0.3.1">'+t('Download CLI','下载命令行工具')+'</a><a href="'+repo+'/blob/main/LICENSE">MIT</a></footer>')
}
export function noScriptPage(lang:Lang) {
  const t=tr(lang)
  return pageHeader(lang,false)+'<section class="intro"><h1>'+safe(t('Two green toasts. Only one passes.','两个成功提示，只有一个通过。'))+'</h1></section><h2>'+
    t('Check the saved role after inviting a viewer','邀请只读成员后，核对保存的角色')+'</h2><p>'+
    t('Both releases show a successful invitation. The old release saves an administrator. The fixed release saves a viewer. Try the menu or import a CSV to verify either path.','两个版本都显示邀请成功，旧版却把只读成员存成了管理员。通过邀请菜单或批量导入亲自验证。')+
    '</p><noscript>'+t('Enable JavaScript to run the lab, or use the CLI linked below.','启用 JavaScript 或使用下方的命令行工具。')+'</noscript>'+staticInfo(lang)
}
