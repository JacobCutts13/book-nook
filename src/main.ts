import './style.css'
import {sample,type Pair,type Question} from './sample'
const app=document.querySelector<HTMLElement>('#app')!
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
let deck=sample, chapter='A clear nursing handoff', source='', position=0, retry=false, score=0, selected=-1
const button=(label:string,id:string,secondary=false)=>'<button id="'+id+'" class="'+(secondary?'secondary':'')+'">'+label+'</button>'
function on(id:string,fn:()=>void){document.getElementById(id)?.addEventListener('click',fn)}
function home(){
 app.innerHTML='<div class="shelf" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><h1>Your study room</h1><p>Pull up a chair. Choose a chapter and practise one question at a time.</p><section><small>ON YOUR DESK · 5 MIN</small><h2>A clear nursing handoff</h2><p>Practise three decisions about what to say when handing over care.</p>'+button('Start sample session →','start')+'</section>'+button('Use my own chapter','upload',true)
 on('start',()=>start(sample,'A clear nursing handoff'));on('upload',upload)
}
function start(pairs:Pair[],name:string){deck=pairs;chapter=name;position=0;score=0;retry=false;selected=-1;study()}
function study(){
 const q=deck[position][retry?'retry':'first']
 app.innerHTML='<small>'+esc(chapter)+' · '+(position+1)+' / '+deck.length+'</small><h1>'+ (retry?'Try a fresh scenario':'At your desk')+'</h1><section><h2>'+esc(q.stem)+'</h2>'+q.options.map((s,i)=>'<button class="option" id="a'+i+'" '+(selected>=0?'disabled':'')+'>'+esc(s)+'</button>').join('')+'<div aria-live="polite" id="result"></div></section>'
 q.options.forEach((_,i)=>on('a'+i,()=>{selected=i;if(i===q.correct&&!retry)score++;study()}))
 if(selected<0)return
 const right=selected===q.correct
 document.getElementById('result')!.innerHTML='<h3>'+(right?'Correct':'Answer: '+esc(q.options[q.correct]))+'</h3><p>'+esc(q.why)+'</p><details><summary>Read the source passage</summary><blockquote>'+esc(q.quote)+'</blockquote>'+(deck===sample?'<a href="https://www.ahrq.gov/teamstepps-program/curriculum/communication/tools/sbar.html" target="_blank" rel="noreferrer">Sample adapted from AHRQ’s SBAR tool</a>':'<small>'+esc(chapter)+'</small>')+'</details>'+button(!right&&!retry?'Practise this skill again →':position===deck.length-1?'Finish session':'Next question →','next')+button('Flag this question','flag',true)+'<div id="note"></div>'
 on('flag',()=>{document.getElementById('note')!.innerHTML='<label>Your feedback<textarea id="feedback"></textarea></label>'+button('Share feedback','share');on('share',async()=>{const message=[chapter,q.stem,'My answer: '+q.options[selected],'Expected: '+q.options[q.correct],q.why,q.quote,(document.querySelector<HTMLTextAreaElement>('#feedback')!).value].join('\n');try{if(navigator.share)await navigator.share({text:message});else{await navigator.clipboard.writeText(message);alert('Copied. Paste this feedback in a message to Jacob.')}}catch{/* cancelled */}})})
 on('next',()=>{if(!right&&!retry)retry=true;else{retry=false;position++}selected=-1;if(position<deck.length)study();else{app.innerHTML='<small>SESSION COMPLETE</small><h1>Chapter finished.</h1><p>You answered '+score+' of '+deck.length+' correctly on the first try.</p>'+button('Back to my desk','home');on('home',home)}window.scrollTo(0,0)})
}
function validQuestion(v:unknown):v is Question{
 if(!v||typeof v!=='object')return false
 const q=v as Partial<Question>
 return [q.skill,q.stem,q.why,q.quote].every(s=>typeof s==='string'&&s.trim().length>0)&&Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=6&&q.options.every(s=>typeof s==='string'&&s.trim())&&Number.isInteger(q.correct)&&q.correct!>=0&&q.correct!<q.options.length&&source.includes(q.quote!)
}
function upload(){
 app.innerHTML='<small>YOUR LIBRARY</small><h1>Bring a chapter</h1><p>Choose a PDF or text file. Copy the study request into your own ChatGPT chat, then paste its reply here.</p><section><label>Chapter file<input type="file" accept=".pdf,.txt,.md" id="file"></label><p role="status" id="status"></p><div id="import"></div></section>'+button('Back to my desk','home',true)
 on('home',home)
 const file=document.querySelector<HTMLInputElement>('#file')!,status=document.getElementById('status')!,area=document.getElementById('import')!
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;area.innerHTML='';status.textContent='Reading chapter…';file.disabled=true
 try{
 if(f.size>20_000_000)throw Error('Choose a chapter smaller than 20 MB.')
 if(f.name.toLowerCase().endsWith('.pdf')){
 const pdf=await import('pdfjs-dist');pdf.GlobalWorkerOptions.workerSrc=(await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
 const task=pdf.getDocument({data:new Uint8Array(await f.arrayBuffer())});const doc=await task.promise;const pages:string[]=[]
 try{for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);pages.push((await page.getTextContent()).items.map(x=>'str' in x?x.str:'').join(' '))}}finally{await task.destroy()}source=pages.join('\n')
 }else source=await f.text()
 if(source.trim().length<80||source.length>90000)throw Error('Choose a text-based chapter between 80 and 90,000 characters.')
 status.textContent='Chapter ready. Copying includes the chapter text.'
 const prompt='Create 3 adaptive practice pairs based only on the chapter below. Each pair tests a distinct skill. Its retry must test the same skill in a fresh scenario. Return only a JSON array of objects with keys first and retry. Each contains skill, stem, options (array of 3 strings), correct (zero-based integer), why (short explanation), quote (exact supporting substring copied from the chapter). Chapter:\n'+source
 area.innerHTML=button('Copy study request','copy')+'<p><a href="https://chatgpt.com/" target="_blank" rel="noreferrer">Open ChatGPT ↗</a></p><label>Paste the generated reply<textarea id="reply"></textarea></label>'+button('Start my session','go')+'<p role="alert" id="error"></p>'
 on('copy',async()=>{try{await navigator.clipboard.writeText(prompt);status.textContent='Copied. Paste into ChatGPT.'}catch{window.prompt('Copy the request',prompt)}})
 on('go',()=>{try{const result:unknown=JSON.parse(document.querySelector<HTMLTextAreaElement>('#reply')!.value.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,''));if(!Array.isArray(result)||!result.length||result.length>10||!result.every(p=>p&&validQuestion(p.first)&&validQuestion(p.retry)))throw Error();start(result,f.name)}catch{document.getElementById('error')!.textContent='The reply needs valid questions and exact quotes from this chapter. Ask ChatGPT to check its JSON and quotes, then paste again.'}})
 }catch(e){status.textContent=e instanceof Error?e.message:'Could not read this file.'}finally{file.disabled=false}}
}
home()
