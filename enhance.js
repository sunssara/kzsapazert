const formCopy = {
  ru: ['Оставить заявку','Ваше имя','Телефон','Электронная почта (необязательно)','Услуга','Комментарий (необязательно)','Отправить заявку','Выберите услугу', 'Другое'],
  kk: ['Өтінім қалдыру','Аты-жөніңіз','Телефон','Электрондық пошта (міндетті емес)','Қызмет','Түсініктеме (міндетті емес)','Өтінім жіберу','Қызметті таңдаңыз', 'Басқа'],
  en: ['Request a quote','Your name','Phone','Email (optional)','Service','Comment (optional)','Send inquiry','Select a service', 'Other'],
  zh: ['提交申请','您的姓名','电话','电子邮箱（选填）','服务','备注（选填）','发送申请','请选择服务', '其他'],
};

const formHints = {
  ru: ['Имя и фамилия', '+7 (___) ___-__-__', 'name@example.com', 'Объект, необходимые испытания и сроки'],
  kk: ['Аты және тегі', '+7 (___) ___-__-__', 'name@example.com', 'Нысан, қажетті сынақтар және мерзімдер'],
  en: ['First and last name', '+7 (___) ___-__-__', 'name@example.com', 'Site, tests needed and timeframe'],
  zh: ['姓名', '+7 (___) ___-__-__', 'name@example.com', '项目现场、所需检测及时间要求']
};

const requestForm = document.querySelector('#request-form');
const requestServices = ['soil', 'concrete', 'asphalt', 'aggregates', 'onsite'];
const requestServiceSelect = document.querySelector('#request-service');
const requestToken = requestForm.elements.namedItem('token');
let tokenRequest;
let analytics;
const sourceFields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

function readInquirySource() {
  const url = new URL(location.href);
  const source = { landing_path: url.pathname };
  for (const key of sourceFields) {
    const value = url.searchParams.get(key);
    if (value && /^[\p{L}\p{N} ._-]{1,80}$/u.test(value)) source[key] = value;
  }
  if (document.referrer) {
    const referrer = new URL(document.referrer);
    if (referrer.origin !== url.origin) {
      source.channel = /(^|\.)google\.(?:com|kz|ru|co\.uk)$/.test(referrer.hostname) ? 'google' :
        /(^|\.)yandex\.(?:kz|ru|com)$/.test(referrer.hostname) ? 'yandex' : 'referral';
    }
  }
  try {
    if (!source.channel && !Object.keys(source).some(key => key.startsWith('utm_'))) {
      const saved = sessionStorage.getItem('sapa-inquiry-source');
      if (saved) return JSON.parse(saved);
    }
    source.channel ??= 'direct';
    sessionStorage.setItem('sapa-inquiry-source', JSON.stringify(source));
  } catch {}
  source.channel ??= 'direct';
  return source;
}

const inquirySource = readInquirySource();

function loadAnalyticsScript(url) {
  const script = document.createElement('script');
  script.async = true;
  script.src = url;
  document.head.append(script);
}

function configureAnalytics(settings) {
  if (analytics || !settings || (!settings.ga4 && !settings.metrika)) return;
  analytics = settings;
  const page = document.querySelector('link[rel="canonical"]').href;
  if (settings.ga4) {
    window.dataLayer ??= [];
    window.gtag ??= function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', settings.ga4, {
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: page, page_referrer: '',
    });
    window.gtag('event', 'page_view', { page_location: page, page_referrer: '' });
    loadAnalyticsScript('https://www.googletagmanager.com/gtag/js?id=' + settings.ga4);
  }
  if (settings.metrika) {
    window.ym ??= function () { (window.ym.a ??= []).push(arguments); };
    window.ym.l ??= Date.now();
    window.ym(Number(settings.metrika), 'init', {defer: true, webvisor: false, trackLinks: false});
    window.ym(Number(settings.metrika), 'hit', page, {referer: ''});
    loadAnalyticsScript('https://mc.yandex.ru/metrika/tag.js');
  }
}

function recordInquiryConversion() {
  if (analytics?.ga4) window.gtag('event', 'generate_lead');
  if (analytics?.metrika) window.ym(Number(analytics.metrika), 'reachGoal', 'lead_submitted');
}

function prepareRequest() {
  tokenRequest ??= fetch('/request.php', {cache: 'no-store'})
    .then(async response => {
      if (!response.ok) throw new Error('Form token unavailable');
      const {token, analytics: settings} = await response.json();
      if (typeof token !== 'string' || !token) throw new Error('Missing form token');
      requestToken.value = token;
      configureAnalytics(settings);
    })
    .finally(() => { tokenRequest = undefined; });
  return tokenRequest;
}

function updateEnhancements() {
  const lang = document.querySelector('#language').value;
  const labels = formCopy[lang];
  requestForm.setAttribute('aria-label', labels[0]);
  document.querySelector('#project-dialog').setAttribute('aria-label', labels[0]);
  requestForm.querySelectorAll('.request-field label, button[type="submit"]').forEach((element, index) => {
    element.textContent = labels[index + 1];
  });
  requestForm.querySelectorAll('.request-field :is(input, textarea)').forEach((field, index) => {
    field.placeholder = formHints[lang][index];
  });
  const selected = requestServiceSelect.value;
  requestServiceSelect.replaceChildren(
    new Option(labels[7], ''),
    ...serviceCopy[lang].items.map(([title], index) => new Option(title, requestServices[index])),
    new Option(labels[8], 'other')
  );
  requestServiceSelect.value = selected;
  if (lang === 'kk') {
    document.querySelector('h1').textContent = document.querySelector('h1').innerHTML.replaceAll('<br>', ' ');
  }
  if (lang !== 'zh') {
    const patterns = {
      ru: /(^|[\s«(])(в|во|на|к|ко|с|со|у|о|об|от|до|за|из|по|для|над|под|при|без|через|и|а|но) +(?=\S)/giu,
      kk: /(^|[\s«(])(және|мен|пен|бен) +(?=\S)/giu,
      en: /(^|[\s(])(a|an|the|to|of|in|on|at|for|and) +(?=\S)/gi,
    };
    const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      node.nodeValue = node.nodeValue.replace(patterns[lang], '$1$2\u00a0');
    }
  }
}

const validationCopy = {
  ru: ['Укажите имя.', 'Укажите номер телефона.', 'Проверьте формат номера телефона.', 'Введите корректный адрес электронной почты.'],
  kk: ['Аты-жөніңізді көрсетіңіз.', 'Телефон нөмірін көрсетіңіз.', 'Телефон нөмірінің пішімін тексеріңіз.', 'Электрондық пошта мекенжайын дұрыс енгізіңіз.'],
  en: ['Enter your name.', 'Enter your phone number.', 'Check the phone number format.', 'Enter a valid email address.'],
  zh: ['请输入姓名。', '请输入电话号码。', '请检查电话号码格式。', '请输入有效的电子邮箱地址。']
};
const formLanguage = document.querySelector('#language');
function validationMessage(field) {
  const [name, phone, phoneFormat, email] = validationCopy[formLanguage.value];
  if (field.name === 'name' && !field.value.trim()) return name;
  if (field.name === 'phone') {
    const value = field.value.trim();
    if (!value) return phone;
    if (!/^\+?[0-9() .-]{5,50}$/.test(value) || value.replace(/\D/g, '').length < 5) return phoneFormat;
  }
  if (field.name === 'email' && field.validity.typeMismatch) return email;
  return '';
}
requestForm.addEventListener('invalid', event => {
  const message = validationMessage(event.target);
  if (message) event.target.setCustomValidity(message);
}, true);
requestForm.addEventListener('input', event => {
  event.target.setCustomValidity('');
});
formLanguage.addEventListener('change', () => {
  requestForm.querySelectorAll('.request-field :is(input, select, textarea)').forEach(field => field.setCustomValidity(''));
  document.querySelector('#request-help').textContent = '';
});

const sendCopy = {
  ru: ['Заявка отправлена', 'Закрыть', 'Не удалось отправить заявку. Повторите попытку или напишите нам по почте.'],
  kk: ['Өтінім жіберілді', 'Жабу', 'Өтінім жіберілмеді. Қайталап көріңіз немесе бізге пошта арқылы жазыңыз.'],
  en: ['Inquiry sent', 'Close', 'Could not send your inquiry. Please try again or email us.'],
  zh: ['申请已发送', '关闭', '发送失败。请重试或通过电子邮件联系我们。'],
};
requestForm.addEventListener('submit', async event => {
  event.preventDefault();
  const lang = document.querySelector('#language').value;
  const [success, close, error] = sendCopy[lang];
  const status = document.querySelector('#request-help');
  const submit = requestForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  status.textContent = '';
  try {
    if (!requestToken.value) await prepareRequest();
    const submission = new FormData(requestForm);
    for (const key of ['landing_path', 'channel', ...sourceFields]) {
      if (typeof inquirySource?.[key] === 'string') submission.set(key, inquirySource[key]);
    }
    const response = await fetch('/request.php', {method: 'POST', body: submission});
    const result = await response.json();
    if (!response.ok || !result.ok) {
      if (result.error === 'token') requestToken.value = '';
      throw new Error('Request rejected');
    }
    requestForm.reset();
    if (projectDialog.open) projectDialog.close();
    const dialog = document.querySelector('#request-success');
    dialog.querySelector('h3').textContent = success;
    dialog.querySelector('button').textContent = close;
    if (dialog.showModal) dialog.showModal();
    else status.textContent = success;
    try { recordInquiryConversion(); } catch {}
    void prepareRequest().catch(() => {});
  } catch {
    status.textContent = error;
  } finally {
    submit.disabled = false;
  }
});

updateEnhancements();
document.querySelector('#language').addEventListener('change', updateEnhancements);

void prepareRequest().catch(() => {});

if ('IntersectionObserver' in window) {
  const revealGroups = [
    '.intro-section .two-col > *',
    '.section-head > *, .service-layout > *',
    '.project-types > h2, .object-grid',
    '.benefits > h2, .benefit-grid',
    '.field-section > *, .work-process > h2',
    '.accreditation > *, .contact-section .two-col > *'
  ];
  const revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const visible = entry.intersectionRatio >= .12 ||
        (entry.intersectionRatio > .02 && entry.target.classList.contains('is-in-view'));
      entry.target.classList.toggle('is-in-view', visible);
    }
  }, { threshold: [.02, .12] });
  revealGroups.forEach(selector => {
    document.querySelectorAll(selector).forEach((element, index) => {
      element.classList.add('scroll-reveal');
      element.style.setProperty('--reveal-order', index % 3);
      revealObserver.observe(element);
    });
  });
}

const menuToggle = document.querySelector('.menu-toggle');
const siteNav = document.querySelector('#site-nav');
const menuLabels = { ru: ['Открыть меню', 'Закрыть меню'], kk: ['Мәзірді ашу', 'Мәзірді жабу'], en: ['Open menu', 'Close menu'], zh: ['打开菜单', '关闭菜单'] };
function setMenu(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', menuLabels[document.querySelector('#language').value][Number(open)]);
}
menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
siteNav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menuToggle.focus();
  }
});
document.querySelector('#language').addEventListener('change', () => setMenu(false));
setMenu(false);

const projectDialog = document.querySelector('#project-dialog');
const projectFormHome = requestForm.parentElement;
const projectClose = projectDialog.querySelector('.project-close');
let projectTrigger;
const projectLinks = ':is(a[data-t="cta"], a[data-t="writeUs"], a[data-t="quote"])[href="#request-form"]';
document.querySelectorAll(projectLinks).forEach(link => link.setAttribute('aria-haspopup', 'dialog'));
document.addEventListener('click', event => {
  const trigger = event.target.closest(projectLinks);
  if (!trigger) return;
  const lang = document.querySelector('#language').value;
  if (!projectDialog.showModal) return;
  event.preventDefault();
  projectTrigger = trigger;
  projectClose.ariaLabel = {ru:'Закрыть',kk:'Жабу',en:'Close',zh:'关闭'}[lang];
  projectDialog.append(requestForm);
  projectDialog.showModal();
  projectClose.focus();
});
projectClose.addEventListener('click', () => projectDialog.close());
projectDialog.addEventListener('close', () => {
  projectFormHome.append(requestForm);
  projectTrigger?.focus({preventScroll:true});
});

const dotViewport = matchMedia('(min-width: 1024px)');
const dotSections = [...document.querySelectorAll('main > section')];
const dotNavigation = document.createElement('nav');
dotNavigation.className = 'section-dots';
const dotLinks = dotSections.map(section => {
  const link = document.createElement('a');
  link.href = '#' + section.id;
  dotNavigation.append(link);
  return link;
});
document.body.append(dotNavigation);

function updateDotLabels() {
  const language = document.querySelector('#language').value;
  dotNavigation.ariaLabel = {ru: 'Разделы страницы', kk: 'Бет бөлімдері', en: 'Page sections', zh: '页面章节'}[language];
  dotSections.forEach((section, index) => {
    const heading = section.querySelector('h1, h2').textContent.trim();
    dotLinks[index].ariaLabel = heading;
    dotLinks[index].dataset.label = heading;
  });
}
let dotFrame = 0;
let activeDot = -1;
function updateActiveDot() {
  if (dotFrame || !dotViewport.matches) return;
  dotFrame = requestAnimationFrame(() => {
    dotFrame = 0;
    const readingLine = innerHeight / 2;
    let index = 0;
    dotSections.forEach((section, sectionIndex) => {
      if (section.getBoundingClientRect().top <= readingLine) index = sectionIndex;
    });
    if (index !== activeDot) {
      dotLinks[activeDot]?.removeAttribute('aria-current');
      dotLinks[index].setAttribute('aria-current', 'location');
      activeDot = index;
    }
    dotNavigation.classList.toggle('on-dark',
      dotSections[index].matches('.hero, .contact-section') &&
      dotSections[index].getBoundingClientRect().bottom > readingLine);
  });
}
document.querySelector('#language').addEventListener('change', updateDotLabels);
addEventListener('scroll', updateActiveDot, {passive: true});
addEventListener('resize', updateActiveDot);
dotViewport.addEventListener('change', updateActiveDot);
updateDotLabels();
updateActiveDot();

const certificateCard = document.querySelector('a.certificate');
const certificateGallery = document.querySelector('#certificate-gallery');
const galleryImage = certificateGallery.querySelector('img');
const galleryPrevious = certificateGallery.querySelector('.gallery-prev');
const galleryNext = certificateGallery.querySelector('.gallery-next');
const galleryClose = certificateGallery.querySelector('.gallery-close');
const galleryLabels = {
  ru: ['Аттестат аккредитации', 'Предыдущая страница', 'Следующая страница', 'Закрыть'],
  kk: ['Аккредиттеу аттестаты', 'Алдыңғы бет', 'Келесі бет', 'Жабу'],
  en: ['Accreditation certificate', 'Previous page', 'Next page', 'Close'],
  zh: ['认可证书', '上一页', '下一页', '关闭'],
};
const navigationLabels = { ru: 'Основная навигация', kk: 'Негізгі навигация', en: 'Main navigation', zh: '主导航' };
const openCertificateLabels = { ru: 'Открыть аттестат аккредитации', kk: 'Аккредиттеу аттестатын ашу', en: 'Open accreditation certificate', zh: '打开认可证书' };
function localizeCertificateControls() {
  const lang = document.querySelector('#language').value;
  const [title, previous, next, close] = galleryLabels[lang];
  siteNav.ariaLabel = navigationLabels[lang];
  projectClose.ariaLabel = close;
  certificateCard.ariaLabel = openCertificateLabels[lang];
  certificateCard.querySelector('img').alt = title + ' KZ.T.01.3171';
  certificateGallery.querySelector('h3').textContent = title;
  galleryPrevious.ariaLabel = previous;
  galleryNext.ariaLabel = next;
  galleryClose.ariaLabel = close;
}
document.querySelector('#language').addEventListener('change', localizeCertificateControls);
localizeCertificateControls();
let galleryPage = 1;
function showCertificatePage(page) {
  galleryPage = Math.max(1, Math.min(2, page));
  const [title, previous, next, close] = galleryLabels[document.querySelector('#language').value];
  certificateGallery.querySelector('h3').textContent = title;
  galleryPrevious.ariaLabel = previous;
  galleryNext.ariaLabel = next;
  galleryClose.ariaLabel = close;
  galleryImage.src = '/certificate-page-' + galleryPage + '.webp';
  galleryImage.alt = title + ' · ' + galleryPage + ' / 2';
  certificateGallery.querySelector('output').textContent = galleryPage + ' / 2';
  galleryPrevious.disabled = galleryPage === 1;
  galleryNext.disabled = galleryPage === 2;
}
certificateCard.setAttribute('aria-haspopup', 'dialog');
certificateCard.addEventListener('click', event => {
  if (!certificateGallery.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  showCertificatePage(1);
  certificateGallery.showModal();
  galleryClose.focus();
});
galleryClose.addEventListener('click', () => certificateGallery.close());
galleryPrevious.addEventListener('click', () => showCertificatePage(galleryPage - 1));
galleryNext.addEventListener('click', () => showCertificatePage(galleryPage + 1));
certificateGallery.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  showCertificatePage(galleryPage + (event.key === 'ArrowRight' ? 1 : -1));
});
let galleryTouch;
galleryImage.addEventListener('touchstart', event => { galleryTouch = event.changedTouches[0].clientX; }, {passive:true});
galleryImage.addEventListener('touchend', event => {
  const distance = event.changedTouches[0].clientX - galleryTouch;
  if (Math.abs(distance) > 50) showCertificatePage(galleryPage + (distance < 0 ? 1 : -1));
}, {passive:true});

const nativeLanguage = document.querySelector('#language');
const languagePicker = document.querySelector('.language-picker');
const languageSummary = languagePicker.querySelector('summary');
const languageOptions = languagePicker.querySelector('.language-options');
const languageLabels = { ru: 'Язык', kk: 'Тіл', en: 'Language', zh: '语言' };

nativeLanguage.hidden = true;
languagePicker.hidden = false;
const currentLanguage = nativeLanguage.selectedOptions[0];
languageSummary.setAttribute('aria-label', languageLabels[currentLanguage.value] + ': ' + currentLanguage.textContent);
for (const link of languageOptions.querySelectorAll('a')) {
  link.hash = location.hash;
  link.addEventListener('click', () => { link.hash = location.hash; });
}

document.addEventListener('click', event => {
  if (!languagePicker.contains(event.target)) languagePicker.open = false;
});
languagePicker.addEventListener('focusout', event => {
  if (!languagePicker.contains(event.relatedTarget)) languagePicker.open = false;
});
languagePicker.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !languagePicker.open) return;
  event.preventDefault();
  event.stopPropagation();
  languagePicker.open = false;
  languageSummary.focus();
});

const siteHeader = document.querySelector('body > header');
function syncHeaderAppearance() {
  siteHeader.classList.toggle('is-scrolled', window.scrollY > 24);
}
window.addEventListener('scroll', syncHeaderAppearance, {passive: true});
window.addEventListener('pageshow', syncHeaderAppearance);
syncHeaderAppearance();
