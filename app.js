'use strict';
/* Academic Job Watch / dependency-free editorial reader. No credentials or API calls are sent to the browser. */
const ui={};
const byId=(id)=>document.getElementById(id);
const esc=(x)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeLink=(x)=>{try{const u=new URL(String(x));return u.protocol==='https:'?u.href:''}catch{return ''}};
const isoDate=(text)=>String(text??'').match(/20\d{2}-\d{2}-\d{2}/)?.[0]??null;
const taipeiToday=()=>{
 const f=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'});
 const p=Object.fromEntries(f.formatToParts(new Date()).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
};
const daysUntil=(deadline)=>{
 const target=isoDate(deadline),now=taipeiToday();
 return target?Math.round((Date.parse(target+'T00:00:00Z')-Date.parse(now+'T00:00:00Z'))/86400000):null;
};
const dateDisplay=(text)=>isoDate(text)?.replaceAll('-','.')??'待確認';
function inlineMd(raw){
 const tokens=[];
 let s=esc(raw);
 s=s.replace(/`([^`]+)`/g,(_,v)=>{const i=tokens.push('<code>'+v+'</code>')-1;return '%%TOKEN'+i+'%%'});
 s=s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,(_,label,url)=>{
   const safe=safeLink(url);
   const i=tokens.push(safe?'<a href="'+esc(safe)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>':label)-1;
   return '%%TOKEN'+i+'%%';
 });
 s=s.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');
 return s.replace(/%%TOKEN(\d+)%%/g,(_,index)=>tokens[Number(index)]??'');
}
function renderMarkdown(markdown){
 const lines=String(markdown??'').split(/\r?\n/);
 let html='',list='',table=false,quote=false,paragraph=[];
 const flushP=()=>{if(paragraph.length){html+='<p>'+inlineMd(paragraph.join(' '))+'</p>';paragraph=[]}};
 const closeList=()=>{if(list){html+='</'+list+'>';list=''}};
 const closeQuote=()=>{if(quote){html+='</blockquote>';quote=false}};
 const closeTable=()=>{if(table){html+='</tbody></table>';table=false}};
 const close=()=>{flushP();closeList();closeQuote();closeTable()};
 for(const source of lines){
  const line=source.trim();
  if(!line){close();continue}
  const heading=line.match(/^(#{1,5})\s+(.+)$/);
  if(heading){close();const level=Math.min(heading[1].length+1,5);html+='<h'+level+'>'+inlineMd(heading[2])+'</h'+level+'>';continue}
  if(/^---+$/.test(line)){close();html+='<hr>';continue}
  if(line.startsWith('|')){
   if(/^\|[\s:|-]+\|?$/.test(line))continue;
   flushP();closeList();closeQuote();
   if(!table){html+='<table><tbody>';table=true}
   html+='<tr>'+line.split('|').slice(1,-1).map(cell=>'<td>'+inlineMd(cell.trim())+'</td>').join('')+'</tr>';continue;
  }
  closeTable();
  if(line.startsWith('>')){
   flushP();closeList();if(!quote){html+='<blockquote>';quote=true}
   html+='<p>'+inlineMd(line.slice(1).trim())+'</p>';continue;
  }
  closeQuote();
  const unordered=line.match(/^[-*]\s+(.+)$/),ordered=line.match(/^\d+\.\s+(.+)$/);
  if(unordered||ordered){
   flushP();const type=ordered?'ol':'ul';
   if(list!==type){closeList();list=type;html+='<'+list+'>'}
   html+='<li>'+inlineMd((ordered||unordered)[1])+'</li>';continue;
  }
  closeList();paragraph.push(line);
 }
 close();return html;
}
let DATA={jobs:[],reports:[],rules:'',latestReport:null};
const dialog=byId('detail-dialog');
let previousFocus=null;
function openDialog(label,title,html){
 previousFocus=document.activeElement;
 byId('dialog-meta').textContent=label;
 byId('dialog-title').textContent=title;
 byId('dialog-content').innerHTML=html;
 if(!dialog.open)dialog.showModal();
 byId('dialog-close').focus();
}
function closeDialog(){dialog.close()}
byId('dialog-close').addEventListener('click',closeDialog);
dialog.addEventListener('click',(e)=>{if(e.target===dialog)closeDialog()});
dialog.addEventListener('close',()=>{byId('dialog-content').textContent='';if(previousFocus?.isConnected)previousFocus.focus()});
function findReport(date){return DATA.reports.find(r=>r.date===date)}
function openReport(date,kind='full'){
 const report=findReport(date);if(!report)return;
 const summary=kind==='summary';
 const header=summary?'每日摘要':'完整搜尋報告';
 const content=renderMarkdown(summary?report.summary:report.content);
 const nav='<div class="detail-footer"><button class="button button-primary" id="switch-report" type="button">'+(summary?'閱讀完整報告':'閱讀當日摘要')+' <span aria-hidden="true">↗</span></button></div>';
 openDialog(summary?'DAILY DIGEST':'DAILY REPORT',date+' / '+header,'<div class="markdown">'+content+'</div>'+nav);
 byId('switch-report').addEventListener('click',()=>openReport(date,summary?'full':'summary'));
}
function openJob(id){
 const j=DATA.jobs.find(x=>x.id===id);if(!j)return;
 const fields=[['學校',j.school],['系所',j.department],['職級',j.position],['截止日',j.deadline],['契合評級',j.grade],['追蹤狀態',j.status],['首次發現日',j.firstSeen]];
 const official=safeLink(j.url);
 const detail='<dl class="detail-grid">'+fields.map(([title,val])=>'<dt>'+esc(title)+'</dt><dd>'+esc(val)+'</dd>').join('')+'</dl>'+
 '<p>評級為暫時的領域契合度，不等於已符合學歷、著作、證照或語言等必要資格。詳細條件請以校方公告及每日報告為準。</p>'+
 '<div class="detail-footer">'+(official?'<a class="button button-primary" href="'+esc(official)+'" target="_blank" rel="noopener noreferrer">查看官方公告 <span aria-hidden="true">↗</span></a>':'')+'</div>';
 openDialog('OPPORTUNITY / '+j.id,j.school+' · '+j.department,detail);
}
function renderHero(){
 const r=DATA.reports[0];
 if(!r){
  byId('hero-subtitle').textContent='目前尚無每日報告。';
  byId('hero-highlights').innerHTML='<li>尚無可展示的報告摘要。</li>';
  byId('hero-date-visual').textContent='—';
  byId('read-full').disabled=true;byId('read-summary').disabled=true;
  return;
 }
 const date=r.date;
 byId('hero-issue').textContent=date.replaceAll('-','');
 byId('hero-date-label').textContent=dateDisplay(date)+' / LATEST REPORT';
 byId('header-date').textContent=dateDisplay(date);
 const [y,m,d]=date.split('-');
 byId('hero-date-visual').textContent=m+'.'+d+' / '+y;
 byId('hero-subtitle').textContent=r.lead||'請查看當日完整搜尋報告。';
 byId('digest-type').textContent=r.hasIndependentSummary?'獨立摘要':'自動摘錄';
 byId('hero-highlights').replaceChildren();
 (r.highlights.length?r.highlights:['本日尚無可用重點，請查看完整報告。']).slice(0,4).forEach(t=>{
  const li=document.createElement('li');li.textContent=t;byId('hero-highlights').append(li);
 });
 byId('read-full').addEventListener('click',()=>openReport(date,'full'));
 byId('read-summary').addEventListener('click',()=>openReport(date,'summary'));
}
function renderUrgent(){
 const active=DATA.jobs.filter(j=>{const days=daysUntil(j.deadline);return days!==null&&days>=0&&days<=7}).sort((a,b)=>daysUntil(a.deadline)-daysUntil(b.deadline)).slice(0,2);
 const node=byId('priority-list');node.replaceChildren();
 if(!active.length){
  const p=document.createElement('p');p.className='priority-no-data';p.textContent='依目前追蹤總表，接下來七天沒有已列出的截止日期。未確認的資訊請查閱完整報告。';node.append(p);return;
 }
 for(const j of active){
  const btn=document.createElement('button');btn.type='button';btn.className='priority-item';
  btn.innerHTML='<span class="priority-meta"><span>DEADLINE / '+esc(dateDisplay(j.deadline))+'</span><span>剩 '+esc(daysUntil(j.deadline))+' 天 ↗</span></span>'+
   '<strong>'+esc(j.school)+'</strong><small>'+esc(j.department)+'</small>';
  btn.addEventListener('click',()=>openJob(j.id));node.append(btn);
 }
}
function sortJobs(arr,method){
 return arr.sort((a,b)=>{
  if(method==='new')return (b.firstSeen||'').localeCompare(a.firstSeen||'');
  if(method==='grade')return (a.grade||'Z').localeCompare(b.grade||'Z');
  const da=daysUntil(a.deadline),db=daysUntil(b.deadline);
  const ka=da===null?Infinity:da<0?1e7+Math.abs(da):da;
  const kb=db===null?Infinity:db<0?1e7+Math.abs(db):db;
  return ka-kb;
 });
}
function renderJobs(){
 const term=byId('search').value.trim().toLowerCase(),level=byId('level').value;
 const items=sortJobs(DATA.jobs.filter(j=>{
  const matchText=[j.school,j.department,j.position,j.grade].join(' ').toLowerCase().includes(term);
  return matchText&&(!level||String(j.grade).startsWith(level));
 }),byId('sort').value);
 const box=byId('job-list');box.replaceChildren();
 byId('jobs-empty').hidden=items.length>0;
 items.forEach(j=>{
  const btn=document.createElement('button');btn.type='button';btn.className='job-card';btn.setAttribute('aria-label','查看 '+j.school+' '+j.department+' 職缺');
  const d=daysUntil(j.deadline);
  const deadline=d===null?'截止日待確認':(d<0?'已截止 '+dateDisplay(j.deadline):'截止 '+dateDisplay(j.deadline));
  btn.innerHTML='<div class="job-card-top"><span>NO. '+esc(j.id)+' / '+esc(j.grade)+'</span><span class="job-status">'+esc(j.status)+'</span></div>'+
   '<div><h3 class="job-card-school">'+esc(j.school)+'</h3><p class="job-card-dept">'+esc(j.department)+'</p></div>'+
   '<div class="job-card-bottom"><span class="subtle">'+esc(deadline)+'</span><span>DETAILS ↗</span></div>';
  btn.addEventListener('click',()=>openJob(j.id));box.append(btn);
 });
}
function renderArchive(){
 const box=byId('report-list');box.replaceChildren();
 DATA.reports.forEach(report=>{
  const row=document.createElement('button');row.className='report-row';row.type='button';
  row.setAttribute('aria-label','閱讀 '+report.date+' 每日摘要');
  const lead=report.lead||'點擊閱讀每日摘要及完整報告。';
  row.innerHTML='<time datetime="'+esc(report.date)+'">'+esc(dateDisplay(report.date))+'</time>'+
   '<span><span class="report-row-title">'+(report.hasIndependentSummary?'每日搜尋摘要':'自動摘錄摘要')+'</span><span class="report-row-lead">'+esc(lead)+'</span></span><span class="report-row-arrow" aria-hidden="true">↗</span>';
  row.addEventListener('click',()=>openReport(report.date,'summary'));box.append(row);
 });
}
function renderMetadata(){
 const built=new Date(DATA.generatedAt);
 const formatted=!Number.isNaN(built.getTime())?new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'medium',timeStyle:'short'}).format(built):'未知';
 byId('build-time').textContent='網站資料建置：'+formatted;
 const date=DATA.latestReport||'尚無';
 const days=DATA.latestReport?daysUntil(DATA.latestReport)*-1:null;
 byId('freshness').textContent='最新報告：'+date+(days!==null&&days>2?' / 超過 2 天未更新，請確認排程':'');
}
byId('rules-button').addEventListener('click',()=>openDialog('SEARCH METHODOLOGY','搜尋規則','<div class="markdown">'+renderMarkdown(DATA.rules)+'</div>'));
for(const id of ['search','level','sort'])byId(id).addEventListener(id==='search'?'input':'change',renderJobs);
fetch('./data.json',{cache:'no-store'})
 .then(res=>{if(!res.ok)throw Error('data.json status '+res.status);return res.json()})
 .then(json=>{
  if(!Array.isArray(json.jobs)||!Array.isArray(json.reports))throw Error('Invalid data');
  DATA=json;
  renderHero();renderUrgent();renderJobs();renderArchive();renderMetadata();
 })
 .catch(err=>{console.error('Academic Job Watch failed to load:',err);byId('fatal-error').hidden=false;byId('hero-subtitle').textContent='暫時無法載入報告，請稍後重新整理。';byId('hero-highlights').textContent='資料不可用';});
