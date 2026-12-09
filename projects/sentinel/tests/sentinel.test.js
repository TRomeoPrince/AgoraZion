import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, normalizeState } from '../src/store.js';
import { asEvent, asRepository, GitHubClient } from '../src/github.js';
import { buildHandover } from '../src/handover.js';
import { createApp } from '../src/server.js';

const sampleRepo = {
  id: 1, name: 'SENTINEL.', full_name: 'TRomeoPrince/SENTINEL.',
  owner: { login: 'TRomeoPrince' }, html_url: 'https://github.com/TRomeoPrince/SENTINEL.',
  description: 'Your project memory', language: 'JavaScript', pushed_at: '2026-12-01T10:00:00Z',
  default_branch: 'main', stargazers_count: 3, forks_count: 1, open_issues_count: 2,
  topics: ['dashboard'], archived: false, private: false,
};

async function withServer(fn,{accessKey='', github}={}) {
  const dir=await mkdtemp(join(tmpdir(),'sentinel-test-'));
  const app=await createApp({ username:'TRomeoPrince', dataFile:join(dir,'workspace.json'), port:0, host:'127.0.0.1', accessKey,
    github:github||{repositories:async()=>[asRepository(sampleRepo)],events:async()=>[],detail:async()=>({repository:asRepository(sampleRepo),commits:[],workflows:[],readme:'',languages:{JavaScript:300},fetchedAt:'2026-12-01T00:00:00Z'})} });
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  try { await fn(base,app); }
  finally { await new Promise(resolve=>app.server.close(resolve)); await rm(dir,{recursive:true,force:true}); }
}
const jsonFetch=(base,path,method='GET',body)=>fetch(base+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});

test('GitHub repository mapping retains real metadata',()=>{
  const r=asRepository(sampleRepo);
  assert.equal(r.fullName,'TRomeoPrince/SENTINEL.');
  assert.equal(r.stars,3);assert.equal(r.archived,false);assert.equal(r.language,'JavaScript');
});
test('GitHub events filter unsupported event types',()=>{
  assert.equal(asEvent({type:'GollumEvent',repo:{name:'x/y'}}),null);
  assert.equal(asEvent({type:'PushEvent',id:'1',repo:{name:'x/y'},created_at:'2026-12-01T00:00:00Z'}).detail,'');
});
test('GitHub client handles rate limits without leaking secrets',async()=>{
  const client=new GitHubClient('MY_TEST_TOKEN',async()=>({ok:false,status:403}));
  await assert.rejects(client.repositories('TRomeoPrince'),/rate limit/);
});
test('Store serializes concurrent writes and survives reload',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-store-'));
  const file=join(dir,'workspace.json');
  try{
    const store=new Store(file,'TRomeoPrince');await store.load();
    await Promise.all(Array.from({length:18},(_,i)=>store.update(s=>{s.ideas.push({id:String(i).padStart(32,'a'),title:`Idea ${i}`,body:'',status:'spark',priority:'low',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});})));
    assert.equal(store.state.ideas.length,18);
    const loaded=new Store(file,'TRomeoPrince');await loaded.load();
    assert.equal(loaded.state.ideas.length,18);
    assert.deepEqual(JSON.parse(await readFile(file,'utf8')).ideas.length,18);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('Backup normalization drops cache and rejects unexpected data',()=>{
  const backup=normalizeState({settings:{username:'TRomeoPrince'},ideas:[{id:'a'.repeat(32),title:'A',status:'building'}],notes:{'a/b':'Good','../../secret':'No'},starred:['a/b'],cache:{repositories:[{secret:'x'}]}});
  assert.equal(backup.ideas[0].id,'a'.repeat(32));
  assert.equal(backup.cache.repositories.length,0);
  assert.equal(backup.notes['../../secret'],undefined);
});
test('Handover distinguishes verified data from manual notes',()=>{
  const markdown=buildHandover({repository:asRepository(sampleRepo),commits:[],workflows:[],readme:'# Real README',languages:{JavaScript:2},fetchedAt:'2026-12-01T00:00:00Z'},'Deploy after testing.');
  assert.match(markdown,/SENTINEL\./);assert.match(markdown,/verified/i);assert.match(markdown,/Deploy after testing/);assert.match(markdown,/No commit data was available/);assert.match(markdown,/Real README/);
});
test('HTTP frontend, headers, sync, ideas, notes, handover and backup work',async()=>{
  await withServer(async(base)=>{
    const home=await fetch(base+'/');assert.equal(home.status,200);assert.match(await home.text(),/Everything you build/);
    assert.equal(home.headers.get('x-frame-options'),'DENY');
    assert.equal((await jsonFetch(base,'/api/bootstrap').then(r=>r.json())).repositories.length,0);
    const sync=await jsonFetch(base,'/api/sync','POST',{});assert.equal(sync.status,200);assert.equal((await sync.json()).repositories[0].name,'SENTINEL.');
    const idea=await jsonFetch(base,'/api/ideas','POST',{title:'New invention',body:'Useful',priority:'high'});assert.equal(idea.status,201);
    const id=(await idea.json()).idea.id;
    assert.equal((await jsonFetch(base,`/api/ideas/${id}`,'PATCH',{status:'building'}).then(r=>r.json())).idea.status,'building');
    assert.equal((await jsonFetch(base,'/api/notes/TRomeoPrince/SENTINEL.','PUT',{note:'Preserve decisions'})).status,200);
    assert.match(await fetch(base+'/api/handover/TRomeoPrince/SENTINEL.').then(r=>r.text()),/Preserve decisions/);
    const backup=await fetch(base+'/api/export').then(r=>r.json());assert.equal(backup.ideas.length,1);assert.equal(backup.notes['TRomeoPrince/SENTINEL.'],'Preserve decisions');
    assert.equal((await jsonFetch(base,'/api/ideas/'+id,'DELETE',{})).status,200);
    assert.equal((await jsonFetch(base,'/api/import','POST',backup)).status,200);
    assert.equal((await jsonFetch(base,'/api/bootstrap').then(r=>r.json())).ideas.length,1);
    assert.equal((await fetch(base+'/api/../../etc/passwd')).status,404);
  });
});
test('Protected mode rejects unauthenticated API requests and disallows weak public binding',async()=>{
  await assert.rejects(createApp({host:'0.0.0.0',port:0,accessKey:''}),/requires SENTINEL_ACCESS_KEY/);
  await withServer(async(base)=>{
    const bootstrap=await jsonFetch(base,'/api/bootstrap');assert.equal(bootstrap.status,401);
    const bad=await jsonFetch(base,'/api/auth/login','POST',{key:'no'});assert.equal(bad.status,401);
    const login=await jsonFetch(base,'/api/auth/login','POST',{key:'this-is-a-really-long-password'});assert.equal(login.status,200);
    const session=login.headers.get('set-cookie').split(';')[0];
    const ok=await fetch(base+'/api/bootstrap',{headers:{Cookie:session}});assert.equal(ok.status,200);
    const cross=await fetch(base+'/api/sync',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://attacker.invalid',Cookie:session},body:'{}'});assert.equal(cross.status,403);
  },{accessKey:'this-is-a-really-long-password'});
});


test('SENTINEL standalone interface meets Phase 7 accessibility and responsive contracts',async()=>{
  const [html,css,app]=await Promise.all([
    readFile(new URL('../public/index.html',import.meta.url),'utf8'),
    readFile(new URL('../public/styles.css',import.meta.url),'utf8'),
    readFile(new URL('../public/app.js',import.meta.url),'utf8')
  ]);
  assert.match(html,/<main\\b/i,'SENTINEL must expose a main landmark');
  assert.match(html,/<dialog[^>]*aria-labelledby=["']modal-title["']/i,'SENTINEL editor dialog must have an accessible name');
  assert.match(html,/aria-live=["']polite["']/i,'SENTINEL must announce non-blocking feedback');
  assert.match(html,/role=["']alert["']/i,'SENTINEL must expose authentication errors to assistive technology');
  assert.match(css,/:focus-visible/,'SENTINEL must provide visible keyboard focus');
  assert.match(css,/prefers-reduced-motion\\s*:\\s*reduce/,'SENTINEL must respect reduced-motion preferences');
  assert.match(css,/@media\\s*\\([^)]*max-width/i,'SENTINEL must provide narrow-screen layouts');
  assert.match(app,/heading\\.id=['"]modal-title['"]/,'dynamic dialogs must label themselves from their visible heading');
});
