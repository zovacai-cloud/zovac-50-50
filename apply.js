// The deployed web app writes submissions to the private campaign Sheet.
const endpoint = 'https://script.google.com/macros/s/AKfycbz6XlcvAo0SZdDBjc8TN6AK39R2Se0LY_-kTM3I64WjRuEmmz5LBMsxAdv9Uav32LIv-g/exec';
const sizeOptions = ['Just me', '2–10', '11–50', '51–200', '201–500', '501+'];
const industries = [
  ['Agriculture, forestry & fishing', 'farming crops livestock aquaculture'],
  ['Mining, oil & gas', 'extraction quarrying petroleum'],
  ['Energy, utilities & waste', 'power solar renewable electricity water sewage recycling environmental'],
  ['Construction & trades', 'building contractor plumbing electrical carpentry HVAC'],
  ['Manufacturing & industrial goods', 'factory machinery textiles chemicals packaging aerospace automotive'],
  ['Food & beverage production', 'food processing dairy bakery brewery'],
  ['Wholesale, distribution & import/export', 'trading suppliers procurement'],
  ['Retail & e-commerce', 'shop store online marketplace D2C grocery fashion'],
  ['Transportation, logistics & warehousing', 'freight shipping delivery courier fleet aviation maritime'],
  ['Hospitality, travel & tourism', 'hotel resort accommodation tours'],
  ['Restaurants, catering & food service', 'cafe dining cloud kitchen'],
  ['Software, IT & cybersecurity', 'technology tech SaaS AI data internet cloud app computer'],
  ['Telecommunications', 'telecom broadband mobile network ISP'],
  ['Banking, finance, insurance & fintech', 'investment payments lending wealth financial credit'],
  ['Real estate & property services', 'brokerage leasing facilities property management'],
  ['Professional & business services', 'consulting legal accounting audit HR recruitment agency BPO outsourcing engineering architecture'],
  ['Marketing, advertising & design', 'branding PR creative agency communications research'],
  ['Media, publishing & entertainment', 'film television music gaming news journalism production'],
  ['Education & training', 'school university coaching edtech childcare tutoring'],
  ['Healthcare & social care', 'hospital clinic dental medical nursing mental health eldercare'],
  ['Pharmaceuticals, biotech & medical devices', 'drug life sciences diagnostics laboratory healthtech'],
  ['Arts, culture, sports & recreation', 'museum events fitness gym leisure performing arts'],
  ['Personal, household & repair services', 'salon beauty wellness laundry cleaning maintenance mechanic pets veterinary'],
  ['Government, public services & defence', 'public administration military municipality embassy'],
  ['Nonprofits, associations & social enterprises', 'NGO charity foundation community membership union religious international organization']
];
const normalize = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const regionCodes = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
const regionNames = new Intl.DisplayNames(['en'], {type: 'region'});
const countries = regionCodes.map(code => ({code, name: regionNames.of(code)}))
  .sort((a, b) => a.name.localeCompare(b.name));
const steps = [
  {key: 'person', title: 'What’s your name?', hint: 'Tell us what you’d like us to call you.', auto: 'name', max: 90, placeholder: 'Your name'},
  {key: 'business', title: 'What’s your company name?', auto: 'organization', max: 120, placeholder: 'Company name'},
  {key: 'email', title: 'How can we contact you?', hint: 'Enter your email and WhatsApp number so we can follow up about your challenge.', type: 'email', auto: 'email', max: 200, placeholder: 'you@company.com'},
  {key: 'companySize', title: 'What’s your company size?', hint: 'Select the range that best fits your team.', type: 'size'},
  {key: 'industry', title: 'What industry are you in?', hint: 'Start typing and select the closest match, or describe your industry under Other.', type: 'industry'},
  {key: 'country', title: 'Where is your company based?', hint: 'Start typing your country or territory, then select a match.', type: 'country'},
  {key: 'challenge', title: 'What’s the most urgent problem you want to fix?', hint: 'Think of a problem your team has run into recently. Tell us what happened and what it’s costing you in time or effort. A sentence is enough. Please leave out confidential details.', type: 'textarea', max: 1800, placeholder: 'We keep losing track of…'}
];

const select = selector => document.querySelector(selector);
const form = select('#application');
const question = select('#question');
const error = select('#error');
const back = select('#back');
const advance = select('#advance');
const result = select('#result');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const answers = {};
let industryQuery = '';
let customIndustry = '';
let index = 0;
let submitting = false;
let marketingOptIn = true;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function clearError() {
  error.hidden = true;
  question.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
}

function showError(message, field) {
  error.textContent = message;
  error.hidden = false;
  const step = steps[index];
  const input = field || question.querySelector('.industry-other:not([hidden]) input') ||
    question.querySelector('input:not([type="radio"]), textarea');
  if (input && step.type !== 'country') input.setAttribute('aria-invalid', 'true');
  const target = input || question.querySelector('input[type="radio"]');
  target?.focus();
}

function option(key, value, text) {
  const label = element('label', 'choice');
  const input = element('input');
  input.type = 'radio';
  input.name = key;
  input.value = value;
  input.checked = answers[key] === value;
  input.addEventListener('change', () => {
    answers[key] = value;
    clearError();
  });
  label.append(input, element('span', '', text));
  return label;
}

function countryPicker() {
  const group = element('div', 'country-picker');
  const search = element('input', 'country-search');
  search.type = 'search';
  search.placeholder = 'Search countries';
  search.setAttribute('aria-label', 'Search countries');
  search.autocomplete = 'off';
  const options = element('div', 'country-list');
  options.setAttribute('role', 'group');
  options.setAttribute('aria-labelledby', 'question-title');
  options.setAttribute('aria-describedby', 'question-hint');
  const status = element('p', 'country-status');
  status.setAttribute('aria-live', 'polite');
  const aliases = {GB: 'UK Britain', US: 'USA America', AE: 'UAE', KR: 'South Korea', CZ: 'Czech Republic', TR: 'Turkey'};
  function populate() {
    const query = normalize(search.value.trim());
    const selected = countries.find(country => country.code === answers.country);
    const matches = query ? countries.filter(({code, name}) =>
      normalize([name, code, aliases[code]].filter(Boolean).join(' ')).includes(query)
    ).sort((a, b) => {
      const rank = ({code, name}) => [normalize(name), code.toLowerCase()].includes(query) ? 0 :
        normalize(name).startsWith(query) ? 1 : 2;
      return rank(a) - rank(b);
    }) : selected ? [selected] : [];
    options.replaceChildren(...matches.slice(0, 8).map(({code, name}) => option('country', code, name)));
    options.scrollTop = 0;
    const message = !query ? '' : !matches.length ? 'No matches. Try another spelling.' :
      matches.length > 8 ? 'Showing the first 8 matches. Keep typing to narrow your search.' :
      `${matches.length} matching ${matches.length === 1 ? 'location' : 'locations'}`;
    const updateStatus = () => {
      const current = countries.find(country => country.code === answers.country);
      status.textContent = current && query ? `${message} Current selection: ${current.name}.` : message;
    };
    updateStatus();
    options.querySelectorAll('input').forEach(input => input.addEventListener('change', updateStatus));
  }
  search.addEventListener('input', populate);
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    options.querySelector('input')?.focus();
  });
  populate();
  group.append(search, status, options);
  return group;
}

function industryPicker() {
  const group = element('div');
  const search = element('input', 'country-search');
  search.type = 'search';
  search.placeholder = 'Search industries';
  search.setAttribute('aria-label', 'Search industries');
  search.autocomplete = 'off';
  search.value = industryQuery;
  const options = element('div', 'country-list industry-list');
  options.setAttribute('role', 'group');
  options.setAttribute('aria-labelledby', 'question-title');
  const status = element('p', 'country-status');
  status.setAttribute('aria-live', 'polite');
  const fallback = option('industry', 'Other', 'Other');
  fallback.classList.add('industry-fallback');
  const other = element('label', 'industry-other', 'Describe your industry');
  const detail = element('input', 'answer');
  detail.maxLength = 120;
  detail.placeholder = 'Enter your industry';
  detail.value = customIndustry;
  detail.addEventListener('input', () => {
    customIndustry = detail.value;
    clearError();
  });
  other.append(detail);

  function updateSelection() {
    other.hidden = answers.industry !== 'Other';
    detail.required = !other.hidden;
  }

  function populate() {
    const query = normalize(industryQuery.trim());
    const terms = query.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const matches = query ? industries.filter(([name, keywords]) =>
      terms.length && terms.every(term => normalize(name + ' ' + keywords).includes(term))
    ).sort(([a], [b]) => Number(normalize(b).startsWith(query)) - Number(normalize(a).startsWith(query))) :
      industries.filter(([name]) => name === answers.industry);
    if (query && !matches.length) answers.industry = 'Other';
    options.replaceChildren(...matches.slice(0, 8).map(([name]) => option('industry', name, name)));
    options.scrollTop = 0;
    fallback.querySelector('input').checked = answers.industry === 'Other';
    status.textContent = matches.length > 8 ? 'Keep typing to narrow your search.' : '';
    updateSelection();
  }

  group.addEventListener('change', updateSelection);
  search.addEventListener('input', () => {
    industryQuery = search.value;
    delete answers.industry;
    clearError();
    populate();
  });
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    (other.hidden ? group.querySelector('input[type="radio"]') : detail)?.focus();
  });
  group.append(search, status, options, fallback, other);
  populate();
  return group;
}

function render(direction = 0) {
  const step = steps[index];
  const title = element('h1', '', step.title);
  title.id = 'question-title';
  title.tabIndex = -1;
  question.replaceChildren(title);
  if (step.hint) {
    const hint = element('p', 'hint', step.hint);
    hint.id = 'question-hint';
    question.append(hint);
  }
  if (step.type === 'size') {
    const choices = element('div', 'choices');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-labelledby', title.id);
    choices.append(...sizeOptions.map(value => option(step.key, value, value)));
    question.append(choices);
  } else if (step.type === 'country') {
    question.append(countryPicker());
  } else if (step.type === 'industry') {
    question.append(industryPicker());
  } else {
    const input = element(step.type === 'textarea' ? 'textarea' : 'input', 'answer');
    if (input instanceof HTMLInputElement) input.type = step.type || 'text';
    if (step.auto) input.autocomplete = step.auto;
    input.name = step.key;
    input.placeholder = step.placeholder;
    input.value = answers[step.key] || '';
    input.maxLength = step.max;
    input.required = true;
    input.setAttribute('aria-labelledby', title.id);
    if (step.hint) input.setAttribute('aria-describedby', 'question-hint');
    input.addEventListener('input', () => {
      answers[step.key] = input.value;
      clearError();
    });
    question.append(input);
    if (step.type === 'email') {
      const emailLabel = element('label', 'contact-label', 'Email address');
      emailLabel.htmlFor = input.id = 'contact-email';
      input.removeAttribute('aria-labelledby');
      question.insertBefore(emailLabel, input);

      const label = element('label', 'contact-label', 'WhatsApp number');
      label.htmlFor = 'contact-whatsapp';
      const phone = element('input', 'answer');
      phone.id = 'contact-whatsapp';
      phone.name = 'whatsapp';
      phone.type = 'tel';
      phone.autocomplete = 'tel';
      phone.placeholder = '+91 98765 43210';
      phone.maxLength = 32;
      phone.required = true;
      phone.value = answers.whatsapp || '';
      phone.setAttribute('aria-describedby', 'phone-hint');
      const hint = element('p', 'contact-note', 'Include the country code, such as +91 for India.');
      hint.id = 'phone-hint';

      const consent = element('label', 'contact-consent');
      const optIn = element('input');
      optIn.type = 'checkbox';
      optIn.checked = marketingOptIn;
      optIn.addEventListener('change', () => { marketingOptIn = optIn.checked; });
      consent.append(optIn, element('span', '', 'Email me occasional ZOVAC guides and campaign updates. I can opt out by replying.'));
      phone.addEventListener('input', () => {
        answers.whatsapp = phone.value;
        clearError();
      });
      question.append(label, phone, hint, consent);
    }
  }
  clearError();
  const finalStep = index === steps.length - 1;
  back.hidden = index === 0;
  advance.type = finalStep ? 'submit' : 'button';
  advance.textContent = finalStep ? 'Submit challenge' : 'Continue';
  select('#step-count').textContent = `${index + 1} of ${steps.length}`;
  select('#bar').max = steps.length;
  select('#bar').value = index + 1;
  if (direction) {
    title.focus({preventScroll: true});
    const progress = select('#progress');
    if (progress.getBoundingClientRect().top < 0 ||
        title.getBoundingClientRect().bottom > innerHeight - 110) {
      progress.scrollIntoView({block: 'start'});
    }
    if (!motion.matches) question.animate(
      [{opacity: .2, transform: `translateX(${direction * 12}px)`}, {opacity: 1, transform: 'none'}],
      {duration: 175, easing: 'ease-out'}
    );
  }
}

function showResult(state) {
  const pending = state === 'pending';
  const success = state === 'success';
  const icon = element('div', `result-icon ${state}`, success ? '✓' : pending ? '' : '!');
  icon.setAttribute('aria-hidden', 'true');
  const messages = {
    pending: ['Sending your challenge', 'Your answers are ready. We’re waiting for confirmation.'],
    success: ['Challenge received', 'Thanks for sharing it. We’ll review your challenge and use the email you provided to follow up.'],
    unavailable: ['Online submissions are opening soon', 'Your answers are still on this page. You can email us about your challenge in the meantime.'],
    failed: ['We couldn’t confirm receipt', 'Your answers are still here. Retry to check delivery, or go back to review them.']
  };
  result.replaceChildren(icon, element('h1', '', messages[state][0]), element('p', '', messages[state][1]));
  if (state === 'failed') {
    const actions = element('div', 'result-actions');
    const retry = element('button', 'primary', 'Retry submission');
    retry.addEventListener('click', send);
    const review = element('button', 'back', 'Review answers');
    review.addEventListener('click', reviewAnswers);
    actions.append(retry, review);
    result.append(actions);
  } else if (state === 'unavailable') {
    const actions = element('div', 'result-actions');
    const contact = element('a', 'primary', 'Email ZOVAC');
    contact.href = 'mailto:zovac.ai@gmail.com';
    const review = element('button', 'back', 'Review answers');
    review.addEventListener('click', reviewAnswers);
    actions.append(contact, review);
    result.append(actions);
  } else if (success) {
    const link = element('a', 'back', 'Back to the campaign');
    link.href = 'index.html';
    result.append(link);
    const burst = element('div', 'burst');
    burst.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 8; i++) burst.append(element('i'));
    result.prepend(burst);
  }
  form.hidden = true;
  select('#progress').hidden = !pending;
  result.hidden = false;
  result.focus();
}

function reviewAnswers() {
  result.hidden = true;
  form.hidden = false;
  select('#progress').hidden = false;
  render(-1);
}

async function send() {
  if (submitting) return;
  if (!endpoint) {
    showResult('unavailable');
    return;
  }
  submitting = true;
  showResult('pending');
  const payload = {
    ...answers,
    industry: answers.industry === 'Other' ? customIndustry.trim() : answers.industry,
    countryName: regionNames.of(answers.country),
    first, latest, submittedFrom: location.pathname,
    marketingOptIn,
    fax: form.elements.fax.value
  };
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000)
    });
    if (!response.ok || (await response.json()).ok !== true) throw new Error('Unconfirmed');
    showResult('success');
  } catch {
    showResult('failed');
  } finally {
    submitting = false;
  }
}

function proceed() {
  const step = steps[index];
  const input = form.elements[step.key];
  if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) {
    if (!['size', 'country', 'industry'].includes(step.type)) answers[step.key] = input.value.trim();
  }
  if (!answers[step.key]) {
    showError(['size', 'country', 'industry'].includes(step.type) ? 'Select an option to continue.' : 'Enter an answer to continue.');
    return;
  }
  if (step.type === 'industry' && answers.industry === 'Other' && !customIndustry.trim()) {
    showError('Enter your industry to continue.');
    return;
  }
  if (step.type === 'email' && (input.validity.typeMismatch || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(answers.email))) {
    showError('Enter an email address like you@company.com.');
    return;
  }
  if (step.type === 'email') {
    const phone = form.elements.whatsapp;
    const normalized = phone.value.trim().replace(/[\s()-]/g, '');
    if (!/^\+[1-9][0-9]{7,14}$/.test(normalized)) {
      showError('Enter your WhatsApp number with the country code, such as +91.', phone);
      return;
    }
    answers.whatsapp = normalized;
  }
  if (index === steps.length - 1) {
    send();
    return;
  }
  index++;
  render(1);
}

form.addEventListener('submit', event => {
  event.preventDefault();
  proceed();
});
advance.addEventListener('click', () => {
  if (advance.type === 'button') proceed();
});
back.addEventListener('click', () => {
  if (index > 0) {
    index--;
    render(-1);
  }
});
question.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.matches('input.answer')) {
    event.preventDefault();
    proceed();
  }
});
render();
form.hidden = false;
