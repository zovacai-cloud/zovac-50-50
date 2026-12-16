if (location.protocol === 'file:') {
  const player = document.querySelector('.hero-video iframe');
  if (player) {
    const message = document.createElement('p');
    message.className = 'video-preview-message';
    message.textContent = 'Open this page from a local web server to play the Project 50 ZOVAC video.';
    player.replaceWith(message);
  }
}

const here = new URL(location.href);
const touch = {page: here.pathname, referrer: document.referrer ? new URL(document.referrer).hostname : ''};
const attributionKeys = ['source', 'medium', 'campaign', 'content', 'term'];
for (const key of attributionKeys) touch[key] = here.searchParams.get('utm_' + key) || '';
const tagged = attributionKeys.some(key => touch[key]);
let first = touch, latest = touch;
let attributionStored = false;
try {
  first = JSON.parse(sessionStorage.getItem('z50first')) || touch;
  if (!tagged) latest = JSON.parse(sessionStorage.getItem('z50latest')) || touch;
  sessionStorage.setItem('z50first', JSON.stringify(first));
  sessionStorage.setItem('z50latest', JSON.stringify(latest));
  attributionStored = true;
} catch { /* Direct form visits still capture their URL attribution. */ }

for (const link of document.querySelectorAll('a[href="apply.html?utm_source=website"]')) {
  if (!attributionKeys.some(key => latest[key])) break;
  // Keep an existing campaign touch when the visitor opens the form.
  const target = new URL(link.href);
  target.searchParams.delete('utm_source');
  if (!attributionStored) {
    for (const key of attributionKeys) {
      if (latest[key]) target.searchParams.set('utm_' + key, latest[key]);
    }
  }
  link.href = target.href;
}

const tabs = document.querySelectorAll('.tabs button');
if (tabs.length) {
  const pain = document.querySelector('#pain'), fix = document.querySelector('#fix');
  const examples = [
    [pain.textContent, fix.textContent],
    ['“We keep missing leads after the first call.”','We could give each enquiry an owner and a next action, then check how many follow-ups happen on time.'],
    ['“Every new client needs me to walk the team through onboarding.”','We could document the handoff and watch a teammate run it, then clarify any decisions that still need you.']
  ];
  tabs.forEach((tab, index) => tab.onclick = () => {
    tabs.forEach(item => item.setAttribute('aria-pressed', String(item === tab)));
    const [issue, solution] = examples[index];
    pain.textContent = issue;
    fix.textContent = solution;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pain.parentElement.animate([{opacity: .4, transform: 'translateY(6px)'}, {opacity: 1, transform: 'none'}], {duration: 240});
    }
  });
}
