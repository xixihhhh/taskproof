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
export function walkthrough(task: Task) {
  const durationMs = task.guide.length*3000+1000
  const generated = '2026-12-27T00:00:00.000Z'
  const width = 1280, height = 720
  const zoomClips = task.guide.map((g,i)=>({
    id:'z'+i, startMs:i*3000+300, endMs:i*3000+2800, scale:1.45, focusX:g.focus[0], focusY:g.focus[1],
    followCursor:false, springPreset:'smooth'
  }))
  const keystrokes = task.guide.flatMap((g,i)=>g.keys ? [{
    id:'key'+i, startMs:i*3000+1400,endMs:i*3000+2300,keys:g.keys,label:g.anchor,
    position:'bottom-center',variant:'shortcut'
  }] : [])
  const events = task.guide.flatMap((g,i)=>[
    {kind:'click',tMs:i*3000+900,x:g.focus[0],y:g.focus[1]},
    ...(g.keys ? [{kind:'keydown',tMs:i*3000+1400,key:g.keys.at(-1),modifiers:g.keys.slice(0,-1)}] : [])
  ])
  return {
    schemaVersion:'1.0', id:'taskproof-'+task.id,name:task.title.en,createdAt:generated,updatedAt:generated,
    source:{ width,height,durationMs,fps:30,syntheticDemo:false },
    stage:{
      aspectRatio:'16:9',paddingPct:8,cornerRadius:16,shadowStrength:0.55,windowFrame:'macos',
      windowTitle:task.title.en,wallpaperPreset:'alpine-slate',backgroundHex:'#14161A',
      motionBlurStrength:0.35,cursorScale:1.25,cursorVisible:true,
      clickRippleColor: typeof task.style?.accent === 'string' && /^#[\da-f]{6}$/i.test(task.style.accent) ? task.style.accent : '#047857'
    },
    videoSegments:[{id:'seg-1',startMs:0,endMs:durationMs,sourceInMs:0,muted:false,speed:1,label:'Reference capture'}],
    zoomClips,keystrokes,
    webcam:{enabled:false,corner:'bottom-right',shape:'squircle',sizePct:16,shrinkOnZoom:true,shrinkScale:0.68,
      mirror:true,borderColor:'rgba(255, 255, 255, 0.22)',shadow:true},
    audio:{sampleRate:48000,waveformPeaks:[],silenceRegions:[],captions:[],volume:1,muted:false,silenceCutEnabled:false},
    cursorTrack:{version:'1.0',sourceWidth:width,sourceHeight:height,durationMs,events}
  }
}
