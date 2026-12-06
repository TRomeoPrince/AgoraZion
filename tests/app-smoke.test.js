import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal DOM harness to exercise all view templates and workspace handshakes without npm dependencies.
const listeners={};
const frameMessages=[];
const themeValues={
  light:{
    '--canvas':'#f7f6f2','--surface':'#ffffff','--surface-soft':'#fafaf7','--ink':'#202534',
    '--muted':'#858994','--soft-ink':'#5d6370','--border':'#e8e9e5','--nav':'#f2f2ee',
    '--nav-active':'#e9ebdf','--accent':'#859e6b','--dark':'#182237','--lime':'#d6e9b9',
    '--shadow':'0 13px 45px rgba(27,35,46,.055)','--headline':'"Space Grotesk","DM Sans",sans-serif',
    '--radius':'18px',colorScheme:'light'
  },
  'little-universe-light':{
    '--canvas':'#faf8f3','--surface':'#ffffff','--surface-soft':'#f5f0e7','--ink':'#222c3e',
    '--muted':'#68768a','--soft-ink':'#526076','--border':'#e7ded1','--nav':'#f7f1e8',
    '--nav-active':'#eee2d1','--accent':'#ad7844','--dark':'#1c2943','--lime':'#ad7844',
    '--shadow':'0 12px 38px rgba(35,36,47,.07)','--headline':'Georgia,"Times New Roman",serif',
    '--radius':'18px',colorScheme:'light'
  }
};
const mkNode=()=>({innerHTML:'',textContent:'',value:'',dataset:{},open:false,style:{},
  classList:{toggle(){},add(){},remove(){}},setAttribute(){},removeAttribute(){},addEventListener(){},
  showModal(){this.open=true;},close(){this.open=false;},append(){},remove(){},querySelector(){return null;}});
const nodes=new Map();
const getNode=k=>{if(!nodes.has(k))nodes.set(k,mkNode());return nodes.get(k);};
const makeFrame=module=>({dataset:{module},style:{},contentWindow:{postMessage(message,origin){frameMessages.push({module,message,origin});}},
  addEventListener(name,handler){this['on'+name]=handler;}});
const princeFrame=makeFrame('prince-ai');
const engineeringFrame=makeFrame('continuum');
globalThis.document={
  documentElement:{dataset:{}},body:{},
  querySelector:getNode,
  querySelectorAll:selector=>{
    if(selector!=='iframe[data-module], #engineering-frame')return [];
    const html=getNode('#main').innerHTML;
    if(html.includes('data-module="prince-ai"'))return [princeFrame];
    if(html.includes('id="engineering-frame"'))return [engineeringFrame];
    return [];
  },
  createElement:()=>mkNode(),addEventListener(name,handler){listeners[name]=handler;}
};
globalThis.getComputedStyle=node=>{
  const values=themeValues[document.documentElement.dataset.theme]||themeValues.light;
  return {
    getPropertyValue:name=>values[name]||'',
    colorScheme:values.colorScheme,
    fontFamily:'"DM Sans",system-ui,sans-serif',
    backgroundColor:node===document.body?values['--canvas']:'#ffffff',
    color:values['--ink'],
    borderColor:values['--border'],
    borderRadius:'10px',
    boxShadow:values['--shadow']
  };
};
globalThis.window={addEventListener(name,handler){listeners['window:'+name]=handler;},
  matchMedia:()=>({matches:false}),scrollTo(){},confirm:()=>true};
globalThis.location={hash:'#/home',search:'',hostname:'127.0.0.1',protocol:'http:',origin:'http://127.0.0.1:8001'};
globalThis.history={replaceState(){}};
Object.defineProperty(globalThis,"navigator",{value:{},configurable:true});
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
globalThis.fetch=undefined;
globalThis.FormData=class {constructor(form){this.values=form.values||{}}entries(){return Object.entries(this.values)}};
await import('../src/app.js?smoke');
const page=()=>getNode('#main').innerHTML;
const nav=route=>{location.hash='#/'+route;listeners['window:hashchange']();};
const click=(action,id,extra={})=>listeners.click({target:{closest:()=>({dataset:{action,id,...extra}})}});
const submit=(id,values)=>listeners.submit({target:{id,values},preventDefault(){}});
test('initial landing contains the full dashboard and personal hero',()=>{
  assert.match(page(),/Good to have you here/);
  assert.match(page(),/GitHub pulse/);
  assert.match(page(),/Projects in orbit/);
});
test('renders every app view without runtime errors',()=>{
 for(const [route,text] of [['universe','Your constellation'],['tools','Everything,'],['connect','Connect your accounts'],['prince-os','Bring the work'],['prince-ai','Your intelligence layer'],['little-universe','Your friendship, among the stars.'],['lumen','Your memories, among the stars.'],['timeline','The story so far'],['lab','Where “what if” lives'],['vault','Words that outlast today'],['settings','Take your world with you']]){
   nav(route);assert.ok(page().includes(text),`Missing ${route} content`);
 }
});
test('PrinceAI / SENTINEL is embedded as a native Agora workspace',()=>{
 nav('home');
 assert.match(page(),/PrinceAI \/ SENTINEL/);
 nav('prince-ai');
 assert.match(page(),/data-module="prince-ai"/);
 assert.match(page(),/127\.0\.0\.1:8000\//);
 assert.match(page(),/embed=1/);
 assert.match(page(),/parentOrigin=http%3A%2F%2F127\.0\.0\.1%3A8001/);
 const latest=frameMessages.at(-1);
 assert.equal(latest.module,'prince-ai');
 assert.equal(latest.origin,'http://127.0.0.1:8000');
 assert.equal(latest.message.type,'agora:theme');
 assert.equal(latest.message.theme,'light');
 assert.equal(latest.message.tokens.canvas,'#f7f6f2');
 assert.equal(latest.message.tokens.radius,'18px');
 assert.equal(latest.message.tokens.button.background,'#182237');
 const onMessage=listeners['window:message'];
 onMessage({origin:'http://127.0.0.1:8000',source:princeFrame.contentWindow,data:{type:'agora:workspace-ready',module:'princeai'}});
 assert.equal(frameMessages.at(-1).message.type,'agora:theme');
 assert.equal(frameMessages.at(-1).message.theme,'light');
});
test('an already-open PrinceAI frame receives all six live theme changes',()=>{
 nav('prince-ai');
 const onStorage=listeners['window:storage'];
 assert.equal(typeof onStorage,'function');
 const themes=['dark','continuum-light','continuum-dark','little-universe-light','little-universe-dark','light'];
 for(const theme of themes){
   onStorage({key:'project-echo:v1',newValue:JSON.stringify({schema:1,profile:{theme}})});
   const latest=frameMessages.at(-1);
   assert.equal(latest.module,'prince-ai');
   assert.equal(latest.message.type,'agora:theme');
   assert.equal(latest.message.theme,theme);
 }
});
test('PRINCE OS remains an independent embedded Founder OS workspace',()=>{
 nav('prince-os');
 assert.match(page(),/prince-os\/index\.html\?embed=1/);
 assert.match(page(),/Standalone source/);
});
test('project forms save sanitized content to the rendered roster',()=>{
 nav('universe');click('new-project');
 assert.ok(getNode('#editor-modal').open);
 assert.match(getNode('#modal-root').innerHTML,/A new world/);
 submit('project-form',{id:'',name:'Test Planet',description:'A lovely project',category:'creative',status:'Building',url:'https://example.com',year:'2026',featured:'on'});
 assert.match(page(),/Test Planet/);
 click('project-detail','test-id-missing');
 assert.ok(!getNode('#editor-modal').open);
});
test('idea and milestone forms update visible content',()=>{
 nav('lab');
 submit('idea-form',{id:'',title:'Fresh Idea',description:'Make it real',stage:'building',tag:'Learning'});
 assert.match(page(),/Fresh Idea/);
 nav('timeline');
 submit('milestone-form',{id:'',title:'A Great Morning',description:'Everything started',date:'2026-12-01',category:'creative',projectId:''});
 assert.match(page(),/A Great Morning/);
});
test('letters can be added and appear in the vault',()=>{
 nav('vault');
 submit('letter-form',{id:'',title:'Tomorrow',text:'You did it!',unlockAt:'2099-01-01'});
 assert.match(page(),/Tomorrow/);
 assert.match(page(),/SEALED UNTIL/);
});
test('CONTINUUM receives the selected Echo theme and shared design tokens',()=>{
 nav('settings');
 click('set-theme',null,{theme:'little-universe-light'});
 nav('engineering');
 const latest=frameMessages.at(-1);
 assert.equal(latest.message.type,'agora:theme');
 assert.equal(latest.message.theme,'little-universe-light');
 assert.equal(latest.message.tokens.canvas,'#faf8f3');
 assert.equal(latest.message.tokens.accent,'#ad7844');
 assert.equal(latest.message.tokens.fontHeadline,'Georgia,"Times New Roman",serif');
 assert.match(page(),/continuum\/index\.html\?embed=1&theme=little-universe-light/);
});
test('Little Universe Daylight and Midnight are independent selectable Echo themes',()=>{
 nav('settings');
 assert.match(page(),/Little Universe Daylight/);
 assert.match(page(),/Little Universe Midnight/);
 assert.match(page(),/CONTINUUM Light/);
 assert.match(page(),/CONTINUUM Dark/);
 click('set-theme',null,{theme:'little-universe-dark'});
 assert.equal(document.documentElement.dataset.theme,'little-universe-dark');
 assert.match(page(),/Little Universe Midnight/);
 click('set-theme',null,{theme:'little-universe-light'});
 assert.equal(document.documentElement.dataset.theme,'little-universe-light');
});
test('an active Echo theme change in another tab updates the open Connect view',()=>{
 nav('connect');
 const onStorage=listeners['window:storage'];
 assert.equal(typeof onStorage,'function');
 onStorage({key:'project-echo:v1',newValue:JSON.stringify({schema:1,profile:{theme:'little-universe-dark'}})});
 assert.equal(document.documentElement.dataset.theme,'little-universe-dark');
 assert.match(page(),/connect-page/);
 onStorage({key:'project-echo:v1',newValue:JSON.stringify({schema:1,profile:{theme:'continuum-light'}})});
 assert.equal(document.documentElement.dataset.theme,'continuum-light');
 assert.match(page(),/connect-page/);
});
test('Toolbox links Glowkeep and accepts new external tools',()=>{
 nav('tools');
 assert.match(page(),/Glowkeep/);
 assert.match(page(),/random3\/settings\/pages/);
 assert.match(page(),/LUMEN · Keepsakes/);
 assert.match(page(),/PRINCE OS/);
 assert.match(page(),/CONTINUUM/);
 click('new-tool');
 assert.ok(getNode('#editor-modal').open);
 submit('tool-form',{id:'',name:'Study Desk',category:'Learning',icon:'✦',description:'A personal learning dashboard',launchUrl:'https://example.com/study',sourceUrl:''});
 assert.match(page(),/Study Desk/);
 assert.match(page(),/https:\/\/example.com\/study/);
});
