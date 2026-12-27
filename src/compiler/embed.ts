import type { Task } from '../spec/types.js'
import type { Report } from '../core/runtime.js'
import { escapeHtml } from './artifacts.js'
import { comparisons, publicTitle } from './evidence-view.js'

function challenge(task: Task, report: Report) {
  if (task.id!==report.task || task.adapter!==report.adapter) throw new Error('The run belongs to another task')
  const rows = comparisons(task,report)
  const steps = report.evidence.filter(e=>e.step>0).map(e=>({
    id:e.id, action:e.action,
    // Only known demo receipts ever become public. External response text stays local.
    receipt: e.observed.toast==='已下单成功' ? 'placed' :
      e.observed.toast==='已保存' ? 'saved' : e.observed.toast==='已刷新' ? 'refreshed' :
      task.adapter==='team-console' && e.action==='invite' ? 'invited' : 'recorded'
  }))
  return { steps, status: report.status, rows:rows.slice(0,4) }
}

export function iframeSnippet(task: Task) {
  return '<iframe src="./embed.html" title="'+escapeHtml(publicTitle(task.title.en))+
    '" width="100%" height="624" loading="lazy" sandbox="allow-scripts" referrerpolicy="no-referrer" style="border:0"></iframe>'
}

const style = `
*{box-sizing:border-box}
:root{color-scheme:light;--ink:#132e28;--muted:#526862;--line:#d7e3dc;--green:#075f4b;--paper:#fffefa}
body{margin:0;padding:10px;background:transparent;color:var(--ink);font:15px/1.4 system-ui,-apple-system,sans-serif}
main{max-width:690px;margin:auto;background:var(--paper);border:1px solid var(--line);border-radius:18px;overflow:hidden;box-shadow:0 5px 20px #163c2a09}
header,.row,footer,.steps,.buttons{display:flex;align-items:center;gap:9px}
header{padding:12px 20px;border-bottom:1px solid var(--line)}
header strong{font-size:16px;letter-spacing:-.5px;margin-right:auto}
svg{display:block;flex:none}
button{font:inherit;font-weight:620;color:inherit;cursor:pointer;border-radius:9px;border:1px solid var(--line);padding:10px 13px;background:#fff;transition:background-color .15s}
button:hover{background:#edf5ef}button:focus-visible{outline:3px solid #16775e;outline-offset:3px}
header button{padding:6px 10px;font-size:13px;background:transparent}
section{padding:20px 24px}
h1{font-size:clamp(22px,4vw,30px);line-height:1.12;letter-spacing:-.9px;margin:0 0 14px;overflow-wrap:anywhere}
p{margin:0}small,.muted{color:var(--muted);font-size:13px}
.steps{gap:5px;margin-bottom:12px}
.steps i{height:4px;flex:1;min-width:0;border-radius:10px;background:#dce6e1}
.steps i.done{background:#168264}
#receipt{justify-content:space-between;background:#eaf5ee;border-radius:10px;padding:13px 15px;min-height:56px;flex-wrap:wrap}
#message{display:flex;gap:8px;align-items:center;color:var(--green);font-weight:650}
#stage{margin:16px 0 0}
.buttons{align-items:stretch;flex-wrap:wrap;margin-top:12px}
.buttons button{flex:1;min-width:75px}
.primary,.primary:hover{background:var(--green);color:white;border-color:transparent}
.primary:hover{background:#074c3d}
table{border-collapse:collapse;width:100%;table-layout:fixed;margin:8px 0 12px;font-variant-numeric:tabular-nums}
td,th{text-align:left;padding:8px 5px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
th{font-size:12px;font-weight:550;color:var(--muted)}td{font-size:14px;font-weight:650}
td:first-child,th:first-child{width:44%}td:first-child{font-weight:500}
code{font:12px/1.4 ui-monospace,monospace;color:var(--muted)}
#feedback{margin-top:12px;color:#a0351b;font-weight:600}
#feedback:empty{display:none}.right{color:var(--green)!important}
.bad{color:#a0351b;background:#fff2e9}
footer{justify-content:space-between;font-size:12px;padding:10px 22px;color:var(--muted);background:#f4f6f2;border-top:1px solid var(--line)}
details{max-width:690px;margin:18px auto;color:var(--muted)}summary{cursor:pointer;font-weight:600}
textarea{display:block;width:100%;height:100px;resize:vertical;border:1px solid var(--line);background:white;border-radius:8px;color:var(--ink);padding:12px;margin:8px 0}
body.direct{padding-top:clamp(12px,7vh,72px);background:#f7f5f0;min-height:100vh}
[hidden]{display:none!important}
@media(max-width:460px){body{padding:4px}section{padding:16px 14px}header,footer{padding:10px 14px}
button{padding:10px 6px;font-size:14px}.steps{gap:2px}td{font-size:13px}td,th{padding:7px 3px}}
@media(prefers-reduced-motion:reduce){*{transition:none}}
`

// Keep the embed independent of the SDK, browser storage, network and host page.
const script = `
'use strict';
const data=JSON.parse(document.getElementById('data').textContent);
const el=id=>document.getElementById(id);
let zh=location.hash==='#zh'||(!location.hash && navigator.language.startsWith('zh'));
let current=0,step=0,review=false,solved=false,wrong=false;
const t=(en,cn)=>zh?cn:en;
function button(label,click,primary=false){
  const b=document.createElement('button');
  b.type='button'; b.textContent=label; b.onclick=click;
  if(primary)b.className='primary';
  el('buttons').append(b);
}
function reset(){step=0;review=solved=wrong=false;draw()}
function draw(){
  const run=data.runs[current], item=run.steps[step-1],next=run.steps[step];
  document.documentElement.lang=zh?'zh-CN':'en';
  el('lang').textContent=t('中文','English');
  el('reset').textContent=t('Reset','重来');
  el('title').textContent=zh?data.title.zh:data.title.en;
  el('source').textContent=t('Recorded exercise','实训回放');
  el('embed-label').textContent=t('Embed this exercise','嵌入这个练习');
  el('copy').textContent=t('Copy iframe','复制嵌入代码');
  if(!el('share').hidden) updateSnippet();
  el('snippet').setAttribute('aria-label',el('copy').textContent);
  el('case').textContent=t('Case ','案例 ')+(current+1)+' / '+data.runs.length;
  el('progress').replaceChildren();
  for(let i=0;i<=run.steps.length;i++){
    const mark=document.createElement('i');
    if(i<step || review)mark.className='done';
    el('progress').append(mark);
  }
  const receipts={
    placed:t('Order placed','已下单成功'),saved:t('Saved','已保存'),refreshed:t('Refreshed','已刷新'),
    invited:t('Viewer invited successfully','邀请只读成员成功'),recorded:t('Step recorded','操作已记录')
  };
  const actions={
    submit_order:t('Submit order','提交订单'),retry_webhook:t('Retry webhook','重投 Webhook'),
    save_record:t('Save record','保存记录'),refresh_workspace:t('Refresh workspace','刷新工作区'),
    open_menu:t('Open invitation menu','打开邀请菜单'),invite:t('Invite viewer','邀请只读成员'),
    add:t('Add one item','加入一件商品'),reload:t('Reload','刷新')
  };
  el('message').textContent=item?'✓  '+receipts[item.receipt]:t('Ready to replay','准备开始');
  el('step').textContent=(item?item.id+' · ':'')+step+' / '+run.steps.length;
  el('table').hidden=!review;
  el('buttons').replaceChildren();
  el('feedback').textContent='';
  el('feedback').className='';
  if(!review){
    el('question').textContent=next?t('Replay the steps. Can you trust the confirmation?','重放操作，判断成功提示是否可信。'):
      t('The interface says it is done. What did the app save?','界面已确认，实际保存了什么？');
    button(next?(Object.hasOwn(actions,next.action)?actions[next.action]:next.action.replaceAll('_',' '))+'  →':
      t('Inspect saved state  →','查看保存结果  →'),()=>{if(next)step++;else review=true;draw()},true);
    return;
  }
  el('question').textContent=solved?t('Evidence checked','证据核对完成'):t('Which verdict fits the evidence?','这次操作应该如何判定？');
  el('fact').textContent=t('Evidence','证据'); el('expected').textContent=t('Expected','预期'); el('actual').textContent=t('Observed','实际');
  el('rows').replaceChildren();
  const names={
    charge_count:t('Charges','扣款次数'),charged_cents:t('Charged (cents)','扣款金额（分）'),deliveries:t('Deliveries','投递次数'),
    observedEvents:t('Forbidden event','禁止事件'),role_after_reload:t('Saved role','保存的角色'),member_count:t('New members','新增成员'),
    other_tenant_unchanged:t('Peer unchanged','其他租户未变'),foreign_rows_visible:t('Foreign rows','跨租户记录'),
    visible_count:t('Visible rows','可见记录'),saved:t('Saved','已保存'),refreshed:t('Refreshed','已刷新')
  };
  const terms={
    none:t('None','无'),true:t('Yes','是'),false:t('No','否'),
    'payment.duplicate':t('Duplicate','重复扣款'),
    'tenant.foreign_write':t('Peer write','越权写入'),'tenant.foreign_read':t('Peer read','越权读取'),
    'event log':t('Event log','事件记录'),required:t('Required','必需')
  };
  const word=value=>Object.hasOwn(terms,value)?terms[value]:value;
  for(const r of run.rows){
    const tr=el('rows').insertRow();
    const field=tr.insertCell();
    field.textContent=(Object.hasOwn(names,r.field)?names[r.field]:r.field.replaceAll('_',' '))+' ';
    const ref=document.createElement('code');ref.textContent=r.evidence;field.append(ref);
    tr.insertCell().textContent=word(r.expected);
    tr.insertCell().textContent=word(r.actual)+(r.kind==='violation' && r.expected===r.actual?t(' (changed)','（不同）'):'');
    if(solved && r.kind!=='match')tr.className='bad';
  }
  const answers={passed:t('Pass','通过'),failed:t('Fail','失败'),unverified:t('Unverified','证据不足')};
  if(solved){
    el('feedback').className='right';
    el('feedback').textContent=answers[run.status]+' · '+(run.status==='passed'?
      t('All required checks matched.','所有必需证据均符合预期。'):run.status==='failed'?
      t('A stored value or event contradicts a rule.','保存结果或事件记录违反了规则。'):
      t('A required observation is missing.','缺少必需的观察记录。'));
    button(data.runs.length>1?t('Next case  →','下一题  →'):t('Replay','再试一次'),()=>{
      current=(current+1)%data.runs.length;reset()
    },true);
  }else{
    for(const [key,label] of Object.entries(answers))button(label,()=>{
      solved=key===run.status;wrong=!solved;draw()
    });
    if(wrong)el('feedback').textContent=t('Try again. Check the values and look for missing receipts.','再试一次。核对数值，留意缺失的证据。');
  }
}
el('lang').onclick=()=>{zh=!zh;draw()};
el('reset').onclick=reset;
function updateSnippet(){
  const source=new URL(location.href);
  source.search='';source.hash=zh?'zh':'en';
  const frame=document.createElement('iframe');
  frame.setAttribute('src',/^https?:$/.test(source.protocol)?source.href:'./embed.html');
  frame.title=zh?data.title.zh:data.title.en;frame.width='100%';frame.height='624';frame.loading='lazy';
  frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.style.border='0';
  el('snippet').value=frame.outerHTML;
}
if(window.self===window.top){
  document.body.className='direct';
  el('share').hidden=false;
  el('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(el('snippet').value);el('copy').textContent=t('Copied','已复制')}
    catch{el('snippet').focus();el('snippet').select();el('copy').textContent=t('Selected · copy now','已选中，请复制')}
  };
}
draw();
`

export function embedHtml(task: Task, reports: Report[]) {
  if (!reports.length) throw new Error('Provide a graded run for the exercise')
  const data = JSON.stringify({
    title:{ en:publicTitle(task.title.en),zh:publicTitle(task.title.zh) },
    runs:reports.map(report=>challenge(task,report))
  }).replaceAll('<','\\u003c').replaceAll('&','\\u0026')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>TaskProof · ${escapeHtml(publicTitle(task.title.en))}</title><style>${style}</style></head>
<body><main><header>
<svg aria-hidden="true" width="25" height="25" viewBox="0 0 28 28"><rect width="28" height="28" rx="7" fill="#075f4b"/><path d="m7 14 5 5 9-10" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
<strong>TaskProof</strong><button type="button" id="lang"></button><button type="button" id="reset"></button>
</header><section><h1 id="title"></h1><div class="steps" id="progress" aria-hidden="true"></div>
<div class="row" id="receipt" aria-live="polite"><span id="message"></span><code id="step"></code></div>
<div id="stage"><p id="question"></p><table id="table" hidden>
<thead><tr><th id="fact"></th><th id="expected"></th><th id="actual"></th></tr></thead><tbody id="rows"></tbody>
</table><div id="buttons" class="buttons"></div><p id="feedback" role="status"></p></div>
<noscript>Enable JavaScript to replay the exercise. 请启用 JavaScript 参与练习。</noscript>
</section><footer><span id="source"></span><span id="case"></span></footer></main>
<details id="share" hidden><summary id="embed-label"></summary><textarea id="snippet" readonly></textarea><button type="button" id="copy"></button></details>
<script id="data" type="application/json">${data}</script><script>${script}</script></body></html>`
}

export function previewSvg(task: Task, report: Report) {
  const row = comparisons(task,report)[0]
  const text = (s:string,n:number) => escapeHtml([...s].length>n ? [...s].slice(0,n-1).join('')+'…' : s)
  const verdict = {passed:'Passed',failed:'Failed',unverified:'Unverified'}[report.status]
  const color = report.status==='failed'?'#9E341F':report.status==='passed'?'#075F4B':'#764C0E'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 206" width="800" height="206" role="img" aria-labelledby="title">
<title id="title">TaskProof · ${text(task.id,50)} · ${verdict}</title>
<rect x="1" y="1" width="798" height="204" rx="19" fill="#FFFDF7" stroke="#C9DCD1" stroke-width="2"/>
<g font-family="system-ui,sans-serif" fill="#132E28">
<rect x="27" y="24" width="28" height="28" rx="8" fill="#075F4B"/>
<path d="m34 38 5 5 9-10" stroke="#FFF" stroke-width="3" stroke-linecap="round" fill="none"/>
<text x="65" y="45" font-weight="700" font-size="20">TaskProof</text>
<text x="774" y="44" text-anchor="end" font-size="16" font-weight="650" fill="${color}">${verdict} · ${text(row?.evidence ?? '—',10)}</text>
<text x="27" y="96" font-size="29" font-weight="700">${text(publicTitle(task.title.en),32)}</text>
<path d="M27 117H773" stroke="#DCE6DF"/>
<text x="27" y="144" font-size="14" fill="#526862">${text(row?.field ?? 'evidence',22)}</text>
<text x="27" y="178" font-size="21" font-weight="630">Expected ${text(row?.expected ?? '—',11)}</text>
<text x="315" y="178" font-size="21" font-weight="630" fill="${color}">Observed ${text(row?.actual ?? '—',11)}</text>
<rect x="597" y="135" width="176" height="48" rx="11" fill="#075F4B"/>
<text x="685" y="166" font-size="18" font-weight="650" text-anchor="middle" fill="#FFF">Try it yourself →</text>
</g></svg>`
}
