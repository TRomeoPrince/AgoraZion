import { echoAIChat, getEchoAISessionToken } from './echo-ai.js';

const SYSTEM_PROMPT = 'You are ECHO AI, the shared intelligence assistant for Agora Zion. Be accurate, practical, clear and concise. Explain technical topics step by step when useful. Do not claim to have accessed systems, files or accounts unless the connected application has actually provided that information.';
let messages = [];
let busy = false;

function addMessage(role, content, meta = '') {
  const list = document.querySelector('#echo-ai-messages');
  if (!list) return;
  const article = document.createElement('article');
  article.className = 'echo-ai-message echo-ai-' + role;
  const label = document.createElement('span');
  label.className = 'echo-ai-message-label';
  label.textContent = role === 'user' ? 'YOU' : role === 'assistant' ? 'ECHO AI' : 'NOTICE';
  const body = document.createElement('p');
  body.textContent = content;
  article.append(label, body);
  if (meta) {
    const detail = document.createElement('small');
    detail.className = 'echo-ai-message-meta';
    detail.textContent = meta;
    article.append(detail);
  }
  list.append(article);
  list.scrollTop = list.scrollHeight;
}

function setBusy(value) {
  busy = value;
  const send = document.querySelector('#echo-ai-send');
  const input = document.querySelector('#echo-ai-input');
  if (send) {
    send.disabled = value;
    send.textContent = value ? 'Thinking…' : 'Send';
  }
  if (input) input.disabled = value;
}

function showWelcome() {
  const list = document.querySelector('#echo-ai-messages');
  if (!list) return;
  list.replaceChildren();
  const welcome = document.createElement('div');
  welcome.className = 'echo-ai-welcome';
  const heading = document.createElement('h3');
  heading.textContent = 'Ideas into action.';
  const copy = document.createElement('p');
  copy.textContent = getEchoAISessionToken()
    ? 'Ask about your work, explore an idea, or solve a difficult problem.'
    : 'Sign in through Agora Connect to use ECHO AI. Your account session protects access to the shared inference service.';
  welcome.append(heading, copy);
  if (!getEchoAISessionToken()) {
    const link = document.createElement('a');
    link.href = '#/connect';
    link.className = 'echo-ai-signin-link';
    link.textContent = 'Open Agora Connect →';
    welcome.append(link);
  }
  list.append(welcome);
}

function resetConversation() {
  messages = [];
  showWelcome();
}

async function submitMessage(event) {
  event.preventDefault();
  if (busy) return;
  const input = document.querySelector('#echo-ai-input');
  const mode = document.querySelector('#echo-ai-mode')?.value || 'auto';
  const content = input?.value.trim() || '';
  if (!content) return;
  if (!getEchoAISessionToken()) {
    addMessage('notice', 'Please sign in through Agora Connect before sending a message.');
    return;
  }

  messages.push({ role: 'user', content });
  addMessage('user', content);
  input.value = '';
  setBusy(true);
  try {
    const result = await echoAIChat([
      { role: 'system', content: SYSTEM_PROMPT },
      ...messages.slice(-28),
    ], { mode });
    messages.push({ role: 'assistant', content: result.content });
    const modelName = result.model === 'openai/gpt-oss-120b' ? 'GPT-OSS 120B' : 'GPT-OSS 20B';
    addMessage('assistant', result.content, result.fallback_used
      ? modelName + ' · fallback route'
      : modelName + (mode === 'auto' ? ' · automatic routing' : ' · ' + mode + ' mode'));
  } catch (error) {
    addMessage('notice', error.message || 'ECHO AI could not complete that request.');
  } finally {
    setBusy(false);
    input?.focus();
  }
}

export function initEchoAI() {
  const dialog = document.querySelector('#echo-ai-dialog');
  const launcher = document.querySelector('#echo-ai-button');
  const form = document.querySelector('#echo-ai-form');
  const close = document.querySelector('[data-echo-ai-close]');
  const fresh = document.querySelector('[data-echo-ai-new]');
  const input = document.querySelector('#echo-ai-input');
  if (!dialog || !launcher || !form) return;

  showWelcome();
  launcher.addEventListener('click', () => {
    if (!dialog.open) dialog.showModal();
    input?.focus();
  });
  close?.addEventListener('click', () => dialog.close());
  fresh?.addEventListener('click', resetConversation);
  form.addEventListener('submit', submitMessage);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  input?.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
}
