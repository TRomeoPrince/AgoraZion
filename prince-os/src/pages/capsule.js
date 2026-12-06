import { icon } from '../icons.js';
import { escapeHtml as E, daysTo2030, shortDate } from '../core.js';
import { sectionHeader, emptyState } from '../layout.js';

export function renderCapsule(data, ui) {
  const target = data.capsule.target || '2030-01-01';
  const milestones = data.capsule.milestones.slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
  const moments = milestones.map(function (m) {
    return "<div class='milestone'><span class='milestone-node'></span><div class='milestone-text'><small>" +
      shortDate(m.date) + "</small><strong>" + E(m.title) + "</strong><p>" + E(m.detail) + "</p></div>" +
      "<button class='bare-icon' aria-label='Delete milestone' data-action='delete-milestone' data-id='" + E(m.id) + "'>" +
      icon('trash', 16) + "</button></div>";
  }).join('');
  return sectionHeader('THE LONG VIEW', '2030 Time Capsule', 'An invitation to remember who you were before you became who you will be.') +
    "<div class='capsule-hero'><div class='capsule-stars' aria-hidden='true'>✧ &nbsp; · &nbsp; ✦ &nbsp; · &nbsp; ✧</div>" +
    "<div class='capsule-planet' aria-hidden='true'><div class='planet-ring'></div><span>2030</span></div>" +
    "<div class='capsule-hero-content'><div class='hero-badge'>" + icon('hourglass', 15) + " TO THE FUTURE</div>" +
    "<h1>Some things are worth<br><em>remembering.</em></h1><p>A private space for the dreams, decisions and promises you want to carry into your future.</p>" +
    "<div class='countdown-large'><strong>" + daysTo2030() + "</strong><span>days until January 1, 2030</span></div></div></div>" +
    "<div class='capsule-layout'><section class='panel letter-panel'><div class='panel-heading'><div><span class='eyebrow'>THE LETTER</span><h2>To the person I will become</h2></div>" +
    "<span class='letter-seal'>" + icon('heart', 16) + " 2026 → 2030</span></div>" +
    (ui.revealLetter ?
      "<div class='letter-display'>" + E(data.capsule.letter || 'Your letter is blank. Write a message to your future self.') + "</div>" +
      "<div class='letter-actions'><button class='btn btn-ghost' data-action='hide-letter'>" + icon('lock', 16) + " Hide letter</button>" +
      "<button class='btn btn-primary' data-action='edit-letter'>" + icon('edit', 16) + " Edit my letter</button></div>" :
      "<div class='sealed-letter'><div class='seal-icon'>" + icon('hourglass', 28) + "</div><strong>A moment, saved for later.</strong>" +
      "<p>Your letter begins with a note from December 1, 2026. You can rewrite it in your own words at any time.</p>" +
      "<button class='btn btn-primary' data-action='reveal-letter'>" + icon('book', 16) + " Read the letter</button>" +
      "<button class='text-action' data-action='edit-letter'>Write or edit my message " + icon('arrow', 15) + "</button></div>") +
    "<div class='letter-disclaimer'>" + icon('info', 15) +
    " This seal is symbolic, not encryption. The letter is stored locally and is included in your exports.</div></section>" +
    "<section class='panel timeline-panel'><div class='panel-heading'><div><span class='eyebrow'>THE JOURNEY</span><h2>Milestones worth keeping</h2></div>" +
    "<button class='small-square' data-action='new-milestone' title='Record milestone' aria-label='Add milestone'>" + icon('plus', 18) + "</button></div>" +
    "<div class='milestones'>" + (moments || "<div class='milestone-empty'>" + icon('flag', 28) +
      "<strong>Your milestones begin here.</strong><p>Record a first launch, a breakthrough, a lesson, or a moment you're proud of.</p></div>") +
    "</div><button class='wide-add' data-action='new-milestone'>" + icon('plus', 17) + " Record a milestone</button></section></div>" +
    "<div class='capsule-quote'>\"The best way to predict the future is to build it.\" <span>Keep building.</span></div>";
}
