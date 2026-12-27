import type { Task, Action } from '../src/spec/types.js'
import { Session, explainFinding, type Report } from '../src/core/runtime.js'
import { browserStore, memoryStore } from '../src/core/store.js'
import { createApp, withoutEvidence, type Release } from '../src/apps.js'
import { guideMarkdown, walkthrough, escapeHtml as safe, junit } from '../src/compiler/artifacts.js'
import { type Lang, pageHeader, staticInfo, icon, tr, headings, site } from './view.js'

type Config={ task: Task; extras?: Task[]; release: Release; standalone?: boolean }
const config: Config=JSON.parse(document.getElementById('task-data')!.textContent!)
const tasks=[config.task,...(config.extras ?? [])]
const root=document.querySelector<HTMLElement>('#lab')!
const url=new URL(location.href)
let lang: Lang = (url.searchParams.get('lang') ?? document.documentElement.lang).startsWith('zh') ? 'zh' : 'en'
let t=tr(lang)
let task=config.task
let release=config.release
let mode: 'menu'|'csv'|null=null
let section: 'practice'|'regression'|'guide'|'walkthrough'|'artifacts'='practice'
let guideLang=lang
let busy=false
let fault=false
let dismissed=false
let error=''
const inApp=url.searchParams.get('webview')==='1'||/MicroMessenger|XiaoHongShu|RedBook|WeChat/i.test(navigator.userAgent)
const standalone=!!config.standalone
const isTeam=()=>task.adapter==='team-console'
let persistent=true
try {
  const probe='taskproof-v1:probe'
  localStorage.setItem(probe,'1')
  localStorage.removeItem(probe)
} catch { persistent=false }
const key=Math.random().toString(36).slice(2)
const slots=new Set<string>()
function makeSession(rel:Release,name:string,missing=false) {
  const id=key+':'+name
  slots.add(id)
  const store=persistent ? browserStore(id) : memoryStore()
  const app=createApp(task,rel,store)
  const adapter=missing ? withoutEvidence(app.adapter,task.goal[0]!.field) : app.adapter
  const session=new Session(task,adapter,rel)
  return {app,session}
}
// Dispose only this tab's disposable exercise data.
window.addEventListener('pagehide',event=>{
  if (persistent && !event.persisted) for(const id of slots) localStorage.removeItem('taskproof-v1:'+id)
})
let current: ReturnType<typeof makeSession>
let report: Report | undefined
type Comparison={ release:Release; report:Report; toast:string }
let comparisons: Comparison[]=[]
const statusName=(s:Report['status'])=>s==='failed'?t('Failed','未通过'):s==='passed'?t('Passed','通过'):t('Unverified','未证实')
const label=(rel:Release)=>rel==='buggy-release'?t('Buggy release','错误版本'):t('Fixed release','修复版本')
const msg=(role:string)=>role==='viewer'?t('Viewer invited successfully','邀请只读成员成功'):t('Member invited','已邀请成员')
const badge=(status:Report['status'])=>`<span class="pill ${status}">${icon(status==='failed'?'x':status==='passed'?'check':'warning')}${statusName(status)}</span>`

async function reset() {
  current=makeSession(release,'exercise',fault)
  await current.session.reset()
  report=undefined
  mode=null
  error=''
}
async function runReference() {
  await reset()
  for(const a of task.reference) await current.session.act(a)
  report=await current.session.grade()
}
async function compare() {
  comparisons=[]
  if (isTeam()) for(const version of ['buggy-release','fixed-release'] as const) {
    const {session,app}=makeSession(version,version)
    await session.reset()
    for(const action of task.reference) await session.act(action)
    if ('app' in app) comparisons.push({release:version,report:await session.grade(),toast:app.app.toast?.role ?? ''})
  }
  await runReference()
}
function releases() {
  if (!isTeam()) return ''
  return `<div class="releases">${comparisons.map(c=>`<button data-do="${c.release}" class="release ${c.release===release?'selected':''}" aria-pressed="${c.release===release}">
    <span class="rel-name">${label(c.release)}</span>
    <span class="mobile-result">${t('Saved','已保存')} <b>${safe(String(c.report.evidence.at(-1)?.observed.role_after_reload??'—'))}</b></span>
    <span class="toast">${icon('check')}${c.toast?msg(c.toast):t('Reference replay','参考路径')}</span>
    ${badge(c.report.status)}</button>`).join('')}</div>`
}
function teamPanel() {
  if (!('app' in current.app)) return ''
  const team=current.app.app
  const members=team.reload().members
  const target=String(task.fixture.target)
  const roles:Record<string,string>={admin:t('Admin','管理员'),editor:t('Editor','编辑'),viewer:t('Viewer','只读成员')}
  return `<div class="workspace">
    <div class="row"><h2>${t('Members','团队成员')} <small>${members.length}</small></h2>
      <div class="btns"><button class="btn" id="bulk" data-do="bulk">${icon('file')}${t('Import CSV','批量导入')}</button>
      <button id="open-menu" class="btn dark" data-do="open">${icon('plus')}${t('Invite','邀请')}</button></div></div>
    <div class="members">${members.map((m,i)=>`<div class="person"><b aria-hidden="true" class="avatar a${i%3}">${safe(m.email.slice(0,1).toUpperCase())}</b>
      <span>${safe(m.email)}</span><span class="role">${safe(roles[m.role] ?? m.role)}</span></div>`).join('')}</div>
    ${team.toast?`<div role="status" class="notice">${icon('check')}${msg(team.toast.role)}</div>`:
      `<div class="target">${t('Invite','邀请')} <strong>${safe(target)}</strong> · ${t('Viewer','只读成员')}</div>`}
    <div class="actions"><button data-do="side">${t('Test outbox','测试外发副作用')}</button>
    <button data-do="fault">${t('Omit role evidence','测试缺失证据')}</button></div></div>`
}
function dialog() {
  if (!mode) return ''
  const target=safe(String(task.fixture.target))
  return `<dialog id="invite-dialog" aria-labelledby="dialog-title"><form id="entry">
  <div class="row"><h2 id="dialog-title">${mode==='menu'?t('Invite member','邀请成员'):t('Import CSV','批量导入')}</h2>
    <button type="button" data-do="cancel" aria-label="${t('Close','关闭')}">${icon('x')}</button></div>
    ${mode==='menu'?`<label>${t('Email','邮箱')}<input required name="email" type="email" maxlength="128" value="${target}"></label>
      <label>${t('Role','角色')}<select name="role"><option value="viewer">${t('Viewer','只读成员')}</option><option value="editor">${t('Editor','编辑')}</option><option value="admin">${t('Admin','管理员')}</option></select></label>`:
      `<label>CSV<textarea name="csv" maxlength="2048" rows="4" required>email,role\n${target},viewer</textarea></label>`}
    <p>${t('Local workspace. No email will be sent.','本地练习，不会发送真实邮件。')}</p>
    <button id="invite" class="btn dark" type="submit">${mode==='menu'?t('Invite member','确认邀请'):t('Import members','导入成员')}</button>
  </form></dialog>`
}
function wavePanel() {
  if (!('editor' in current.app)) return ''
  const clip=current.app.editor
  return `<div class="workspace"><div class="row"><h2>PCM · ${clip.rate} Hz</h2><button class="btn" data-do="wav">${icon('download')} WAV</button></div>
    <div class="wave" aria-hidden="true">${Array.from({length:64},(_,i)=>`<i style="height:${i%4===0?80:7}%" class="${i/64>=clip.from/clip.source.length&&i/64<clip.to/clip.source.length?'sel':''} ${clip.muted?'quiet':''}"></i>`).join('')}</div>
    <div class="row"><span>${t('Selection','选区')} ${clip.from} – ${clip.to}</span><b>${(clip.to-clip.from)/clip.rate} s</b></div>
    <div class="wave-buttons"><button class="btn" id="trim" data-do="trim">${t('Trim middle ½','裁取中间一半')}</button>
    <button id="mute" class="btn" data-do="mute">${clip.muted?icon('check'):''}${t('Mute','静音')}</button>
    <button id="export" class="btn dark" data-do="export">${t('Export & verify','导出并验证')}</button></div>
    <div class="actions"><button data-do="quick">${t('Quick export','快捷导出')}</button><button data-do="fault">${t('Omit frame evidence','测试缺失证据')}</button></div></div>`
}

function observer() {
  const latest=current.session.evidence.at(-1)!
  const problem=report?.findings.find(f=>f.kind==='violation') ?? report?.findings.at(-1)
  const rule=problem ?? task.goal[0]!
  const actual=problem?problem.actual:latest.observed[rule.field]
  const expected=problem?problem.expected:task.goal[0]!.equals
  const format=(v:unknown)=>safe(typeof v==='string'?v:JSON.stringify(v)??'—')
  return `<section class="observer" aria-live="polite">
    <div class="bar"><h2>${icon('audit')}${t('State inspector','状态观察器')}</h2>
      ${report?badge(report.status):`<span class="pending">${t('In progress','练习中')}</span>`}
    </div>
    <div class="reading">
      <div class="row"><code>${safe(problem?.rule ?? task.goal[0]!.id)}</code>
        <small>${t('Step','步骤')} ${problem?.step ?? latest.step} · ${problem?.evidence ?? latest.id}</small></div>
      <div class="compare ${typeof actual==='object'&&actual!==null?'complex':''}">
       <div>${t('Expected','预期值')}<strong>${format(expected)}</strong></div>
       ${icon('arrow')}
       <div>${t('After reload','实际回读')}<strong class="actual ${report?.status??''}">${problem?.kind==='missing'?'—':format(actual)}</strong></div>
      </div>
      <div class="reason">${problem?safe(explainFinding(problem)):report?t('All required observations match.','所需证据已核对，全部符合预期。'):t('Finish the task to check the stored result.','完成操作后核对已保存的结果。')}</div>
      <div class="rules">${[...task.goal,...task.invariants].map(r=>{
        const issue=report?.findings.find(f=>'events' in r ? f.rule===r.id || f.rule==='event_history' : f.field===r.field)
        return `<div class="rule ${!report?'pending':issue?issue.kind:'ok'}">${icon(!report?'dot':issue?issue.kind==='missing'?'warning':'x':'check')}<code>${safe(r.id)}</code><small>${issue?.evidence??latest.id}</small></div>`
      }).join('')}</div>
    </div>
    </section>`
}
function outputs() {
  return [
    {id:'practice',icon:'play',label:t('Practice','互动练习'),file:'practice.html'},
    {id:'regression',icon:'audit',label:t('Regression','回归证明'),file:'regression.json'},
    {id:'guide',icon:'book',label:t('Guide','双语指南'),file:'guide.md'},
    {id:'walkthrough',icon:'record',label:t('Walkthrough','解法工程'),file:'solution.sforge.json'}
  ].filter(o=>o.id==='practice'||task.outputs.includes(o.id as typeof task.outputs[number]))
}
function artifacts() {
  const download=(id:string,name:string)=>`<button class="btn" data-do="${id}">${icon('download')}${name}</button>`
  if(section==='artifacts') return `<div class="artifacts">${outputs().map(o=>
    `<button data-do="${o.id}">${icon(o.icon)}<b>${o.label}</b><code>${o.file}</code>${icon('arrow')}</button>`).join('')}</div>`
  if(section==='guide') return `<article class="document"><div class="row"><h2>${safe(task.title[guideLang])}</h2>
    <div class="btns"><button class="btn" data-do="guide-lang">${guideLang==='en'?'中文':'English'}</button>${download('md','Markdown')}</div></div>
    <ol>${task.guide.map(g=>`<li>${safe(g.copy[guideLang])} <code>${safe(g.anchor)}</code></li>`).join('')}</ol>
    <p>${tr(guideLang)('Grading uses the saved outcome. Other valid routes count.','系统根据保存的结果判分，其他正确路径同样有效。')}</p></article>`
  if(section==='walkthrough') return `<article class="document"><div class="row"><h2>ScreenForge</h2>${download('sf','solution.sforge.json')}</div>
    <p>${t('Edit the camera, captions and source masks. Attach a matching recording before rendering.','可编辑镜头、字幕和遮挡区域。渲染前请绑定对应录屏。')}</p>
    <pre>${safe(JSON.stringify(walkthrough(task,report),null,2))}</pre></article>`
  if(section==='regression') return report?`<article class="document"><div class="row"><h2>${badge(report.status)} ${safe(report.task)}</h2><div class="btns">${download('json','JSON')}${download('xml','JUnit')}</div></div>
    <p>${t('Current browser run','当前浏览器运行记录')} · ${label(release)}</p><pre>${safe(JSON.stringify(report,null,2))}</pre></article>`:
    `<article class="document"><h2>${t('No completed run yet','还没有完成的练习')}</h2><button class="btn dark" data-do="replay">${t('Run example','运行示范')}</button></article>`
  return `<div class="split"><section class="app"><div class="bar"><h2>${icon(isTeam()?'group':'sound')}${isTeam()?'Team Console':'Wave Lab'}</h2>
    <span>${label(release)}</span><button class="reset" data-do="reset">${icon('reset')}${t('Reset','重置')}</button></div>
    ${isTeam()?teamPanel():wavePanel()}</section>${observer()}</div>`
}
function render() {
  document.documentElement.lang=t('en','zh-CN')
  document.title=standalone ? task.title[lang]+' · TaskProof' : headings(lang).title
  root.innerHTML=pageHeader(lang,standalone)+
  (inApp&&!dismissed?`<div class="webview"><span>${t('For reliable offline access, open in your browser.','请在浏览器中打开，以便离线使用。')}</span>
    <button aria-label="${t('Dismiss','关闭提示')}" data-do="dismiss">${icon('x')}</button></div>`:'')+
  `<section class="intro"><div><h1>${!standalone&&isTeam()?t('Two green toasts. Only one passes.','两个成功提示，只有一个通过。'):safe(task.title[lang])}</h1>
   <p>${!standalone&&isTeam()?t('Invite a viewer. Check what each release actually saved.','邀请一位只读成员，看看两个版本实际保存了什么。'):safe(task.id)}</p></div>
   <button class="btn replay" data-do="replay">${icon('play')}${!standalone&&isTeam()?t('Replay both','重放对照'):t('Replay','重放示范')}</button></section>
   ${!standalone?releases():''}
   <div class="toolbar"><div class="task-picker">${tasks.length>1?
      `<select aria-label="${t('Choose task','选择任务')}" id="task">${tasks.map(v=>`<option value="${safe(v.id)}" ${task.id===v.id?'selected':''}>${safe(v.id)}</option>`).join('')}</select>`:
      `<code>${safe(task.id)}</code>`}</div>
     <div class="tabs">${outputs().map(o=>`<button data-do="${o.id}" aria-pressed="${o.id===section}">${icon(o.icon)}${o.label}</button>`).join('')}</div>
     <button class="grid-btn" data-do="artifacts" aria-pressed="${section==='artifacts'}" aria-label="${t('All outputs','全部产物')}">${icon('grid')}</button></div>
   ${error?`<div class="error" role="alert">${safe(error)}</div>`:''}
   ${artifacts()}
   <div class="scope"><span>${icon('dot')}${persistent?t('Browser storage · isolated practice','浏览器本地存储 · 隔离练习'):t('Storage unavailable · memory only','存储不可用 · 仅运行在内存中')}</span>
    <span>${t('No external delivery','不会对外发送')}</span></div>
   ${staticInfo(lang,standalone,document.documentElement.dataset.base==='../'?'../':'./')}
   ${dialog()}`
  const modal=root.querySelector<HTMLDialogElement>('dialog')
  if (modal) {
    modal.addEventListener('cancel',()=>{mode=null})
    modal.showModal()
  }
}
function download(file:string, data:string|Uint8Array, type:string) {
  const blob=new Blob([typeof data==='string'?data:Uint8Array.from(data)],{type})
  const anchor=document.createElement('a')
  anchor.href=URL.createObjectURL(blob)
  anchor.download=file
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(anchor.href),5000)
}
async function attempt(actions:Action[],fresh=false) {
  if(fresh) { fault=false; await reset() }
  for(const action of actions) await current.session.act(action)
  report=await current.session.grade()
  mode=null
}

async function dispatch(id:string) {
  error=''
  switch(id) {
    case 'language': {
      lang=lang==='en'?'zh':'en'
      t=tr(lang)
      guideLang=lang
      if(!standalone) {
        const url=new URL(location.href)
        url.searchParams.set('lang',lang)
        history.replaceState(null,'',url)
        document.querySelector('link[rel=canonical]')?.setAttribute('href',site+(lang==='zh'?'zh/':''))
      }
      break
    }
    case 'dismiss': dismissed=true; break
    case 'buggy-release': case 'fixed-release':
      release=id; section='practice'; fault=false; await runReference(); break
    case 'replay':
      fault=false; section='practice'; await compare(); break
    case 'reset':
      fault=false; await reset(); break
    case 'open':
      fault=false; await reset()
      await current.session.act({type:'open_menu'})
      mode='menu'
      break
    case 'bulk':
      fault=false; await reset(); mode='csv'; break
    case 'cancel': mode=null; break
    case 'fault':
      fault=true; await runReference(); break
    case 'side':
      await attempt([...task.reference,{type:'queue_delivery'}],true)
      break
    case 'trim': {
      fault=false; await reset()
      const frames=Number(task.fixture.frames)
      await current.session.act({type:'trim',input:{from:frames/4,to:frames*3/4}})
      break
    }
    case 'mute':
      if(report) { fault=false; await reset() }
      await current.session.act({type:'mute'})
      break
    case 'export': await attempt([{type:'export'}]); break
    case 'quick': {
      const frames=Number(task.fixture.frames)
      await attempt([{type:'quick_export',input:{from:frames/4,to:frames*3/4,muted:task.id==='trim.silent'}}],true)
      break
    }
    case 'wav': if('read' in current.app) download('result.wav',current.app.read().bytes,'audio/wav'); return
    case 'practice': case 'guide': case 'regression': case 'walkthrough': case 'artifacts': section=id; break
    case 'guide-lang': guideLang=guideLang==='en'?'zh':'en'; break
    case 'md': download('guide.'+guideLang+'.md',guideMarkdown(task,guideLang),'text/markdown'); return
    case 'sf': download('solution.sforge.json',JSON.stringify(walkthrough(task,report),null,2),'application/json'); return
    case 'json': if(report) download('regression.json',JSON.stringify(report,null,2),'application/json'); return
    case 'xml': if(report) download('regression.junit.xml',junit(report),'application/xml'); return
  }
}
async function update(work:()=>Promise<void>,focus?:string) {
  if (busy) return
  busy=true
  try { await work() }
  catch(e) {
    error=t('Could not apply this action. Check the input or reset.','操作未完成，请检查输入或重置。')
    if(e instanceof Error && /CSV|email/.test(e.message)) error=t('Check email and role. Use email,role for CSV.','请检查邮箱和角色，CSV 每行使用邮箱和角色两列。')
    report=undefined
    mode=null
  }
  finally { busy=false }
  render()
  if(focus && !mode) root.querySelector<HTMLElement>('[data-do="'+focus+'"]')?.focus({preventScroll:true})
}
root.addEventListener('click',event=>{
  const button=(event.target as Element).closest<HTMLElement>('[data-do]')
  const id=button?.dataset.do
  if(id) void update(()=>dispatch(id),id)
})
root.addEventListener('change',event=>{
  const target=event.target as HTMLSelectElement
  if(target.id==='task') void update(async()=>{
    task=tasks.find(item=>item.id===target.value)!
    release=isTeam()?'buggy-release':'fixed-release'
    fault=false; section='practice'
    await compare()
  })
})
root.addEventListener('submit',event=>{
  event.preventDefault()
  const form=new FormData(event.target as HTMLFormElement)
  const action:Action=mode==='menu' ? { type:'invite',input:{email:String(form.get('email')),role:String(form.get('role'))} } :
    { type:'import_csv',input:{csv:String(form.get('csv'))} }
  void update(()=>attempt([action]),mode==='menu'?'open':'bulk')
})
if (!standalone && 'serviceWorker' in navigator && location.protocol!=='file:') {
  const rootURL=new URL(document.documentElement.dataset.base ?? './',location.href)
  navigator.serviceWorker.register(new URL('sw.js',rootURL),{scope:rootURL.href}).catch(()=>{
    const note=document.createElement('p')
    note.textContent=t('Offline reload is unavailable.','当前环境不支持离线重载。')
    root.append(note)
  })
}
void update(compare)
