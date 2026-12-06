import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE } from '../src/data.js';
import { normalizeState, safeUrl, todayISO, loadState, persistState, isUnlocked } from '../src/storage.js';
import { escapeHTML, shortDate } from '../src/ui.js';
const fresh = () => JSON.parse(JSON.stringify(DEFAULT_STATE));
test('default archive includes real project links and the gift letter', () => {
  const state=normalizeState(fresh());
  assert.ok(state.projects.length >= 8);
  assert.ok(state.projects.some(p=>p.id==='taskharbor'));
  assert.ok(state.letters.find(l=>l.id==='echo-gift'));
  assert.ok(state.tools.some(t=>t.id==='glowkeep' && t.sourceUrl.includes('/random3')));
});
test('HTML content is escaped for text and attributes', () => {
  assert.equal(escapeHTML(`<img src="x" onerror='1'>&`),'&lt;img src=&quot;x&quot; onerror=&#39;1&#39;&gt;&amp;');
});
test('rejects non-web and script URLs', () => {
  for(const url of ['javascript:alert(1)','data:text/html,evil','file:///etc/passwd','not a url']) assert.equal(safeUrl(url),'');
  assert.equal(safeUrl('https://github.com/TRomeoPrince/random2'),'https://github.com/TRomeoPrince/random2');
});
test('import sanitizes hostile/oversized fields and conflicting IDs', () => {
  const s=fresh();
  s.projects=[{id:'<evil>',name:'A'.repeat(110),category:'notreal',status:'hacked',url:'javascript:bad'}, {id:'<evil>',name:'second'}];
  s.ideas=[{id:'abc',title:'hello',stage:'invalid'}];
  s.profile.theme='fake';s.profile.github='bad user name!';
  const data=normalizeState(s);
  assert.equal(data.projects.length,1);
  assert.equal(data.projects[0].category,'creative');
  assert.equal(data.projects[0].status,'Exploring');
  assert.equal(data.projects[0].url,'');
  assert.equal(data.projects[0].name.length,100);
  assert.equal(data.ideas[0].stage,'spark');
  assert.equal(data.profile.theme,'light');
  assert.equal(data.profile.github,'badusername');
});
test('accepts all Echo, CONTINUUM, and Little Universe appearance themes',()=>{
  const state=fresh();
  for(const theme of ['light','dark','continuum-light','continuum-dark','little-universe-light','little-universe-dark']){
    state.profile.theme=theme;
    assert.equal(normalizeState(state).profile.theme,theme);
  }
  state.profile.theme='unknown';
  assert.equal(normalizeState(state).profile.theme,'light');
});
test('tool directory validates URLs and supplies defaults to older backups',()=>{
  const old=fresh();delete old.tools;
  assert.ok(normalizeState(old).tools.some(t=>t.id==='glowkeep'));
  const hostile=fresh();hostile.tools=[
    {id:'bad',name:'Bad tool',category:'Personal',launchUrl:'javascript:alert(1)',sourceUrl:'data:text/html,bad'},
    {id:'good',name:'Good tool',category:'Personal',launchUrl:'https://example.com',sourceUrl:'javascript:bad'}
  ];
  const clean=normalizeState(hostile);
  assert.equal(clean.tools.length,1);
  assert.equal(clean.tools[0].name,'Good tool');
  assert.equal(clean.tools[0].launchUrl,'https://example.com/');
  assert.equal(clean.tools[0].sourceUrl,'');
});
test('rejects incompatible backups',()=>{
  assert.throws(()=>normalizeState({schema:999}),/not a compatible Echo/);
  assert.throws(()=>normalizeState([]),/not a compatible Echo/);
});
test('can round trip through local storage',()=>{
  const data=new Map();const store={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
  const state=normalizeState(fresh());
  state.profile.name='Future Builder';
  state.profile.theme='little-universe-dark';
  state.ideas.push({id:'new-one',title:'Something new',description:'',stage:'spark',tag:'',source:'From you'});
  assert.equal(persistState(state,store),true);
  const restored=loadState(store);
  assert.equal(restored.profile.name,'Future Builder');
  assert.equal(restored.profile.theme,'little-universe-dark');
  assert.ok(restored.ideas.find(i=>i.id==='new-one'));
});
test('handles corrupt browser state without crashing',()=>{
  const store={getItem:()=>'{bad json',setItem:()=>{}};
  assert.equal(loadState(store).schema,1);
});
test('letter opens on or after selected local date',()=>{
  const l={unlockAt:'2030-01-01'};
  assert.equal(isUnlocked(l,'2029-12-31'),false);
  assert.equal(isUnlocked(l,'2030-01-01'),true);
  assert.equal(isUnlocked(l,'2030-01-02'),true);
});
test('date helpers render stable local calendar dates',()=>{
  assert.equal(todayISO(new Date(2026,11,1)), '2026-12-01');
  assert.equal(shortDate('2026'),'2026');
  assert.match(shortDate('2026-12-01'),/Dec 1, 2026/);
});
