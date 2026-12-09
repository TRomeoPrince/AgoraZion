import { icon } from '../icons.js';
import { escapeHtml as E, sumTransactions, formatMoney, monthSeries, shortDate } from '../core.js';
import { sectionHeader, emptyState, projectName } from '../layout.js';
function chartMarkup(series, currency) {
  const max = Math.max(1, ...series.map(function (v) { return Math.max(v.income, v.expenses); }));
  const hasData = series.some(function (v) { return v.income > 0 || v.expenses > 0; });
  if (!hasData) return "<div class='chart-empty'>" + icon('activity', 29) +
    "<strong>Your chart starts with your first entry.</strong><span>No imaginary profits, no fabricated transactions.</span></div>";
  return "<div class='chart-bars' role='img' aria-label='Monthly income and expenses over the last six months'>" +
    series.map(function (m) {
      const incomeH = m.income ? Math.max(5, m.income / max * 100) : 0;
      const expenseH = m.expenses ? Math.max(5, m.expenses / max * 100) : 0;
      return "<div class='chart-group'><div class='chart-pair'><div class='chart-bar income' style='height:" + incomeH +
        "%' title='" + E(m.label + ' income: ' + formatMoney(m.income, currency)) + "'></div>" +
        "<div class='chart-bar expense' style='height:" + expenseH + "%' title='" + E(m.label + ' expenses: ' + formatMoney(m.expenses, currency)) +
        "'></div></div><span>" + E(m.label) + "</span></div>";
    }).join('') + "</div>";
}
export function renderFinance(data, ui) {
  const currency = ui.financeCurrency || data.settings.currency;
  const sums = sumTransactions(data.transactions, currency);
  const series = monthSeries(data.transactions, currency);
  const transactions = data.transactions.filter(function (t) { return t.currency === currency; })
    .slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
  const rows = transactions.slice(0, 30).map(function (t) {
    return "<div class='transaction-row'><span class='transaction-icon " + E(t.kind) + "'>" +
      icon(t.kind === 'income' ? 'trend' : 'wallet', 19) + "</span><div class='transaction-details'><strong>" +
      E(t.label) + "</strong><small>" + shortDate(t.date) + " · " + E(projectName(data, t.projectId)) +
      "</small></div><div class='transaction-amount " + E(t.kind) + "'>" +
      (t.kind === 'income' ? '+' : '−') + E(formatMoney(t.amount, currency)) + "</div>" +
      "<button class='bare-icon' data-action='delete-transaction' data-id='" + E(t.id) + "' aria-label='Delete transaction'>" +
      icon('trash', 16) + "</button></div>";
  }).join('');
  const tabs = ['UGX', 'USD'].map(function (c) {
    return "<button class='currency-tab " + (c === currency ? 'selected' : '') + "' data-currency='" + c + "'>" + c + "</button>";
  }).join('');
  return sectionHeader('YOUR FINANCIAL JOURNAL', 'My Money', 'Clarity over money, without pretending to be a bank.',
    "<button class='btn btn-primary' data-action='new-transaction'>" + icon('plus', 17) + " Add transaction</button>") +
    "<div class='finance-banner'>" + icon('shield', 19) +
    "<span>This is a private, manual journal in your browser. No banking connection, sync, or investment advice.</span>" +
    "<div class='currency-switch'>" + tabs + "</div></div>" +
    "<div class='finance-stats'><div class='finance-stat'><span>Total recorded income</span><strong>" +
    E(formatMoney(sums.income, currency)) + "</strong><small>" + icon('trend', 15) + " Incoming</small></div>" +
    "<div class='finance-stat'><span>Total recorded expenses</span><strong>" + E(formatMoney(sums.expenses, currency)) +
    "</strong><small>" + icon('wallet', 15) + " Outgoing</small></div>" +
    "<div class='finance-stat highlight'><span>Recorded net balance</span><strong>" +
    E(formatMoney(sums.net, currency)) + "</strong><small>" + icon('activity', 15) + " Income minus expenses</small></div></div>" +
    "<div class='panel chart-panel'><div class='panel-heading'><div><span class='eyebrow'>6-MONTH VIEW</span><h2>Cashflow at a glance</h2></div>" +
    "<div class='chart-legend'><span><i class='legend-income'></i> Income</span><span><i class='legend-expense'></i> Expenses</span></div></div>" +
    chartMarkup(series, currency) + "</div>" +
    "<section class='panel transactions-panel'><div class='panel-heading'><div><span class='eyebrow'>LEDGER</span><h2>Recent entries</h2></div>" +
    "<span class='row-count'>" + transactions.length + " records in " + currency + "</span></div>" +
    "<div class='transaction-list'>" + (rows || emptyState('wallet', 'No entries yet', 'Add income or an expense to build your personal financial picture.', 'new-transaction', 'Add an entry')) +
    "</div></section><p class='finance-footnote'>" + icon('info', 15) +
    " UGX and USD are tracked separately. No exchange rates are assumed. This is not a statement of actual bank balances.</p>";
}
