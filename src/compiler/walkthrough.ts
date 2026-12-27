import type { Task, Step } from '../spec/types.js'
import type { Evidence, Report } from '../core/runtime.js'
import { comparisons, publicTitle } from './evidence-view.js'

type Camera = { focus: [number,number]; width: number; height: number }

function observedCamera(entry: Evidence): Camera | undefined {
  const hints = entry.observed.taskproof_capture
  if (hints === undefined) return
  if (hints && typeof hints==='object' && !Array.isArray(hints)) {
    const {width,height,focus} = hints
    if (typeof width==='number' && Number.isInteger(width) && width>0 && width<=16384 &&
        typeof height==='number' && Number.isInteger(height) && height>0 && height<=16384 &&
        Array.isArray(focus) && focus.length===2 && focus.every(n=>typeof n==='number' && n>=0 && n<=1))
      return {width,height,focus:focus as [number,number]}
  }
  throw new Error('Invalid taskproof_capture coordinates at '+entry.id)
}

function guideFor(task: Task, entry: Evidence): Step | undefined {
  const step = task.guide[entry.step-1]
  return step?.anchor===entry.action ? step : task.guide.find(g=>g.anchor===entry.action)
}

function shortcut(keys?: string[]) {
  if (!keys?.length) return
  const tail = keys.at(-1)!
  const modifiers = keys.slice(0,-1)
  if (!modifiers.every(value => ['Meta','Ctrl','Alt','Shift'].includes(value))) return
  if (/^(Enter|Escape|Tab|Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Home|End|Delete|Backspace)$/.test(tail) ||
      (modifiers.some(m => m==='Meta'||m==='Ctrl') && /^[A-Za-z0-9]$/.test(tail))) return keys
}

export function walkthrough(task: Task, report?: Report) {
  if (report && (report.task!==task.id || report.adapter!==task.adapter)) throw new Error('The run belongs to another task')
  // The public SDK also supports a guide-only camera plan before a run exists.
  const steps: Evidence[] = report
    ? report.evidence.filter(e => e.step>0 || report.findings.some(f=>f.evidence===e.id))
    : task.reference.map((a,i)=>({id:'',step:i+1,action:a.type,observed:{}}))
  const cameras = steps.map(observedCamera)
  const {width,height} = task.capture ?? cameras.find(Boolean) ?? {width:1280,height:720}
  if (cameras.some(c=>c && (c.width!==width || c.height!==height)))
    throw new Error('Use a single source frame size for all walkthrough steps and masks')
  const generated = '2026-12-27T00:00:00.000Z'
  const title = publicTitle(task.title.en)
  const zoomClips: { id:string; startMs:number; endMs:number; scale:number; focusX:number; focusY:number;
    followCursor:boolean; springPreset:'snappy'|'smooth'; label:string }[] = []
  const keystrokes: { id:string; startMs:number; endMs:number; keys:string[]; label:string;
    position:'bottom-center'; variant:'shortcut' }[] = []
  const events: { kind:'click'|'keydown'; tMs:number; x?:number; y?:number; key?:string; modifiers?:string[] }[] = []
  const captions: { id:string; startMs:number; endMs:number; text:string }[] = []
  let time = 0
  let previous: [number,number] = [0.5,0.5]
  for (const [i,entry] of steps.entries()) {
    const guide = guideFor(task,entry)
    const focus = cameras[i]?.focus ?? guide?.focus ?? previous
    previous = focus
    const rows = report ? comparisons(task,report,entry) : []
    const failed = rows.some(r=>r.kind==='violation')
    const missing = rows.some(r=>r.kind==='missing')
    const label = [entry.id,entry.action,failed?'failed':missing?'unverified':''].filter(Boolean).join(' · ')
    const lines = rows.slice(0,4).map(row =>
      `${row.evidence} · ${row.field} · expected ${row.expected} · database ${row.actual}` +
      (row.kind==='missing'?' · unverified':row.kind==='violation'?' · failed':''))
    if (report && !lines.length) lines.push(label)
    const duration = rows.length ? 1400+lines.length*2300 : 3000
    zoomClips.push({ id:'z'+i, startMs:time+300, endMs:time+duration-200, scale:failed?1.95:missing?1.65:1.45,
      focusX:focus[0], focusY:focus[1], followCursor:false, springPreset:failed?'snappy':'smooth', label })
    if (!['reset','reload'].includes(entry.action))
      events.push({kind:'click',tMs:time+900,x:focus[0],y:focus[1]})
    const keys = shortcut(guide?.keys)
    if (keys) {
      keystrokes.push({id:'key'+i,startMs:time+1400,endMs:time+2300,keys,label:entry.action,
        position:'bottom-center',variant:'shortcut'})
      events.push({kind:'keydown',tMs:time+1400,key:keys.at(-1),modifiers:keys.slice(0,-1)})
    }
    for (const [j,text] of lines.entries()) {
      const startMs = time+(rows.length?1050:600)+j*2300
      captions.push({ id:'cue-'+i+'-'+j,startMs,endMs:startMs+2200,text })
    }
    time += duration
  }
  const durationMs = time + 1000
  const redactionMasks = (task.capture?.masks ?? []).map(({x,y,width,height},i)=>({
    id:'source-mask-'+(i+1), x,y,width,height, color:'#152C2A'
  }))
  return {
    schemaVersion:'1.0' as const, id:'taskproof-'+task.id,name:title,createdAt:generated,updatedAt:generated,
    description:report ? 'TaskProof evidence · '+report.status+' · attach a matching source recording' : 'TaskProof reference plan',
    source:{width,height,durationMs,fps:30,syntheticDemo:false},
    redactionMasks,
    stage:{
      aspectRatio:height>width?'9:16':'16:9',paddingPct:8,cornerRadius:16,shadowStrength:0.55,windowFrame:height>width?'phone':'macos',
      windowTitle:title,wallpaperPreset:'alpine-slate',backgroundHex:'#14161A',
      motionBlurStrength:0.35,cursorScale:1.25,cursorVisible:true,
      clickRippleColor: typeof task.style?.accent === 'string' && /^#[\da-f]{6}$/i.test(task.style.accent) ? task.style.accent : '#047857'
    },
    videoSegments:[{id:'seg-1',startMs:0,endMs:durationMs,sourceInMs:0,muted:false,speed:1,label:'Reference capture'}],
    zoomClips,keystrokes,
    webcam:{enabled:false,corner:'bottom-right',shape:'squircle',sizePct:16,shrinkOnZoom:true,shrinkScale:0.68,
      mirror:true,borderColor:'rgba(255, 255, 255, 0.22)',shadow:true},
    audio:{sampleRate:48000,waveformPeaks:[],silenceRegions:[],captions,volume:1,muted:false,silenceCutEnabled:false},
    cursorTrack:{version:'1.0',sourceWidth:width,sourceHeight:height,durationMs,events}
  }
}
