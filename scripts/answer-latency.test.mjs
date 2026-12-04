import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {buildWidget} from './build-widget.mjs';
import {mountActivity} from './module-host.mjs';

for (const fault of [null,'lost','failed']) test(`local grading and next answer do not wait for persistence; fault=${fault}`,async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const page=await browser.newPage({reducedMotion:'reduce'});page.setDefaultTimeout(5000);
 const modules=['q1','q2','q3'].map(id=>({id,type:'multipleChoice',content:{prompt:id,choices:['A','B']},attempts:[],knowledgeSourceRefs:[]}));
 const calls=[];let release;const gate=new Promise(r=>release=r);const durable=new Map();
 const frame=await mountActivity(page,await buildWidget(),{}, {content:[],structuredContent:{modules},_meta:{noteWidgetKey:'a'.repeat(64),grading:Object.fromEntries(modules.map(m=>[m.id,{correctIndex:0,rationale:'Local rationale'}]))}},async ({name,arguments:args})=>{
  assert.equal(name,'answer_question'); calls.push(args);await gate;
  const first = calls.filter(c=>c.attemptId===args.attemptId).length===1;
  if(fault==='failed' && first) throw Error('Write failed');
  durable.set(args.attemptId,args);
  if(fault==='lost' && first) throw Error('Lost response after commit');
  return {content:[],structuredContent:{modules:[{...modules.find(m=>m.id===args.moduleId),attempts:[{id:args.attemptId,choiceIndex:args.choiceIndex,correctIndex:0,correct:true,rationale:'Local rationale'}]}]}};
 });
 await frame.getByRole('button',{name:'A',exact:true}).click();
 await frame.getByText('Local rationale',{exact:true}).waitFor();
 await frame.getByRole('heading',{name:'q2',exact:true}).waitFor();
 assert.equal(durable.size,0);
 await frame.locator('[data-module-id=q2]').getByRole('button',{name:'B',exact:true}).press('Enter');
 await frame.getByRole('heading',{name:'q3',exact:true}).waitFor();
 assert.equal(durable.size,0);assert.equal(calls.length,1);
 assert.equal(await frame.getByRole('radio').count(),0);
 assert.equal(await frame.getByRole('button',{name:'Check answer'}).count(),0);
 release();
 if(fault){
  await frame.getByText('Could not confirm the saved answer.',{exact:true}).first().waitFor();
  await frame.getByRole('button',{name:'Retry saving answer',exact:true}).first().click();
  await frame.getByRole('button',{name:'Retry saving answer',exact:true}).last().waitFor();
  await frame.getByRole('button',{name:'Retry saving answer',exact:true}).last().click();
 }
 await frame.getByText('Saving answer…',{exact:true}).waitFor({state:'hidden'});
 assert.equal(durable.size,2);assert.equal(calls.length,fault?4:2);
 assert.equal(new Set(calls.map(c=>c.attemptId)).size,2);
});
