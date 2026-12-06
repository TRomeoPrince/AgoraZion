import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRINCE_AI_ORIGIN,
  buildPrinceAIEmbedURL,
  isPrinceAIReadyMessage,
  postPrinceAITheme
} from '../src/princeai-bridge.js';

test('builds a cross-origin PrinceAI iframe URL with the Agora host origin',()=>{
  const url=buildPrinceAIEmbedURL('https://tromeoprince.github.io');
  assert.equal(url,'http://127.0.0.1:8000/?embed=1&parentOrigin=https%3A%2F%2Ftromeoprince.github.io');
  const dev=buildPrinceAIEmbedURL('http://127.0.0.1:8001');
  assert.match(dev,/parentOrigin=http%3A%2F%2F127\.0\.0\.1%3A8001/);
});

test('only the registered PrinceAI frame can complete the appearance handshake',()=>{
  const target={};
  const ready={origin:PRINCE_AI_ORIGIN,source:target,data:{type:'agora:workspace-ready',module:'princeai'}};
  assert.equal(isPrinceAIReadyMessage(ready,target),true);
  assert.equal(isPrinceAIReadyMessage({...ready,origin:'https://example.com'},target),false);
  assert.equal(isPrinceAIReadyMessage({...ready,source:{}},target),false);
  assert.equal(isPrinceAIReadyMessage({...ready,data:{type:'agora:workspace-ready',module:'other'}},target),false);
});

test('appearance messages accept only the six canonical Agora themes',()=>{
  for(const theme of ['light','dark','continuum-light','continuum-dark','little-universe-light','little-universe-dark']){
    const target={messages:[],postMessage(message,origin){this.messages.push({message,origin});}};
    assert.equal(postPrinceAITheme(target,theme,{accent:'#ad7844'}),true);
    assert.equal(target.messages[0].origin,PRINCE_AI_ORIGIN);
    assert.equal(target.messages[0].message.type,'agora:theme');
    assert.equal(target.messages[0].message.theme,theme);
  }
  const target={postMessage(){throw new Error('must not send');}};
  assert.equal(postPrinceAITheme(target,'not-a-theme',{}),false);
});
