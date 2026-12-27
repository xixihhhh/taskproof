import type { Task } from '../spec/types.js'
import { explainFinding, type Report } from '../core/runtime.js'

export function escapeHtml(text: string) {
  return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&apos;')
}
export function guideMarkdown(task: Task, lang: 'en'|'zh') {
  const text = (s: string) => escapeHtml(s).replace(/[\r\n]+/g,' ').replace(/([\\*_[\]`])/g,'\\$1')
  return ['# '+text(task.title[lang]), '', task.id, '',
    ...task.guide.map((step,i)=>(i+1)+'. '+text(step.copy[lang])+' · `'+step.anchor+'`'), '',
    lang === 'zh' ? '这是示范路径。系统按记录的业务状态判分。' :
      'This is one example route. Grading uses observed application state.', ''].join('\n')
}
export function reportMarkdown(report: Report) {
  const events = report.evidence.some(e => e.observedEvents !== undefined)
  const cell = (value:unknown) => escapeHtml(JSON.stringify(value)).replaceAll('|','&#124;')
  return ['# '+report.task+' · '+report.status, '', report.release, '',
    ...report.findings.map(f=>'- '+escapeHtml(explainFinding(f))), '',
    '| Evidence | Step | Action | Observed |'+(events?' Event log |':''),'|---|---:|---|---|'+(events?'---|':''),
    ...report.evidence.map(e=>'| '+e.id+' | '+e.step+' | '+e.action+' | '+
      cell(e.error ?? e.observed)+' |'+(events?' '+cell(e.observedEvents ?? null)+' |':'')), ''].join('\n')
}
export function junit(report: Report) {
  const failed = report.status === 'failed'
  const unknown = report.status === 'unverified'
  const detail = escapeHtml(report.findings.map(explainFinding).join('\n')).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
  const tag = unknown ? 'error' : 'failure'
  return '<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="TaskProof" tests="1" failures="'+
    Number(failed)+'" errors="'+Number(unknown)+'"><testcase classname="'+escapeHtml(report.adapter)+
    '" name="'+escapeHtml(report.task)+'">'+(failed || unknown ?
      '<'+tag+' message="'+report.status+'">'+detail+'</'+tag+'>' : '')+'</testcase></testsuite>\n'
}
export { walkthrough } from './walkthrough.js'
