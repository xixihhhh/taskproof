import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { explain, replay, type TaskAdapter, type Report } from '../core/runtime.js'
import type { Task, Action } from '../spec/types.js'
import { escapeHtml, guideMarkdown, reportMarkdown, junit, walkthrough } from './artifacts.js'
import { embedHtml, iframeSnippet, previewSvg } from './embed.js'
export * from './artifacts.js'
export * from './embed.js'

export function practiceHtml(task: Task, release: string) {
  if (!['team-console','wave-lab'].includes(task.adapter)) throw new Error('Supply a browser renderer for your custom adapter')
  // The installed SDK uses its bundled files. Source checkouts also have the Pages build.
  const base = new URL('../../web/',import.meta.url)
  const dir = existsSync(new URL('lab.js',base)) ? base : new URL('../../docs/assets/',import.meta.url)
  const js = readFileSync(new URL('lab.js',dir),'utf8')
  const css = readFileSync(new URL('style.css',dir),'utf8')
  const data = JSON.stringify({task,release,standalone:true}).replaceAll('<','\\u003c')
  return '<!doctype html><html lang="en"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>'+
    escapeHtml(task.title.en)+'</title><style>'+css+'</style><body><main id="lab"></main>'+
    '<script id="task-data" type="application/json">'+data+'</script><script>'+
    js.replace(/<\\?\/script/gi,'<\\/script')+'</script></body></html>'
}

export type BuildOptions = {
  embed?: boolean
  walkthrough?: boolean
  actions?: Action[]
  extraCase?: Report
  practice?: typeof practiceHtml
}

export async function compile(task: Task, adapter: TaskAdapter, out: string, release='local',
  build: BuildOptions | typeof practiceHtml = {}) {
  const options = typeof build === 'function' ? {practice:build} : build
  const practice = options.practice ?? practiceHtml
  if (options.actions?.some(a=>!task.allowedActions.includes(a.type))) throw new Error('Action not allowed')
  // Rendering capability must be established before reset or any side effects.
  const html = task.outputs.includes('practice') ? practice(task,release) : undefined
  const report = await replay(task,adapter,options.actions ?? task.reference,release)
  const files = new Map<string,string>()
  const pretty = (value:unknown)=>JSON.stringify(value,null,2)+'\n'
  if (task.outputs.includes('regression')) {
    files.set('regression.json',pretty(report))
    files.set('regression.junit.xml',junit(report))
    files.set('regression.md',reportMarkdown(report))
  }
  if (task.outputs.includes('guide')) {
    files.set('guide.en.md',guideMarkdown(task,'en'))
    files.set('guide.zh-CN.md',guideMarkdown(task,'zh'))
  }
  if (options.walkthrough || task.outputs.includes('walkthrough'))
    files.set('solution.sforge.json',pretty(walkthrough(task,report)))
  if (options.embed) {
    files.set('embed.html',embedHtml(task,options.extraCase ? [report,options.extraCase] : [report]))
    files.set('embed-preview.svg',previewSvg(task,report))
    files.set('iframe.html',iframeSnippet(task)+'\n')
  }
  if (html !== undefined) files.set('practice.html',html)
  mkdirSync(out,{recursive:true})
  for (const [name,data] of files) writeFileSync(join(out,name),data)
  return { report, files:[...files.keys()], explanation:explain(report),
    ...(options.embed ? {iframe:iframeSnippet(task)} : {}) }
}
