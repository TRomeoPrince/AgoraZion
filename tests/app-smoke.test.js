import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Minimal DOM harness to exercise all view templates and workspace handshakes without npm dependencies.
const listeners={};
const frameMessages=[];
const themeValues={
  light:{
    '--canvas':'#f7f6f2','--surface':'#ffffff','--surface-soft':'#fafaf7','--ink':'#202534',
    '--muted':'#858994','--soft-ink':'#5d6370','--border':'#e8e9e5','--nav':'#f2f2ee',
    '--nav-active':'#e9ebdf','--accent':'#859e6b','--dark':'#182237','--lime':'#d6e9b9',
    '--shadow':'0 13px 45px rgba(27,35,46,.055)','--headline':'"Space Grotesk","DM Sans",sans-serif',
    '--radius':'18px',colorScheme:'light',heroBackground:'linear-gradient(105deg,#182134 2%,#222e46 66%,#1b2944)',heroAccent:'#cde4b3'
  },
  dark:{
    '--canvas':'#121a27','--surface':'#1a2534','--surface-soft':'#1e2b39','--ink':'#edf1ef',
    '--muted':'#9ca8b4','--soft-ink':'#c3cbd0','--border':'#303d4a','--nav':'#172130',
    '--nav-active':'#293a3b','--accent':'#bfd79e','--dark':'#d3e7b8','--lime':'#bfd79e',
    '--shadow':'none','--headline':'"Space Grotesk","DM Sans",sans-serif',
    '--radius':'18px',colorScheme:'dark',heroBackground:'linear-gradient(105deg,#101829,#202e4b)',heroAccent:'#cde4b3'
  },
  'continuum-light':{
    '--canvas':'#f5f7f3','--surface':'#ffffff','--surface-soft':'#f8faf7','--ink':'#172b26',
    '--muted':'#73817b','--soft-ink':'#50645b','--border':'#e4eae3','--nav':'#fbfcfa',
    '--nav-active':'#ebf4eb','--accent':'#245444','--dark':'#245444','--lime':'#b9e6bb',
    '--shadow':'0 8px 32px rgba(26,51,40,.035)','--headline':'"Space Grotesk","DM Sans",sans-serif',
    '--radius':'18px',colorScheme:'light',heroBackground:'radial-gradient(circle at 75% 35%,#336c4e 0,transparent 46%),linear-gradient(120deg,#173d31 0%,#235744 55%,#234935 100%)',heroAccent:'#cde4b3'
  },
  'continuum-dark':{
    '--canvas':'#0e1916','--surface':'#172520','--surface-soft':'#172921','--ink':'#e8f1e9',
    '--muted':'#a7b8ae','--soft-ink':'#c5d1c9','--border':'#2b4035','--nav':'#121f1a',
    '--nav-active':'#223d2c','--accent':'#a2d8b1','--dark':'#a2d8b1','--lime':'#81b994',
    '--shadow':'0 8px 32px rgba(0,0,0,.13)','--headline':'"Space Grotesk","DM Sans",sans-serif',
    '--radius':'18px',colorScheme:'dark',heroBackground:'radial-gradient(circle at 75% 35%,#294d3d 0,transparent 46%),linear-gradient(120deg,#0e1916 0%,#173b2d 55%,#14291f 100%)',heroAccent:'#cde4b3'
  },
  'little-universe-light':{
    '--canvas':'#faf8f3','--surface':'#ffffff','--surface-soft':'#f5f0e7','--ink':'#222c3e',
    '--muted':'#68768a','--soft-ink':'#526076','--border':'#e7ded1','--nav':'#f7f1e8',
    '--nav-active':'#eee2d1','--accent':'#ad7844','--dark':'#1c2943','--lime':'#ad7844',
    '--shadow':'0 12px 38px rgba(35,36,47,.07)','--headline':'Georgia,"Times New Roman",serif',
    '--radius':'18px',colorScheme:'light',heroBackground:'radial-gradient(circle at 75% 35%,#3c4a68 0,transparent 46%),linear-gradient(120deg,#10182c 0%,#253451 55%,#1b2945 100%)',heroAccent:'#e8c99a'
  },
  'little-universe-dark':{
    '--canvas':'#10182c','--surface':'#19243b','--surface-soft':'#212e47','--ink':'#f6f0e5',
    '--muted':'#adbad0','--soft-ink':'#d2dbea','--border':'rgba(241,231,216,.15)','--nav':'#141e33',
    '--nav-active':'#293852','--accent':'#e8c99a','--dark':'#e9caa0','--lime':'#e8c99a',
    '--shadow':'0 18px 48px rgba(0,0,0,.2)','--headline':'Georgia,"Times New Roman",serif',
    '--radius':'18px',colorScheme:'dark',heroBackground:'radial-gradient(circle at 75% 35%,#3c4a68 0,transparent 46%),linear-gradient(120deg,#10182c 0%,#253451 55%,#1b2945 100%)',heroAccent:'#e8c99a'
  }
};
const mkNode=()=>({innerHTML:'',textContent:'',value:'',dataset:{},open:false,style:{},
  classList:{toggle(){},add(){},remove(){}},setAttribute(){},removeAttribute(){},addEventListener(){},
  showModal(){this.open=true;},close(){this.open=false;},append(){},remove(){},querySelector(){return null;}});
const nodes=new Map();
const getNode=k=>{if(!nodes.has(k)){const node=mkNode();node.selector=k;nodes.set(k,node);}return nodes.get(k);};
const makeFrame=module=>({dataset:{module},style:{},contentWindow:{postMessage(message,origin){frameMessages.push({module,message,origin});}},
  addEventListener(name,handler){this['on'+name]=handler;}});
const princeFrame=makeFrame('prince-ai');
princeFrame.src='';
const princeOffline=mkNode();princeOffline.hidden=false;
const mainNode=getNode('#main');
mainNode.querySelector=selector=>{
  if(selector==='#prince-ai-frame')return princeFrame;
  if(selector==='[data-princeai-offline]')return princeOffline;
  return null;
};
const engineeringFrame=makeFrame('continuum');
const embeddedWorkspaceFrames=['prince-os','little-universe','lumen'].map(makeFrame);
globalThis.document={
  documentElement:{dataset:{}},body:{},
  querySelector:getNode,
  querySelectorAll:selector=>{
    if(selector!=='iframe[data-module], #engineering-frame')return [];
    const html=getNode('#main').innerHTML;
    const frames=[];
    if(html.includes('data-module="prince-ai"'))frames.push(princeFrame);
    for(const frame of embeddedWorkspaceFrames){
      if(html.includes('data-module="'+frame.dataset.module+'"'))frames.push(frame);
    }
    if(html.includes('id="engineering-frame"'))frames.push(engineeringFrame);
    return frames;
  },
  createElement:()=>mkNode(),addEventListener(name,handler){listeners[name]=handler;}
};
globalThis.getComputedStyle=node=>{
  const values=themeValues[document.documentElement.dataset.theme]||themeValues.light;
  return {
    getPropertyValue:name=>values[name]||'',
    colorScheme:values.colorScheme,
    fontFamily:'"DM Sans",system-ui,sans-serif',
    backgroundColor:node===document.body?values['--canvas']:node?.selector?.includes('.primary-btn')?values['--dark']:values['--surface'],
    color:node?.selector?.includes('.primary-btn')?'#ffffff':node?.selector?.includes('.hero h2 em')?values.heroAccent:node?.selector?.includes('.hero p')?values['--muted']:node?.selector?.includes('.hero')?'#ffffff':values['--ink'],
    borderColor:values['--border'],
    borderRadius:node?.selector?.includes('.surface-card')?'18px':'10px',
    boxShadow:values['--shadow'],
    backgroundImage:values.heroBackground || ''
  };
};
globalThis.window={addEventListener(name,handler){listeners['window:'+name]=handler;},
  matchMedia:()=>({matches:false}),scrollTo(){},confirm:()=>true};
globalThis.location={hash:'#/prince-os',search:'',hostname:'127.0.0.1',protocol:'http:',origin:'http://127.0.0.1:8001'};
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
test('direct hash loading renders the requested initial route before any navigation',()=>{
  assert.match(page(),/Bring the work/);
  assert.equal(document.title,'Founder OS — Agora Zion');
});
test('Overview galaxy exposes hands-on motion, speed, zoom and reset controls',()=>{
  nav('home');const html=page();
  assert.ok(!html.includes('galaxy-controls'),'The visible speed/pause control bar should be removed');
  assert.match(html,/Double-tap empty space to pause/);
  assert.match(html,/Hold right to speed up \/ left to slow down/);
  assert.match(html,/Drag the galaxy to steer/); assert.match(html,/Scroll or pinch to fly in/); assert.match(html,/Tap to enter/); assert.match(html,/class="galaxy-canvas"/);
});
test('Overview uses the immersive shared 3D solar-system canvas',()=>{
  nav('home');const html=page();
  assert.ok(html.includes('orbital-galaxy-3d'));
  assert.match(html,/class="galaxy-canvas"/);
  assert.ok(!html.includes('galaxy-controls'));
  assert.ok(!html.includes('galaxy-orbit orbit-1'));
  assert.ok(!html.includes('command-centre-workspaces'));
});
test('shared galaxy engine uses deep-space rendering and elastic solar node dragging',()=>{
 const source=readFileSync(new URL('../src/universe.js',import.meta.url),'utf8');
 const styles=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 assert.match(source,/c\.fillStyle = '#03050a'/);
 assert.match(source,/nodeDragVelocity/);
 assert.match(source,/neighbor\.offset/);
 assert.match(source,/kind: hit \? 'move' : 'orbit'/);
  assert.match(source,/this\.zoom = clamp\(this\.zoom \* Math\.exp/);
  assert.match(source,/if\(this\.zoomFocusId\)/);
  assert.match(source,/const pointerTarget=this\.hitTest\(this\.coords\(event\)\)/);
  assert.match(source,/this\.entryTimer=setTimeout/);
  assert.match(source,/this\.cameraTarget\.x\+\=\(0-this\.cameraTarget\.x\)\*ease/);
  assert.match(source,/this\.zoom>6\.2&&!this\.entryTriggered/);
  assert.match(source,/this\.speed = 0\.5/);
  assert.match(source,/this\.speed=\.5;this\.paused=false/);
  assert.match(source,/this\.lastTapAt/);
  assert.match(source,/this\.longPressTimer\s*=\s*setTimeout/);
 assert.match(styles,/\.orbital-galaxy-3d\{background:.*#03050a!important/s);
});
test('initial landing contains the Command Centre workspace dashboard',()=>{
  nav('home');
  assert.equal(document.title,'Overview — Agora Zion');
  assert.match(page(),/COMMAND CENTRE · OVERVIEW/);
  assert.match(page(),/Where builders/);
  assert.match(page(),/class="galaxy-canvas"/);
  assert.ok(!page().includes('command-centre-workspaces'),'Duplicate workspace cards should not replace orbital navigation');

  assert.match(page(),/Active · Stored locally in browser/);
  assert.match(page(),/data-action="export"/);

});
test('renders every app view and updates the browser title for each route',()=>{
 const routes=[['universe','Your constellation','The Universe'],['tools','Everything,','Workspace Directory'],['connect','Connect your accounts','Agora Connect'],['engineering','Your projects, their history','Engineering Memory'],['prince-os','Bring the work','Founder OS'],['prince-ai','PrinceAI is waiting on this device.','PrinceAI · SENTINEL'],['little-universe','Your friendship, among the stars.','Little Universe'],['lumen','Your memories, among the stars.','LUMEN · Keepsakes'],['timeline','The story so far','Time Machine'],['lab','Where “what if” lives','Idea Laboratory'],['vault','Words that outlast today','Legacy Vault'],['settings','Take your world with you','Appearance & Settings']];
 for(const [route,content,title] of routes){
   nav(route);assert.ok(page().includes(content),`Missing ${route} content`);
   assert.equal(document.title,`${title} — Agora Zion`,`Incorrect title for ${route}`);
 }
});
test('PrinceAI / SENTINEL is embedded as a native Agora workspace',()=>{
 nav('tools');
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
 assert.equal(latest.message.tokens.hero.background,themeValues.light.heroBackground);
 assert.equal(latest.message.tokens.hero.heroAccent,themeValues.light.heroAccent);
 assert.equal(princeOffline.hidden,false);
 click('retry-prince-ai');
 assert.match(princeFrame.src,/embed=1/);
 assert.match(princeFrame.src,/retry=/);
 const onMessage=listeners['window:message'];
 onMessage({origin:'http://127.0.0.1:8000',source:princeFrame.contentWindow,data:{type:'agora:workspace-ready',module:'princeai'}});
 assert.equal(princeOffline.hidden,true);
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
 assert.match(page(),/continuum\/index\.html\?embed=1&amp;theme=little-universe-light/);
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


test('Overview mobile shell hides desktop sidebar below 1024px and retains bottom navigation',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const styles=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 assert.match(styles,/@media\(max-width:1023px\)[\s\S]*?\.sidebar\{display:none!important\}/);
 assert.match(styles,/\.app-shell\{grid-template-columns:minmax\(0,1fr\)!important\}/);
 assert.match(styles,/\.mobile-nav\{display:flex!important/);
 assert.match(styles,/main\{margin-left:0!important;padding-left:20px!important;padding-right:20px!important\}/);
 assert.match(html,/>✳︎<small>Little Universe<\/small>/);
 assert.match(html,/>✳︎<small>Idea Lab<\/small>/);
});
test('Overview receives its own cosmic surface and engineered galaxy frame',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 const styles=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 const universe=readFileSync(new URL('../src/universe.js',import.meta.url),'utf8');
 assert.match(app,/overview-immersive', route === 'home'/);
 assert.match(app,/GALAXY NAVIGATION/);
 assert.match(styles,/background:#0B1120/);
 assert.match(styles,/rgba\(212,175,55,\.18\)/);
 assert.match(universe,/this\.w<640\?\.78:1/);
 assert.match(universe,/shortLabels/);
 assert.match(universe,/rgba\(5, 8, 17, 0\.72\)/);
});
test('an idea can be promoted to a project and moves to In motion; plain projects leave ideas alone',()=>{
 nav('lab');
 submit('idea-form',{id:'',title:'Promo Idea',description:'Worth building',stage:'spark',tag:'Test'});
 const stageOf=title=>{const html=page();const at=html.indexOf(title);const inMotion=html.indexOf('In motion'),madeReal=html.indexOf('Made real');return at<0?'missing':at<inMotion?'spark':at<madeReal?'building':'shipped';};
 assert.equal(stageOf('Promo Idea'),'spark');
 const card=page().split('</article>').find(chunk=>chunk.includes('<h3>Promo Idea</h3>'));
 const id=card?.match(/data-action="promote-idea" data-id="([^"]+)"/)?.[1];
 assert.ok(id,'promote button exists for a Someday idea');
 click('promote-idea',id);
 assert.ok(getNode('#editor-modal').open);
 assert.match(getNode('#modal-root').innerHTML,/ready to become a real project/);
 assert.ok(getNode('#modal-root').innerHTML.includes(`name="promoteIdea" value="${id}"`),'promotion marker carries the idea id');
 assert.match(getNode('#modal-root').innerHTML,/value="Promo Idea"/);
 nav('universe');
 submit('project-form',{id:'',promoteIdea:'',name:'Plain Project',description:'',category:'creative',status:'Exploring',url:'',year:'2026'});
 nav('lab');
 assert.equal(stageOf('Promo Idea'),'spark','a plain project must not move ideas');
 nav('universe');
 submit('project-form',{id:'',promoteIdea:id,name:'Promo Idea',description:'Worth building',category:'creative',status:'Exploring',url:'',year:'2026'});
 assert.match(page(),/Promo Idea/);
 nav('lab');
 assert.equal(stageOf('Promo Idea'),'building','promoted idea moves to In motion');
});


test('embedded workspaces share a consistent responsive shell with truthful load state and standalone access', () => {
  for (const route of ['engineering', 'prince-os', 'little-universe', 'lumen']) {
    nav(route);
    assert.match(page(), new RegExp('data-workspace-shell="' + route + '"'));
    assert.match(page(), new RegExp('data-workspace-frame[^>]*data-module="' + route + '"[^>]*data-workspace-route="' + route + '"'));
    assert.match(page(), /data-frame-status/);
    assert.match(page(), /data-action="reload-workspace"/);
    assert.match(page(), /Open standalone/);
  }
  const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(appSource, /setupEmbeddedWorkspaceFrames\(\)/);
  assert.match(appSource, /addEventListener\('load'/);
  assert.match(appSource, /addEventListener\('error'/);
  assert.match(styles, /\.embedded-workspace-shell\[data-frame-state="ready"\]/);
  assert.match(styles, /\.embedded-workspace-shell\[data-frame-state="error"\]/);
  assert.match(styles, /scroll-snap-type:\s*x proximity/);
  assert.match(styles, /env\(safe-area-inset-left\)/);
});


test('all four embedded workspaces receive the active theme through their preserved bridge identities', () => {
  const routes = [
    ['engineering', 'continuum'],
    ['prince-os', 'prince-os'],
    ['little-universe', 'little-universe'],
    ['lumen', 'lumen']
  ];
  const themes = ['light', 'dark', 'cosmic', 'continuum-light', 'continuum-dark', 'little-universe-light', 'little-universe-dark'];
  for (const theme of themes) {
    nav('settings');
    click('set-theme', null, { theme });
    for (const [route, module] of routes) {
      nav(route);
      const latest = frameMessages.at(-1);
      assert.equal(latest.module, module, route + ' frame identity');
      assert.equal(latest.message.type, 'agora:theme', route + ' theme event');
      assert.equal(latest.message.theme, theme, route + ' active theme');
      assert.equal(latest.origin, 'http://127.0.0.1:8001');
    }
  }
  nav('settings');
  click('set-theme', null, { theme: 'light' });
});


test('embedded workspace readiness waits for its same-origin bridge and offers a working reload action', () => {
  const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(source, /armHandshakeTimeout/);
  assert.match(source, /Page loaded; connecting to workspace/);
  assert.match(source, /Workspace did not respond\. Try Reload or open standalone/);
  assert.match(source, /event\.data\?\.type==='agora:workspace-ready'/);
  assert.match(source, /event\.origin!==location\.origin/);
  assert.match(source, /frameStatus\.lastChild\.textContent='Workspace ready'/);
  assert.match(source, /if\(a==='reload-workspace'\)/);
  assert.match(source, /frame\.src=frame\.src/);
  assert.match(source, /data-action=\"reload-workspace\"/);
});
