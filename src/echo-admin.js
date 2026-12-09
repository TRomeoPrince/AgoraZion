import { echoAIAdminAccess, echoAIAdminUsage } from './echo-ai.js';

const number = value => Number(value || 0).toLocaleString();
const node = (tag, className, value) => {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (value !== undefined) item.textContent = String(value);
  return item;
};
function metric(label, value, note = '') {
  const card = node('article', 'echo-admin-metric');
  card.append(node('span', 'echo-admin-metric-label', label), node('strong', 'echo-admin-metric-value', value));
  if (note) card.append(node('small', '', note));
  return card;
}
function table(headers, rows, empty) {
  const wrapper = node('div', 'echo-admin-table-wrap');
  const tableNode = node('table', 'echo-admin-table');
  const thead = node('thead'), headRow = node('tr');
  headers.forEach(label => headRow.append(node('th', '', label)));
  thead.append(headRow); tableNode.append(thead);
  const tbody = node('tbody');
  if (!rows.length) {
    const tr = node('tr'), td = node('td', 'echo-admin-empty', empty);
    td.colSpan = headers.length; tr.append(td); tbody.append(tr);
  } else rows.forEach(values => {
    const tr = node('tr');
    values.forEach(value => tr.append(node('td', '', value)));
    tbody.append(tr);
  });
  tableNode.append(tbody); wrapper.append(tableNode); return wrapper;
}
function budgetCard(label, budget) {
  const card = node('article', 'echo-admin-budget');
  const used = Number(budget.used_tokens || 0), reserved = Number(budget.reserved_tokens || 0);
  const limit = Number(budget.daily_limit_tokens || 0), percent = limit ? Math.min(100, (used + reserved) / limit * 100) : 0;
  const top = node('div', 'echo-admin-budget-top');
  top.append(node('strong', '', label), node('span', '', number(used + reserved) + ' / ' + number(limit)));
  const track = node('div', 'echo-admin-budget-track');
  const fill = node('span', 'echo-admin-budget-fill'); fill.style.width = percent.toFixed(1) + '%'; track.append(fill);
  card.append(top, track, node('small', '', number(budget.remaining_tokens) + ' tokens remaining · UTC reset'));
  return card;
}
function renderReadiness(readiness = {}) {
  const section = node('section', 'echo-admin-section echo-admin-readiness');
  section.append(node('h3', '', 'Gateway readiness'));
  const items = [
    ['Groq inference', readiness.inference_configured, 'Add GROQ_API_KEY as a Cloudflare Worker secret.'],
    ['Usage database', readiness.usage_storage_configured, 'Bind the staging D1 database as USAGE_DB.'],
    ['Daily token budgets', readiness.budget_enforcement_enabled, 'Enable BUDGET_ENFORCEMENT=true for staging.'],
    ['Admin allowlist', readiness.admin_allowlist_configured, 'Add your Connect user ID to ADMIN_USER_IDS.']
  ];
  const list = node('div', 'echo-admin-readiness-grid');
  items.forEach(([label, ready, help]) => {
    const item = node('article', 'echo-admin-readiness-item ' + (ready ? 'is-ready' : 'is-missing'));
    const status = node('span', 'echo-admin-readiness-status', ready ? 'Ready' : 'Needs setup');
    item.append(node('strong', '', label), status);
    if (!ready) item.append(node('small', '', help));
    list.append(item);
  });
  section.append(list);
  return section;
}
function renderMetrics(root, analytics, readiness) {
  const content = node('div', 'echo-admin-results');
  const summary = analytics.summary || [];
  const total = summary.reduce((sum, row) => sum + row.requests, 0);
  const tokens = summary.reduce((sum, row) => sum + row.total_tokens, 0);
  const fallbacks = summary.reduce((sum, row) => sum + row.fallback_requests, 0);
  const actors = summary.reduce((sum, row) => sum + row.actors, 0);
  const kpis = node('div', 'echo-admin-metrics');
  kpis.append(metric('Requests', number(total), 'Last ' + analytics.period_days + ' days'), metric('Tokens used', number(tokens), 'Provider-reported usage'), metric('Fallback requests', number(fallbacks), total ? ((fallbacks / total) * 100).toFixed(1) + '% of requests' : 'No requests yet'), metric('Active actors', number(actors), 'Public visitors + private accounts'));
  content.append(kpis, renderReadiness(readiness));
  const tier = table(['Access tier','Requests','Prompt tokens','Completion tokens','Total tokens','Fallbacks','Actors'], summary.map(row => [row.access_tier,number(row.requests),number(row.prompt_tokens),number(row.completion_tokens),number(row.total_tokens),number(row.fallback_requests),number(row.actors)]), 'No usage events recorded in this period.');
  content.append(node('section','echo-admin-section')); content.lastChild.append(node('h3','','Usage by access tier'),tier);
  const budgets = node('section','echo-admin-section'); budgets.append(node('h3','','Today’s shared token budgets'));
  budgets.append(budgetCard('Public service',analytics.daily_budgets.public),budgetCard('Private service',analytics.daily_budgets.private));
  budgets.append(node('p','echo-admin-note','Per visitor: ' + number(analytics.daily_budgets.per_visitor_limit_tokens) + ' tokens/day · Per account: ' + number(analytics.daily_budgets.per_account_limit_tokens) + ' tokens/day.'));
  content.append(budgets);
  const dailyRows = (analytics.daily || []).map(row => [row.day,row.access_tier,number(row.requests),number(row.total_tokens)]);
  const dailySection = node('section','echo-admin-section'); dailySection.append(node('h3','','Daily activity'),table(['UTC date','Tier','Requests','Tokens'],dailyRows,'No daily activity yet.')); content.append(dailySection);
  const modelRows = (analytics.models || []).map(row => [row.model,row.routed_model,row.access_tier,number(row.requests),number(row.total_tokens),number(row.fallback_requests)]);
  const modelSection = node('section','echo-admin-section'); modelSection.append(node('h3','','Model routing'),table(['Served model','Routed model','Tier','Requests','Tokens','Fallbacks'],modelRows,'No model usage recorded.')); content.append(modelSection);
  const accountRows = (analytics.top_private_accounts || []).map(row => [row.account_ref,number(row.requests),number(row.total_tokens),number(row.fallback_requests)]);
  const accountSection = node('section','echo-admin-section'); accountSection.append(node('h3','','Highest-usage private accounts'),table(['Pseudonymous account ref','Requests','Tokens','Fallbacks'],accountRows,'No private account usage recorded.'));
  accountSection.append(node('p','echo-admin-note','Account references are shortened SHA-256 hashes. Raw account IDs and conversation content are never displayed.'));
  content.append(accountSection);
  root.replaceChildren(content);
}
export function initEchoAdminPanel(root = document) {
  const panel = root.querySelector('#echo-admin-panel');
  if (!panel || panel.dataset.initialized === 'true') return;
  panel.dataset.initialized = 'true';
  const status = panel.querySelector('[data-admin-status]');
  const body = panel.querySelector('[data-admin-body]');
  const period = panel.querySelector('[data-admin-period]');
  const refresh = panel.querySelector('[data-admin-refresh]');
  const setStatus = message => { status.textContent = message; };
  let readiness = {};
  async function load() {
    refresh.disabled = true; setStatus('Loading operational metrics…');
    try {
      const result = await echoAIAdminUsage(Number(period.value));
      renderMetrics(body, result.analytics, readiness);
      setStatus('Updated ' + new Date(result.analytics.generated_at * 1000).toLocaleString() + '.');
    } catch (error) {
      body.replaceChildren();
      setStatus(error.message || 'Operational metrics could not be loaded.');
    } finally { refresh.disabled = false; }
  }
  refresh.addEventListener('click', load);
  period.addEventListener('change', load);
  setStatus('Checking administrator access…');
  echoAIAdminAccess().then(({access}) => {
    readiness = access.readiness || {};
    if (access.is_admin) {
      panel.dataset.authorized = 'true';
      refresh.hidden = false; period.hidden = false;
      load();
      return;
    }
    body.replaceChildren(renderReadiness(access.readiness));
    const notice = node('div','echo-admin-access-notice');
    notice.append(node('p','',access.configuration_required
      ? 'Administrator access has not been configured for this staging gateway.'
      : 'This Agora Connect account is not on the administrator allowlist.'));
    if (access.configuration_required) {
      const label = node('label','echo-admin-id-label','Your Agora Connect user ID');
      const value = node('code','echo-admin-user-id',access.user_id);
      const copy = node('button','outline-btn','Copy user ID'); copy.type = 'button';
      copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(access.user_id);setStatus('Your user ID was copied.');}catch{setStatus('Copy is unavailable. Select the ID above and copy it manually.');}});
      label.append(value,copy); notice.append(label);
      notice.append(node('small','echo-admin-note','Add this exact ID to the staging Worker variable ADMIN_USER_IDS. For multiple administrators, separate IDs with commas. Never add this ID to public frontend code.'));
    }
    body.append(notice);
    refresh.hidden = true; period.hidden = true;
    setStatus('Administrator access required.');
  }).catch(error => {
    body.replaceChildren();
    setStatus(error.message || 'Sign in through Agora Connect to check administrator access.');
    refresh.hidden = true; period.hidden = true;
  });
}
