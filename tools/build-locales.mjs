import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const write = (path, value) => writeFileSync(new URL(path, root), value);
const site = 'https://kzsapazert.kz';
const locales = {
  ru: ['/', 'ru-KZ', 'ru_KZ', 'Строительная испытательная лаборатория в Астане | КЗ Сапа Зертханасы',
    'Испытания бетона, грунтов, асфальтобетона и нерудных материалов в Астане. Выезжаем на строительные объекты, отбираем пробы и выдаём протоколы испытаний.'],
  kk: ['/kk/', 'kk-KZ', 'kk_KZ', 'Астанадағы құрылыс сынақ зертханасы | КЗ Сапа Зертханасы',
    'Астанада бетон, топырақ, асфальтбетон және кенсіз материалдарды сынаймыз. Құрылыс нысанына барып, сынама аламыз және сынақ хаттамаларын береміз.'],
  en: ['/en/', 'en', 'en_US', 'Construction Materials Testing Laboratory in Astana | KZ Sapa',
    'Concrete, soil, asphalt and aggregate testing in Astana, Kazakhstan. On-site sampling and testing with official laboratory reports.'],
  zh: ['/zh/', 'zh-CN', 'zh_CN', '阿斯塔纳建筑材料检测实验室 | KZ Sapa',
    '在哈萨克斯坦阿斯塔纳提供混凝土、土壤、沥青混凝土和集料检测，开展施工现场取样和检测，并出具报告。'],
};
const names = {ru: 'Русский', kk: 'Қазақша', en: 'English', zh: '中文'};
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Run only shared content and rendering logic, using an in-memory target for each grid.
const nodes = new Map();
const node = selector => {
  if (!nodes.has(selector)) nodes.set(selector, {
    replaceChildren(...parts) {
      this.innerHTML = parts.map(part => typeof part === 'string' ? escape(part)
        : `<span class="${part.className}">${escape(part.textContent)}</span>`).join('');
    },
  });
  return nodes.get(selector);
};
const vm = createContext({ document: { querySelector: node, createElement: () => ({}) } });
runInContext(read('app.js').split('function setLanguage(')[0], vm);
runInContext(read('overview.js').split("document.querySelector('#language').addEventListener")[0], vm);
runInContext(read('enhance.js').split('const requestForm')[0], vm);
const { content, serviceCopy, formCopy, formHints } = runInContext('({content, serviceCopy, formCopy, formHints})', vm);

const source = read('index.html');
const templates = [
  ['services', '<div class="service-list" id="service-list">', '#service-list'],
  ['benefits', '<div class="benefit-grid" id="benefits">', '#benefits'],
  ['objects', '<div class="object-grid">', '.object-grid'],
  ['process', '<ol class="process-grid">', '.process-grid'],
  ['languages', '<div class="language-options">', null],
];

for (const [lang, [path, tag, locale, title, description]] of Object.entries(locales)) {
  const canonical = site + path;
  const image = site + '/services-site-testing.jpg';
  const languages = Object.entries(locales).filter(([key]) => key !== 'zh');
  const alternates = lang === 'zh' ? '' : languages.map(([, [href, language]]) =>
    `<link rel="alternate" hreflang="${language}" href="${site + href}">`).join('')
    + `<link rel="alternate" hreflang="x-default" href="${site}/">`;
  const businessId = site + '/#laboratory';
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {'@type':'LocalBusiness', '@id':businessId, name:'КЗ Сапа Зертханасы', url:site + '/',
        image, logo:site + '/brand.svg', telephone:'+77007545102', email:'kz.sapa.zertkhanasy@mail.ru',
        address:{'@type':'PostalAddress', streetAddress:'ул. Бозторғай, 18', addressLocality:'Астана', addressCountry:'KZ'},
        hasOfferCatalog:{'@type':'OfferCatalog', name:serviceCopy[lang].heading.join(''),
          itemListElement:serviceCopy[lang].items.map(([name, details]) =>
            ({'@type':'Offer', itemOffered:{'@type':'Service', name, description:details, provider:{'@id':businessId}}}))}},
      {'@type':'WebPage', '@id':canonical + '#page', url:canonical, name:title, description, inLanguage:tag, about:{'@id':businessId}},
    ],
  };
  const meta = `<title>${escape(title)}</title><meta name="description" content="${escape(description)}">`
    + `<link rel="canonical" href="${canonical}">${alternates}`
    + (lang === 'zh' ? '<meta name="robots" content="noindex,follow">' : '')
    + Object.entries({'og:type':'website', 'og:title':title, 'og:description':description, 'og:url':canonical,
      'og:locale':locale, 'og:image':image, 'og:image:alt':content[lang].servicesPhotoAlt}).map(([key, value]) =>
      `<meta property="${key}" content="${escape(value)}">`).join('')
    + '<meta name="twitter:card" content="summary_large_image">'
    + `<script type="application/ld+json">${JSON.stringify(graph).replaceAll('<', '\\u003c')}</script>`;

  node('#language').value = lang;
  runInContext('renderOverview()', vm);
  let html = source.replace(/<html lang="[^"]*">/, `<html lang="${lang === 'zh' ? tag : lang}">`)
    .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->|<meta name="description"[^>]*><link rel="canonical"[^>]*><title>[^<]*<\/title>/,
      `<!-- seo:start -->${meta}<!-- seo:end -->`);
  html = html.replace(/(<([a-z][\w-]*)\b[^>]*\bdata-t="([^"]+)"[^>]*>)[\s\S]*?(<\/\2>)/g,
    (match, start, _element, key, end) => {
      const value = key === 'serviceTitle' ? node('[data-t="serviceTitle"]').innerHTML :
        key === 'serviceIntro' ? node('[data-t="serviceIntro"]').textContent : content[lang][key];
      if (typeof value !== 'string') throw new Error(`Missing ${lang} translation: ${key}`);
      return start + value + end;
    })
    .replace(/<img\b[^>]*data-alt="([^"]+)"[^>]*>/g, (element, key) =>
      element.replace(/ alt="[^"]*"/, ` alt="${escape(content[lang][key])}"`))
    .replace(/\b(src|href)="([\w-]+\.(?:css|js|svg|jpg|png|webp|pdf)(?:\?[^"]*)?)"/g, '$1="/$2"')
    .replace(/(<select id="language"[^>]*>)([\s\S]*?)(<\/select>)/, (_, start, options, end) =>
      start + options.replace(/(<option value="([^"]+)")(?: selected)?/g, (_, option, key) =>
        option + (lang === key ? ' selected' : '')) + end)
    .replace(/(<span class="language-current">)[^<]*(<\/span>)/, `$1${{ru:'RU',kk:'KZ',en:'EN',zh:'中文'}[lang]}$2`)
    .replace(/(<label[^>]*>)[^<]*(<\/label>)/g, (() => {
      let i = 1;
      return (match, start, end) => i <= 5 ? start + escape(formCopy[lang][i++]) + end : match;
    })())
    .replace(/(<button type="submit"[^>]*>)[^<]*(<\/button>)/, `$1${escape(formCopy[lang][6])}$2`)
    .replace(/(<select id="request-service"[^>]*>)[\s\S]*?(<\/select>)/, (_, start, end) => start +
      [[formCopy[lang][7], ''], ...serviceCopy[lang].items.map(([name], i) => [name, ['soil','concrete','asphalt','aggregates','onsite'][i]]),
        [formCopy[lang][8], 'other']].map(([name, value]) => `<option value="${value}">${escape(name)}</option>`).join('') + end)
    .replace(/<(?:input|textarea) id="request-(name|contact|email|project)"[^>]*>/g, (tag, key) => {
      const index = ['name', 'contact', 'email', 'project'].indexOf(key);
      return tag.replace(/ placeholder="[^"]*"/, '').slice(0, -1)
        + ` placeholder="${escape(formHints[lang][index])}">`;
    });
  for (const [key, start, selector] of templates) {
    const markup = selector ? node(selector).innerHTML : Object.entries(locales).map(([code, [href, language]]) =>
      `<a href="${href}" hreflang="${language}" lang="${language}" aria-label="${names[code]}" aria-current="${code === lang}">${{ru:'RU',kk:'KZ',en:'EN',zh:'中文'}[code]}</a>`).join('');
    const marker = `<!-- ${key}:start -->`;
    const endMarker = `<!-- ${key}:end -->`;
    if (html.includes(marker)) {
      html = html.slice(0, html.indexOf(marker)) + marker + markup + html.slice(html.indexOf(endMarker));
    } else {
      html = html.replace(start, start + marker + markup + endMarker);
    }
  }
  if (path !== '/') mkdirSync(new URL(path.slice(1), root), {recursive:true});
  write(path.slice(1) + 'index.html', html);
}
write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + Object.entries(locales).filter(([lang]) => lang !== 'zh').map(([, [path]]) =>
    `  <url><loc>${site + path}</loc></url>\n`).join('') + '</urlset>\n');
