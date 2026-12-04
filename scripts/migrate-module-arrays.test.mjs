import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

test('offline conversion preserves identities, attempts, sources, note anchors and original export',t=>{
 const dir=mkdtempSync(join(tmpdir(),'module-conversion-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const input=join(dir,'before.json'),output=join(dir,'after.json');
 const before={title:'Existing',deck:[{unchanged:true}],modules:{batches:[{fingerprint:'old',continuedModuleIds:['m'],modules:[{id:'m',type:'multipleChoice',content:{prompt:'Q',choices:['A','B'],answer:1,rationale:'B'},knowledgeSourceRefs:[{knowledgeSourceId:'source'}]}]}],attempts:[{id:'attempt',moduleId:'m',selection:0,attemptedAt:'time'}]},notes:[{moduleId:'m',field:'choice0',start:0,end:1,quote:'A'}]};
 writeFileSync(input,JSON.stringify(before));
 execFileSync(process.execPath,['scripts/migrate-module-arrays.mjs',input,output,'answer','selection']);
 const after=JSON.parse(readFileSync(output));
 assert.deepEqual(after.modules.batches[0].modules[0].content.correctIndices,[1]);
 assert.deepEqual(after.modules.attempts,[{id:'attempt',moduleId:'m',choiceIndices:[0],attemptedAt:'time'}]);
 const repeated=join(dir,'again.json');
 execFileSync(process.execPath,['scripts/migrate-module-arrays.mjs',output,repeated,'answer','selection']);
 assert.deepEqual(JSON.parse(readFileSync(repeated)),after);
 for (const kind of ['modules','attempts']) {
   const duplicate=structuredClone(before);
   const records=kind==='modules'?duplicate.modules.batches[0].modules:duplicate.modules.attempts;
   records.push(structuredClone(records[0]));
   if(kind==='modules') records[1].content.answer=0;
   const bad=join(dir,kind+'.json');writeFileSync(bad,JSON.stringify(duplicate));
   assert.throws(()=>execFileSync(process.execPath,['scripts/migrate-module-arrays.mjs',bad,join(dir,kind+'-out.json'),'answer','selection'],{stdio:'pipe'}),/duplicate/);
 }
 assert.deepEqual(after.notes,before.notes);assert.deepEqual(after.deck,before.deck);
 assert.deepEqual(after.modules.batches[0].modules[0].knowledgeSourceRefs,before.modules.batches[0].modules[0].knowledgeSourceRefs);
 assert.deepEqual(JSON.parse(readFileSync(input)),before);
 assert.throws(()=>execFileSync(process.execPath,['scripts/migrate-module-arrays.mjs',input,output,'answer','selection'],{stdio:'pipe'}));
});
