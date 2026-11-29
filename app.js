'use strict';
const $=id=>document.getElementById(id), clone=x=>structuredClone(x), key='OrgoBingo:v1:onOff';
let data, baseline=null, selected=null, editing=null, round=null, mode='name', animation=0, busy=false, pending=null, chosen=new Set();
let onOff={}; try {onOff=JSON.parse(localStorage.getItem(key))||{};} catch {};
const filterState={set:{query:'',functionalGroups:[],skeletonCategories:[],tags:[],sort:'original'},master:{query:'',functionalGroups:[],skeletonCategories:[],tags:[],sort:'original'},add:{query:'',functionalGroups:[],skeletonCategories:[],tags:[],sort:'original'}};
let masterEditing=null;
const filterOpen={set:{},master:{},add:{}};
const structureUrl=c=>c.structureSvg+(c.structureSvg.includes('?')?'&':'?')+'v=20261119-compact-bonds';
const active=(s,id)=>onOff[s]?.[id]!==false;
function saveOnOff(){localStorage.setItem(key,JSON.stringify(onOff));}
function setActive(s,id,v){(onOff[s] ||= {})[id]=v;saveOnOff();}
function prune(sets){const allowed=new Map(sets.map(s=>[s.id,new Set(s.compoundIds)])); for(const sid of Object.keys(onOff)){if(!allowed.has(sid)){delete onOff[sid];continue;}for(const id of Object.keys(onOff[sid]))if(!allowed.get(sid).has(id))delete onOff[sid][id];}saveOnOff();}
function dirty(){return baseline && (JSON.stringify(data.compounds)!==JSON.stringify(baseline.compounds)||JSON.stringify(data.sets)!==JSON.stringify(baseline.sets));}
function refreshStatus(){ $('dirty').textContent=dirty()?'未反映の変更があります':''; $('save').disabled=!baseline||!dirty()||busy||!!pending; $('discard').disabled=!baseline||!dirty()||busy||!!pending; $('load-edit').disabled=busy||!!pending; $('check-save').hidden=!pending; }
window.addEventListener('beforeunload',e=>{if(dirty()||pending){e.preventDefault();e.returnValue='';}});
function findSet(id){return data.sets.find(s=>s.id===id);}
function fallback(){if(!findSet(selected))selected=data.sets[0]?.id||null;if(!findSet(editing))editing=data.sets[0]?.id||null;}
function mainTitle(){const set=round?round.name:findSet(selected)?.name;$('set-name').textContent=set||'ビンゴセットがありません';}
function renderChemical(node,text,formulaOnly=false,history=false){
 node.replaceChildren();for(const token of history?OrgoCore.chemicalHistoryTokens(text):OrgoCore.chemicalTokens(text,formulaOnly)){
  if(!token.subs.length){node.append(document.createTextNode(token.text));continue;}
  const span=document.createElement('span');span.className='chemical-formula';let pos=0;
  for(const sub of token.subs){span.append(document.createTextNode(token.text.slice(pos,sub.start)));const el=document.createElement('sub');el.textContent=token.text.slice(sub.start,sub.end);span.append(el);pos=sub.end;}
  span.append(document.createTextNode(token.text.slice(pos)));node.append(span);
 }
}
function renderValue(c,node){node.replaceChildren();if(!c){node.textContent='スタート';return;} if(mode==='name')node.textContent=c.nameJa;else if(mode==='properties'){const value=c.properties?.trim()?c.properties:'性質・特徴は未登録';renderChemical(node,value,false,node.id!=='value');}else{const img=document.createElement('img');img.src=structureUrl(c);img.alt=c.nameJa+'の構造式';node.append(img);}}
function renderRound(){mainTitle();$('value').classList.toggle('shuffling',!!round?.shuffling);$('value').classList.toggle('start-label',!round||!!round.completed);$('value').classList.toggle('properties-value',mode==='properties'&&!!round?.display&&!round.completed);if(round?.completed){$('value').textContent='スタートに戻る';}else renderValue(round?.display||null,$('value'));fitName();$('progress').textContent=round&&round.index>=0?`${round.index+1} / ${round.items.length}`:'';const list=$('history');list.replaceChildren();if(round)for(let i=round.index;i>=0;i--){const li=document.createElement('li');if(i===round.index)li.className='active';renderValue(round.items[i],li);list.append(li);} $('name-mode').setAttribute('aria-pressed',mode==='name');$('structure-mode').setAttribute('aria-pressed',mode==='structure');$('properties-mode').setAttribute('aria-pressed',mode==='properties');}
let fitGeneration=0;
function fitName(){const value=$('value'),generation=++fitGeneration;value.style.fontSize='';if(!round?.display||round.completed||mode==='structure')return;requestAnimationFrame(()=>{if(generation!==fitGeneration||!round?.display||round.completed||mode==='structure')return;const box=$('display'),max=parseFloat(getComputedStyle(value).fontSize),height=Math.max(1,box.clientHeight-80),width=Math.max(1,box.clientWidth-40);if(mode==='name'){const ratio=Math.min(1,width/value.scrollWidth,height/value.scrollHeight);if(ratio<1)value.style.fontSize=Math.max(12,max*ratio)+'px';return;}let low=1,high=max;for(let i=0;i<12;i++){const mid=(low+high)/2;value.style.fontSize=mid+'px';if(value.scrollWidth<=width&&value.scrollHeight<=height)low=mid;else high=mid;}value.style.fontSize=low+'px';});}
window.addEventListener('resize',fitName);
function reset(){audio.cancel();animation++;round=null;busy=false;fallback();$('message').textContent='';renderRound();}
async function start(){fallback();const set=findSet(selected);if(!set){$('message').textContent='ビンゴセットがありません。設定画面で新規作成してください。';return;}const map=new Map(data.compounds.map(c=>[c.id,c]));const items=set.compoundIds.map((id,i)=>({...clone(map.get(id)),no:i+1})).filter(c=>active(set.id,c.id));if(!items.length){$('message').textContent='表示ONの化合物がありません。設定画面で1件以上ONにしてください。';return;} busy=true;const generation=++animation; $('message').textContent='構造式を読み込み中…';try{await Promise.all(items.map(c=>new Promise((resolve,reject)=>{const im=new Image();im.onload=resolve;im.onerror=()=>reject(new Error(c.nameJa));im.src=structureUrl(c);})));if(generation!==animation)return;round={name:set.name,items:OrgoCore.shuffle(items),index:-1,display:null};$('message').textContent='';busy=false;next();}catch(e){if(generation===animation){busy=false;$('message').textContent=`構造式を読み込めません：${e.message}。再試行してください。`;}}}
const recovery=$('audio-resume');
const audio=BingoAudio.create({onRecovery:needed=>{recovery.hidden=!needed;}});
recovery.onclick=()=>audio.gestureTone(660,.1,'sine',.15);
document.addEventListener('click',e=>{if(e.target.closest('#display,#name-mode,#structure-mode,#properties-mode'))audio.prepare();},true);
document.addEventListener('visibilitychange',()=>audio.visibility());
function tone(freq,duration=.05){audio.tone(freq,duration);}
function next(){if(!data||busy)return;if(!round){tone(440);start();return;}if(round.completed){reset();return;}if(round.index>=round.items.length-1){round.completed=true;$('message').textContent=`全 ${round.items.length} 種 完了`;renderRound();return;}busy=true;round.shuffling=true;const gen=animation,target=round.items[round.index+1];let ticks=0;function step(){if(gen!==animation)return;round.display=round.items[Math.floor(Math.random()*round.items.length)];renderRound();tone(150+ticks*ticks*5);if(++ticks<12)setTimeout(step,60+ticks*12);else{round.index++;round.display=target;round.shuffling=false;busy=false;renderRound();tone(880,.25);}}step();}
$('display').onclick=next;$('reset').onclick=()=>{if(round&&!confirm('最初からやり直しますか？'))return;reset();};$('name-mode').onclick=()=>{audio.gestureTone(660,.1,'sine',.15);mode='name';renderRound();};$('structure-mode').onclick=()=>{audio.gestureTone(660,.1,'sine',.15);mode='structure';renderRound();};$('properties-mode').onclick=()=>{audio.gestureTone(660,.1,'sine',.15);mode='properties';renderRound();};$('fullscreen').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen();};
document.addEventListener('keydown',e=>{if(!data||e.isComposing||document.querySelector('dialog[open]')||/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;if(e.key===' '||e.key==='Enter'){if(document.activeElement.tagName==='BUTTON')return;e.preventDefault();audio.prepare();next();}else if(e.code==='Digit1'||e.code==='Digit2'||e.code==='Digit3'){audio.gestureTone(660,.1,'sine',.15);mode=e.code==='Digit1'?'name':e.code==='Digit2'?'structure':'properties';renderRound();}});
$('choose-set').onclick=()=>{const box=$('choices');box.replaceChildren();for(const s of data.sets){const b=document.createElement('button'),name=document.createElement('span'),mark=document.createElement('span');name.className='set-choice-name';name.textContent=s.name;mark.className='set-choice-mark';mark.textContent='✓';mark.setAttribute('aria-hidden','true');b.setAttribute('aria-pressed',s.id===selected);b.append(name,mark);b.onclick=()=>{if(s.id!==selected&&round&&!confirm('進行中のビンゴをリセットしますか？'))return;if(s.id!==selected){selected=s.id;reset();}$('selector').close();};box.append(b);}$('selector').showModal();};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();
$('settings').onclick=()=>{fallback();renderSettings();$('settings-dialog').showModal();};$('set-tab').onclick=()=>{$('set-panel').hidden=false;$('master-panel').hidden=true;};$('master-tab').onclick=()=>{$('set-panel').hidden=true;$('master-panel').hidden=false;};
function filters(kind){
 const box=$(kind+'-filters'),state=filterState[kind];box.replaceChildren();
 const wrap=document.createElement('div');wrap.className='filter';
 const input=document.createElement('input');input.type='search';input.autocomplete='off';input.name=kind+'-compound-search';input.placeholder='キーワード';input.setAttribute('aria-label','キーワード');input.value=state.query;input.onchange=()=>{state.query=input.value;if(kind==='master')renderMasterRows();else renderSettings();};
 if(kind==='master'){
  const firstRow=document.createElement('div');firstRow.className='master-filter-first-row';
  const skeleton=checks(['芳香族','脂肪族'],state.skeletonCategories,(value,on)=>{
   state.skeletonCategories=on?[...state.skeletonCategories,value]:state.skeletonCategories.filter(x=>x!==value);
   renderMasterRows();
  });
  skeleton.setAttribute('role','group');skeleton.setAttribute('aria-label','骨格分類');
  firstRow.append(input,skeleton);wrap.append(firstRow);
 }else wrap.append(input);
 for(const [key,label] of [['functionalGroups','官能基・構造の分類'],['skeletonCategories','骨格分類'],['tags','タグ']]){
  if(kind==='master'){
   if(key==='skeletonCategories')continue;
   const button=document.createElement('button');
   button.className='filter-modal-trigger';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','master-filter-dialog');
   const updateLabel=()=>{button.textContent=label+'：'+(state[key].length?state[key].length+'件':'指定なし');};
   updateLabel();
   button.onclick=()=>openMasterFilter(key,label,button,updateLabel);
   wrap.append(button);
   continue;
  }
  const disclosure=document.createElement('details');disclosure.open=!!filterOpen[kind][key];
  const summary=document.createElement('summary');summary.textContent=label+'：'+(state[key].length?state[key].join('、')+'（'+state[key].length+'件）':'指定なし');disclosure.append(summary);
  const choices=checks(data.categories[key],state[key],(v,on)=>{state[key]=on?[...state[key],v]:state[key].filter(x=>x!==v);renderSettings();},false);disclosure.append(choices);disclosure.ontoggle=()=>{filterOpen[kind][key]=disclosure.open;};wrap.append(disclosure);
 }
 const sort=document.createElement('div');sort.className='sort-choices';sort.setAttribute('aria-label','並べ替え');
 for(const [value,label] of [['original','元の順序'],['id','英語ID'],['nameJa','日本語名'],['nameEn','英語名'],['functionalGroups','官能基・構造の分類'],['skeletonCategory','骨格分類']]){const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-pressed',state.sort===value);b.onclick=()=>{state.sort=value;renderSettings();};sort.append(b);}wrap.append(sort);box.append(wrap);
}
function openMasterFilter(key,label,trigger,updateLabel){
 const dialog=$('master-filter-dialog'),options=data.categories[key];
 const choices=checks(options,filterState.master[key]);
 const inputs=[...choices.querySelectorAll('input')];
 $('master-filter-title').textContent=label;
 $('master-filter-choices').replaceChildren(choices);
 $('master-filter-choices').scrollTop=0;
 $('master-filter-all').onclick=()=>{for(const input of inputs)input.checked=true;};
 $('master-filter-none').onclick=()=>{for(const input of inputs)input.checked=false;};
 $('master-filter-apply').onclick=()=>{
  filterState.master[key]=options.filter((_,index)=>inputs[index].checked);
  updateLabel();
  renderMasterRows();
  dialog.close();
 };
 trigger.focus({preventScroll:true});
 dialog.showModal();
}
function visible(items,kind){const f=filterState[kind];return OrgoCore.sortCompounds(OrgoCore.filterCompounds(items,f),f.sort,data.categories);}
function input(value,change,disabled=false){const el=document.createElement('input');el.type='text';el.autocomplete='off';el.value=value;el.disabled=disabled;el.onchange=()=>change(el.value);return el;}
function cell(row,content){const td=document.createElement('td');if(content instanceof Node)td.append(content);else td.textContent=content;row.append(td);return td;}
function image(c){const img=document.createElement('img');img.src=structureUrl(c);img.alt=c.nameJa+'の構造式';return img;}
function checks(options,values,change,disabled=false,radioName){const box=document.createElement('div');box.className='choice-buttons';for(const v of options){const l=document.createElement('label'),c=document.createElement('input');c.type=radioName?'radio':'checkbox';if(radioName)c.name=radioName;c.checked=values.includes(v);c.disabled=disabled;if(change)c.onchange=()=>change(v,c.checked);l.append(c,document.createTextNode(v));box.append(l);}return box;}
function chemicalInput(el,formulaOnly){
 const wrap=document.createElement('span'),preview=document.createElement('span'),content=document.createElement('span');
 wrap.className='chemical-input';preview.className='chemical-input-preview';preview.setAttribute('aria-hidden','true');
 const update=()=>renderChemical(content,el.value,formulaOnly);el.addEventListener('input',update);update();
 preview.append(content);wrap.append(el,preview);return wrap;
}
function renderEditor(canEdit){
 const box=$('compound-editor');box.replaceChildren();const c=data.compounds.find(c=>c.id===masterEditing);if(!c){box.textContent='一覧から化合物を選択してください。';return;}
 const title=document.createElement('h3');title.textContent=c.nameJa;box.append(title,image(c));
 const id=document.createElement('p');id.className='muted';id.textContent='ID：'+c.id+'（変更不可）';box.append(id);
 for(const [k,label] of [['nameJa','日本語名'],['nameEn','英語名'],['formula','分子式'],['properties','性質・特徴'],['note','備考']]){
  const l=document.createElement('label');l.className='editor-field';
  const title=document.createElement('span');title.className='editor-field-label';title.textContent=label;l.append(title);
  const el=k==='note'?document.createElement('textarea'):input(c[k]||'',v=>{if(k==='properties'&&!OrgoValidation.validProperties(v)){$('edit-status').textContent='性質・特徴は30字以内（半角は0.5字）で入力してください。変更は反映されていません。';renderSettings();return;}c[k]=v;renderSettings();},!canEdit);
  el.autocomplete='off';el.name='compound-'+k;
  if(k==='note'){el.value=c.note;el.disabled=!canEdit;el.onchange=()=>{c.note=el.value;renderSettings();};}
  if(k==='properties'){
   const count=document.createElement('span'),status=document.createElement('span');count.className='property-count';count.id='property-count';
   status.className='visually-hidden';status.setAttribute('role','status');title.append(count,status);el.setAttribute('aria-describedby',count.id);
   const update=()=>{const length=OrgoValidation.propertyLength(el.value),over=length>30;count.textContent=`${length} / 30${over?' 超過':''}`;count.classList.toggle('over',over);if(over)el.setAttribute('aria-invalid','true');else el.removeAttribute('aria-invalid');const msg=over?'30字を超えています':'';if(status.textContent!==msg)status.textContent=msg;};
   el.addEventListener('input',update);update();
  }
  l.append(k==='properties'||k==='formula'?chemicalInput(el,k==='formula'):el);box.append(l);
 }
 for(const [key,label,options] of [['functionalGroups','官能基・構造の分類',data.categories.functionalGroups],['skeletonCategory','骨格分類',data.categories.skeletonCategories],['tags','タグ',data.categories.tags]]){const fs=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=label;fs.append(legend,checks(options,key==='skeletonCategory'?[c[key]]:c[key],(v,on)=>{c[key]=key==='skeletonCategory'?v:on?[...c[key],v]:c[key].filter(x=>x!==v);renderSettings();},!canEdit,key==='skeletonCategory'?'editor-skeleton':null));box.append(fs);}
}
function renderSettings(){if(!data)return;fallback();refreshStatus();filters('set');filters('master');if($('add-dialog').open)filters('add');const set=findSet(editing), sel=$('edit-set');sel.replaceChildren();for(const s of data.sets){const b=document.createElement('button');b.textContent=s.name;b.setAttribute('aria-pressed',s.id===editing);b.onclick=()=>{editing=s.id;renderSettings();};sel.append(b);}const canEdit=!!baseline&&!busy&&!pending;for(const id of ['new-set','copy-set','rename-set','delete-set','add'])$(id).disabled=!canEdit||(id!=='new-set'&&!set);
 const map=new Map(data.compounds.map(c=>[c.id,c]));const members=set?set.compoundIds.map(id=>map.get(id)):[];const shown=visible(members,'set');const f=filterState.set;const filtered=!!f.query.trim()||['functionalGroups','skeletonCategories','tags'].some(k=>f[k].length);$('counts').textContent=set?`登録 ${members.length}種 ｜ 表示ON ${members.filter(c=>active(set.id,c.id)).length}種${filtered?' ｜ 絞り込み結果 '+shown.length+'種':''}`:'ビンゴセットがありません';$('all-on').disabled=$('all-off').disabled=!shown.length;const rows=$('set-rows');rows.replaceChildren();for(const c of shown){const tr=document.createElement('tr');cell(tr,String(set.compoundIds.indexOf(c.id)+1));const chk=document.createElement('input');chk.type='checkbox';chk.checked=active(set.id,c.id);chk.setAttribute('aria-label',c.nameJa+'の表示');chk.onchange=()=>{setActive(set.id,c.id,chk.checked);renderSettings();};const checkLabel=document.createElement('label');checkLabel.className='set-check';checkLabel.append(chk);cell(tr,checkLabel);cell(tr,c.nameJa);cell(tr,c.functionalGroups.join('、'));cell(tr,c.skeletonCategory);cell(tr,c.tags.join('、'));cell(tr,image(c));const del=document.createElement('button');del.textContent='削除';del.disabled=!canEdit;del.onclick=()=>{set.compoundIds=set.compoundIds.filter(id=>id!==c.id);renderSettings();};cell(tr,del);rows.append(tr);}
 renderMasterRows();renderEditor(canEdit);$('print-set').disabled=!set||!members.length;$('print-master').disabled=!data.compounds.length;if($('add-dialog').open)renderAdd();}
function renderMasterRows(){
 const mr=$('master-rows');mr.replaceChildren();for(const c of visible(data.compounds,'master')){const tr=document.createElement('tr');tr.classList.toggle('selected-row',c.id===masterEditing);const b=document.createElement('button');b.className='compound-choice';b.textContent=c.nameJa;const sub=document.createElement('small');sub.textContent=c.id;b.append(sub);b.setAttribute('aria-pressed',c.id===masterEditing);b.onclick=()=>{masterEditing=c.id;renderSettings();};cell(tr,b);const formula=document.createElement('span');renderChemical(formula,c.formula,true);cell(tr,formula);cell(tr,image(c));mr.append(tr);}
}
$('print-master').onclick=()=>OrgoPrint.open(data.compounds,{title:'マスターデータ',mode:'master',enabledIds:data.compounds.map(c=>c.id)});
$('print-set').onclick=()=>{const s=findSet(editing),map=new Map(data.compounds.map(c=>[c.id,c]));OrgoPrint.open(s.compoundIds.map(id=>map.get(id)),{title:s.name,mode:'set',enabledIds:s.compoundIds.filter(id=>active(s.id,id))});};
$('all-on').onclick=()=>bulk(true);$('all-off').onclick=()=>bulk(false);function bulk(value){const s=findSet(editing),map=new Map(data.compounds.map(c=>[c.id,c]));for(const c of visible(s.compoundIds.map(id=>map.get(id)),'set'))setActive(s.id,c.id,value);renderSettings();}
$('new-set').onclick=()=>{const name=prompt('新しいビンゴセット名');if(!name?.trim())return;const s={id:crypto.randomUUID(),name:name.trim(),compoundIds:[]};data.sets.push(s);editing=s.id;renderSettings();};$('copy-set').onclick=()=>{const s=findSet(editing);const name=prompt('複製したビンゴセットの名前',s.name+' コピー');if(!name?.trim())return;const copy={...clone(s),id:crypto.randomUUID(),name:name.trim()};data.sets.push(copy);editing=copy.id;renderSettings();};$('rename-set').onclick=()=>{const s=findSet(editing),name=prompt('ビンゴセット名',s.name);if(name?.trim())s.name=name.trim();renderSettings();};$('delete-set').onclick=()=>{if(!confirm('このビンゴセットを削除しますか？'))return;data.sets=data.sets.filter(s=>s.id!==editing);editing=null;renderSettings();};
$('add').onclick=()=>{chosen.clear();$('add-dialog').showModal();renderSettings();};function updateAddCounts(){const s=findSet(editing),items=visible(data.compounds,'add'),available=items.filter(c=>!s.compoundIds.includes(c.id));$('add-counts').textContent=`このセット：登録済み${s.compoundIds.length}種`;$('add-results').textContent=`検索結果${items.length}種（登録済み${items.length-available.length}種・追加可能${available.length}種）`;$('add-summary').textContent=`新規選択${chosen.size}種 ／ 追加後${s.compoundIds.length+chosen.size}種`;$('add-selected').textContent=`選択した${chosen.size}種を追加`;$('add-selected').disabled=!chosen.size;$('add-all').disabled=!available.some(c=>!chosen.has(c.id));$('add-none').disabled=!available.some(c=>chosen.has(c.id));}
function renderAdd(){const s=findSet(editing),box=$('add-list');box.replaceChildren();for(const c of visible(data.compounds,'add')){const l=document.createElement('label');if(s.compoundIds.includes(c.id)){const status=document.createElement('span');status.className='registered';status.textContent='登録済み';l.append(status);}else{const chk=document.createElement('input');chk.type='checkbox';chk.checked=chosen.has(c.id);chk.onchange=()=>{if(chk.checked)chosen.add(c.id);else chosen.delete(c.id);updateAddCounts();};l.append(chk);}l.append(document.createTextNode(` ${c.nameJa} (${c.id})`));box.append(l);}updateAddCounts();}
function bulkAdd(on){const s=findSet(editing);for(const c of visible(data.compounds,'add'))if(!s.compoundIds.includes(c.id)){if(on)chosen.add(c.id);else chosen.delete(c.id);}renderAdd();}
$('add-all').onclick=()=>bulkAdd(true);$('add-none').onclick=()=>bulkAdd(false);
$('add-selected').onclick=()=>{const s=findSet(editing);for(const c of data.compounds)if(chosen.has(c.id)&&!s.compoundIds.includes(c.id))s.compoundIds.push(c.id);$('add-dialog').close();renderSettings();};
const apiBase='https://api.github.com/repos/KoiChem/OrgoBingo';
function requester(token=''){return async(path,options={})=>{const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...options.headers};if(token)headers.Authorization='Bearer '+token;if(options.body)headers['Content-Type']='application/json';const response=await fetch(apiBase+path,{...options,headers,signal:AbortSignal.timeout(20000)});if(!response.ok){const e=new Error(response.status===401?'認証に失敗しました。':response.status===403?'権限不足またはAPI制限です。':`GitHub通信エラー (${response.status})`);e.status=response.status;throw e;}return response.json();};}
function decode(content){const bytes=Uint8Array.from(atob(content.replace(/\s/g,'')),c=>c.charCodeAt(0));return JSON.parse(new TextDecoder().decode(bytes));}
async function loadLatest(){if((dirty()||pending)&&!confirm('未反映の変更を破棄して最新データを読み直しますか？'))return;busy=true;renderSettings();$('edit-status').textContent='共有データを読み込み中…';try{const request=requester();const sha=(await request('/git/ref/heads/main')).object.sha;const [commit,c,s,k]=await Promise.all([request('/git/commits/'+sha),...['compounds','bingo-sets','categories'].map(x=>request('/contents/data/'+x+'.json?ref='+encodeURIComponent(sha)))]);const compounds=decode(c.content),sets=decode(s.content),categories=decode(k.content);OrgoValidation.validate(compounds,sets,categories,compounds);baseline={sha,tree:commit.tree.sha,compounds:clone(compounds),sets:clone(sets),categories:clone(categories)};data={compounds,sets,categories};prune(sets);fallback();$('edit-status').textContent='編集できます。基準 '+sha.slice(0,7);mainTitle();}catch(e){$('edit-status').textContent='編集用データを取得できません：'+e.message;}finally{busy=false;renderSettings();}}
$('load-edit').onclick=loadLatest;
$('discard').onclick=()=>{if(!dirty()||!confirm('未反映の変更を破棄しますか？'))return;const previous=data.sets;data={compounds:clone(baseline.compounds),sets:clone(baseline.sets),categories:clone(baseline.categories)};const existing=new Set(baseline.sets.map(s=>s.id));for(const s of previous)if(!existing.has(s.id))delete onOff[s.id];saveOnOff();fallback();renderSettings();mainTitle();};
function changes(){const lines=[];const old=new Map(baseline.compounds.map(c=>[c.id,c]));const labels={nameJa:'日本語名',nameEn:'英語名',formula:'分子式',functionalGroups:'官能基・構造の分類',skeletonCategory:'骨格分類',tags:'タグ',properties:'性質・特徴',note:'備考'};for(const c of data.compounds){const b=old.get(c.id);if(!b)continue;const keys=Object.keys(labels).filter(k=>JSON.stringify(c[k])!==JSON.stringify(b[k]));if(keys.length)lines.push(`・${c.nameJa}：${keys.map(k=>labels[k]).join('、')}を変更`);}if(lines.length)lines.unshift('マスターデータ');const oldSets=new Map(baseline.sets.map(s=>[s.id,s]));const edits=[];for(const s of data.sets){const b=oldSets.get(s.id);if(!b){edits.push(`・「${s.name}」を作成（${s.compoundIds.length}件）`);continue;}if(s.name!==b.name)edits.push(`・「${b.name}」を「${s.name}」に変更`);const a=s.compoundIds.filter(x=>!b.compoundIds.includes(x)).length,d=b.compoundIds.filter(x=>!s.compoundIds.includes(x)).length;if(a||d)edits.push(`・「${s.name}」：${a}件追加、${d}件削除`);if(JSON.stringify(s.compoundIds)!==JSON.stringify(b.compoundIds)&&!a&&!d)edits.push(`・「${s.name}」：順序変更`);oldSets.delete(s.id);}for(const s of oldSets.values())edits.push(`・「${s.name}」を削除`);if(edits.length)lines.push('ビンゴセット',...edits);return lines.join('\n');}
$('save').onclick=()=>{try{OrgoValidation.validate(data.compounds,data.sets,data.categories,baseline.compounds);}catch(e){$('edit-status').textContent=e.message+' 日本語名や分類、ビンゴセット名、性質・特徴の30字以内（半角は0.5字）を確認してください。';return;}$('diff').textContent=changes();const token=document.createElement('input');token.id='token';token.name='github-access-token';token.type='password';token.autocomplete='off';$('token-field').append(token);$('save-dialog').showModal();};$('save-cancel').onclick=()=>{$('token').value='';$('save-dialog').close();};$('save-dialog').addEventListener('cancel',()=>$('token').value='');
$('token-form').onsubmit=e=>e.preventDefault();
$('save-dialog').addEventListener('close',()=>{const token=$('token');if(token){token.value='';token.remove();}});
function success(result,snapshot){baseline={sha:result.sha,tree:result.tree,compounds:clone(snapshot.compounds),sets:clone(snapshot.sets),categories:clone(data.categories)};pending=null;prune(baseline.sets);$('edit-status').textContent=`GitHubへ反映しました：${result.sha.slice(0,7)}。公開ページへの反映には時間がかかります。`;}
$('save-confirm').onclick=async()=>{let token=$('token').value.trim();$('token').value='';if(!token){$('edit-status').textContent='トークンを入力してください。';$('save-dialog').close();return;}const snapshot={compounds:clone(data.compounds),sets:clone(data.sets)};busy=true;$('save-dialog').close();renderSettings();try{const result=await OrgoGitHub.save(requester(token),baseline,snapshot);success(result,snapshot);}catch(e){if(e.pending){pending={...e.pending,snapshot};$('edit-status').textContent='保存結果を確認できません。「保存結果を確認」から確認してください。';}else $('edit-status').textContent=e.message;}finally{token='';busy=false;renderSettings();}};
$('check-save').onclick=async()=>{let token=prompt('確認用GitHubトークン（読み取りには不要な場合は空欄）');if(token===null)return;busy=true;renderSettings();try{let r=await OrgoGitHub.checkResult(requester(token),pending);if(r.status==='retry'){if(!token){$('edit-status').textContent='未反映です。同じコミットの再試行にはトークンが必要です。';return;}r=await OrgoGitHub.retry(requester(token),pending);}if(r.status==='success')success({sha:pending.sha,tree:pending.tree},pending.snapshot);else if(r.status==='conflict'){$('edit-status').textContent='GitHub側の更新と競合しました。編集内容を確認し、最新データを読み直してください。';pending=null;}else $('edit-status').textContent='保存結果を確認できません。';}catch(e){$('edit-status').textContent='保存結果を確認できません：'+e.message;}finally{token='';busy=false;renderSettings();}};
(async()=>{try{const [compounds,sets,categories]=await Promise.all(['compounds','bingo-sets','categories'].map(async x=>{const r=await fetch('data/'+x+'.json?v=20261118-data-fix');if(!r.ok)throw Error(`${x}.jsonを取得できません（HTTP ${r.status}）。`);return r.json();}));OrgoValidation.validate(compounds,sets,categories,compounds);data={compounds,sets,categories};for(const id of ['settings','choose-set','name-mode','structure-mode','properties-mode','reset','display'])$(id).disabled=false;fallback();mainTitle();renderRound();$('edit-status').textContent='編集するには最新データを読み込んでください。';}catch(e){$('message').textContent='データを利用できません：'+e.message;$('settings').disabled=true;}})();

const csvFields=[['no','No.'],['nameJa','日本語名'],['nameEn','英語名'],['id','英語ID'],['formula','分子式'],['functionalGroups','官能基・構造の分類'],['skeletonCategory','骨格分類'],['tags','タグ'],['properties','性質・特徴'],['note','備考'],['structureUrl','構造式URL'],['setName','セット名'],['enabled','表示ON／OFF']];
function openCsv(kind){
 const s=kind==='set'?findSet(editing):null;if(kind==='set'&&!s)return;
 const base=(s?s.compoundIds.map(id=>data.compounds.find(c=>c.id===id)):data.compounds).map((c,i)=>({...clone(c),no:i+1,setName:s?.name,enabled:s?(active(s.id,c.id)?'ON':'OFF'):'',structureUrl:new URL(c.structureSvg,location.href).href}));
 const state=filterState[kind],filtered=!!state.query.trim()||['functionalGroups','skeletonCategories','tags'].some(k=>state[k].length);
 const d=document.createElement('dialog');d.className='csv-dialog';const title=document.createElement('h2');title.textContent='CSV出力：'+(s?s.name:'マスターデータ');d.append(title);
 if(dirty()){const note=document.createElement('p');note.textContent='GitHubへ未反映の変更を含みます。';d.append(note);}
 const controls=document.createElement('div');controls.className='toolbar';const scope=document.createElement('select');scope.setAttribute('aria-label','出力対象');for(const [v,t]of [['all',s?'セット内すべて':'全化合物'],...(s?[['on','表示ONのみ']]:[])]){const o=new Option(t,v);scope.add(o);}controls.append(scope);
 const filter=document.createElement('input');filter.type='checkbox';if(filtered){const l=document.createElement('label');l.append(filter,'絞り込み結果のみ');controls.append(l);}d.append(controls);
 const choices=document.createElement('div');choices.className='choice-buttons';const inputs=[];for(const [key,label]of csvFields.filter(([k])=>s||!['setName','enabled'].includes(k))){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=['no','nameJa','formula','functionalGroups','skeletonCategory','tags','enabled'].includes(key);c.value=key;l.append(c,label);choices.append(l);inputs.push(c);}const bulk=document.createElement('div');bulk.className='toolbar';for(const [text,on]of [['全項目を選択',true],['選択を解除',false]]){const b=document.createElement('button');b.textContent=text;b.onclick=()=>{inputs.forEach(c=>c.checked=on);update();};bulk.append(b);}d.append(bulk,choices);
 const status=document.createElement('p');status.setAttribute('role','status');const actions=document.createElement('div');actions.className='toolbar';const download=document.createElement('button');download.textContent='CSVをダウンロード';const cancel=document.createElement('button');cancel.textContent='キャンセル';cancel.onclick=()=>d.close();actions.append(download,cancel);d.append(status,actions);
 function items(){let result=filter.checked?OrgoCore.filterCompounds(base,state):base.slice();if(scope.value==='on')result=result.filter(c=>c.enabled==='ON');return OrgoCore.sortCompounds(result,state.sort,data.categories);}
 function update(){const n=items().length,k=inputs.filter(c=>c.checked).length;status.textContent=`${n}種・${k}項目`;download.disabled=!n||!k;}
 d.onchange=update;download.onclick=()=>{const fields=csvFields.filter(([k])=>inputs.some(c=>c.value===k&&c.checked));const rows=[fields.map(([,label])=>label),...items().map(c=>fields.map(([k])=>Array.isArray(c[k])?c[k].join('、'):c[k]))];const url=URL.createObjectURL(new Blob([OrgoCsv.encode(rows)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=(s?s.name:'マスターデータ').replace(/[\\/:*?"<>|]/g,'_')+'_'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};d.onclose=()=>d.remove();document.body.append(d);update();d.showModal();
}
$('export-set').onclick=()=>openCsv('set');$('export-master').onclick=()=>openCsv('master');
