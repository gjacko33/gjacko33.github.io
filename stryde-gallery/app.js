const $ = id => document.getElementById(id)
const ID = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember']   // search accepts Indonesian months too
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const num = n => n.toLocaleString('en-AU')
const count = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const words = s => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const folderUrl = id => `https://drive.google.com/drive/folders/${id}`
const dateText = (s, len) => [s.d, s.m && MONTHS[s.m - 1].slice(0, len), s.y].filter(Boolean).join(' ')
const sum = list => list.reduce((n, s) => n + s.photos.length, 0)

let shoots = [], logos = {}, current = null, at = 0
const form = $('filters')
const sel = Object.fromEntries([...form.querySelectorAll('select')].map(e => [e.name, e]))

async function load() {
  const data = await source.archive()
  if (!data) return new Promise(() => {})   // locked: the page is already going to the PIN page
  ;({ shoots, logos } = data)
  $('updated').textContent = `Updated ${new Date(data.built).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`
  $('updated').hidden = false
  if (!source.refresh) $('refresh')?.remove()
  for (const s of shoots) {
    s.words = words([s.client, s.title, s.path, s.d, s.y, s.m, s.m && MONTHS[s.m - 1], s.m && ID[s.m - 1]].filter(Boolean).join(' '))
    s.files = s.photos.map(p => p[1].toLowerCase()).join('\n')
  }
}

const logo = c => {
  const names = c.split(' x ')   // a joint client shows both logos
  return names.every(n => logos[slug(n)]) ? names.map(n => `<img src="${logos[slug(n)]}" alt="${esc(n)}">`).join('') : ''
}
const driveLinks = s => `<a class="link" href="${folderUrl(s.id)}" target="_blank" rel="noreferrer">Open in Drive <i>↗</i></a>` +
  (s.raw ? `<a class="link" href="${folderUrl(s.raw)}" target="_blank" rel="noreferrer" title="${esc(s.rawPath)}">View RAW folder <i>↗</i></a>` : '')

function filtered(f, skip) {
  const tokens = words(f.q || '')
  return shoots.filter(s => ['k', 'y', 'm', 'd'].every(n => n === skip || !f[n] || String({ k: s.client, y: s.y, m: s.m, d: s.d }[n] || 0) === f[n]) &&
    // Short numbers must match a whole word, so "1" does not match "15".
    tokens.every(t => s.words.some(w => /^\d{1,2}$/.test(t) ? w === t : w.startsWith(t)) || (t.length > 2 && s.files.includes(t))))
}

function options(name, label, f, values, text = v => v) {
  if (f[name] && !values.some(v => String(v) === f[name])) values.unshift(f[name])
  sel[name].innerHTML = `<option value="">${label}</option>` + values.map(v => `<option value="${esc(v)}">${esc(text(v))}</option>`).join('')
  sel[name].value = f[name] || ''
}

const az = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })
const link = f => '#/?' + new URLSearchParams(f)
const monthName = s => s.m ? MONTHS[s.m - 1] : 'Month not recorded'
const monthLink = s => link({ k: s.client, y: s.y, m: s.m || 0 })
const total = list => `${count(list.length, 'set')}, ${count(sum(list), 'photo')}`
const crumbs = (...steps) => `<nav class="crumbs" aria-label="Breadcrumb">${[['Clients', '#/'], ...steps].map(([name, href]) => href ? `<a href="${esc(href)}">${esc(name)}</a>` : `<span aria-current="page">${esc(name)}</span>`).join('')}</nav>`

function renderBrowse(f) {
  // Search results are the only page that mixes clients, and even there each client has its own section.
  const searching = f.q || f.d || (!f.k && (f.y || f.m)), client = !searching && f.k, month = client && f.y && f.m
  const list = filtered(client && !month ? { k: f.k } : f)
  $('filters').hidden = !searching
  $('top').hidden = !!client
  $('clients').hidden = !!(searching || client)
  if ($('q').value !== (f.q || '')) $('q').value = f.q || ''
  if (client) return $('results').innerHTML = !list.length ? crumbs([f.k, link({ k: f.k })]) + NONE : month ? monthPage(list) : clientPage(list)

  $('count').textContent = `${count(sum(list), 'graded photo')}, ${count(new Set(list.map(s => s.client)).size, 'client')}`
  const by = Map.groupBy(list, s => s.client)
  if (!searching) {
    $('results').innerHTML = ''
    $('clients').innerHTML = [...by.keys()].sort(az).map(c => `<a class="client" href="${esc(link({ k: c }))}">
      <span class="client__logo">${logo(c) || esc(c)}</span>
      <span class="client__text"><b>${esc(c)}</b>${count(sum(by.get(c)), 'photo')}<br>Latest ${dateText(by.get(c)[0], 3)}</span></a>`).join('')
    return
  }
  const uniq = (n, key) => [...new Set(filtered(f, n).map(s => s[key]).filter(Boolean))]
  options('k', 'All', f, uniq('k', 'client').sort(az))
  options('y', 'All', f, uniq('y', 'y').sort((a, b) => b - a))
  options('m', 'All', f, uniq('m', 'm').sort((a, b) => a - b), m => MONTHS[m - 1])
  options('d', 'All', f, uniq('d', 'd').sort((a, b) => a - b))
  $('results').innerHTML = [...by.keys()].sort(az).map(c => `<section class="group"><h2>${esc(c)}</h2><div class="cards">${by.get(c).map(s => card(`#/f/${s.id}`, s.photos[0], s.title, `${dateText(s)}<br>${count(s.photos.length, 'photo')}`)).join('')}</div></section>`).join('') || NONE
}

const NONE = '<div class="empty"><b>No matching photos</b>Try another word, or clear the filters.</div>'
const card = (href, cover, title, text) => `<a class="card" href="${esc(href)}">
  <span class="card__cover"><img src="${source.thumb(cover[0])}" crossorigin="anonymous" alt="" loading="lazy" decoding="async"></span>
  <span class="card__text"><b>${esc(title)}</b>${text}</span></a>`

function clientPage(list) {
  const c = list[0].client, years = [...Map.groupBy(list, s => s.y)]
  return `${crumbs([c])}<div class="head head--client"><h1>${logo(c) ? `<span class="head__logo">${logo(c)}</span>` : esc(c)}</h1><p>${logo(c) && `${esc(c)}, `}${total(list)}</p></div>` +
    years.map(([y, inYear]) => `<section class="group"><h2>${y}</h2><div class="cards">${[...Map.groupBy(inYear, s => s.m).values()].map(inMonth =>
      card(monthLink(inMonth[0]), inMonth[0].photos[0], monthName(inMonth[0]), total(inMonth))).join('')}</div></section>`).join('')
}

function monthPage(list) {
  const { client: c } = list[0], name = `${monthName(list[0])}${list[0].m ? ' ' : ', '}${list[0].y}`
  const day = s => s.d && s.m ? `${s.d} ${MONTHS[s.m - 1]}` : ''
  return `${crumbs([c, link({ k: c })], [name])}<div class="head"><h1>${name}</h1><p>${esc(c)}, ${total(list)}</p></div>` +
    (list.length > 1 ? `<div class="jump" role="group" aria-label="Jump to a set">${list.map(s => `<button data-jump="${s.id}">${day(s) ? `<b>${day(s)}</b>` : ''}${esc(s.title)}</button>`).join('')}</div>` : '') +
    list.map(s => `<section class="set" id="set-${s.id}"><div class="set__head"><div><h2>${day(s) || esc(s.title)}</h2><p>${day(s) ? `${esc(s.title)}, ` : 'Day not recorded, '}${count(s.photos.length, 'photo')}</p></div><div class="actions">${actions(s, 'line')}</div></div>${photos(s)}</section>`).join('')
}

const actions = (s, style = 'grad') => {
  const mb = s.photos.reduce((n, p) => n + p[2], 0) / 1e6
  return `<a class="btn btn--${style}" href="zip/${s.id}" data-zip="${s.id}" download>Download all (${mb < 1000 ? num(Math.ceil(mb)) + ' MB' : num(+(mb / 1000).toFixed(1)) + ' GB'})</a>${driveLinks(s)}`
}
const photos = s => `<div class="photos">${s.photos.map((p, i) => `<div class="photo">
  <button class="photo__open" data-set="${s.id}" data-i="${i}" aria-label="Open ${esc(p[1])}"><img src="${source.thumb(p[0])}" crossorigin="anonymous" alt="" loading="lazy" decoding="async"></button>
  <div class="photo__row"><span title="${esc(p[1])}">${esc(p[1])}</span><a href="${source.original(p[0])}" download aria-label="Download ${esc(p[1])}">Download</a></div></div>`).join('')}</div>`

function renderFolder(s) {
  $('folder').innerHTML = `${crumbs([s.client, link({ k: s.client })], [`${monthName(s)} ${s.y}`, monthLink(s)], [s.title])}<div class="head">
    <h1>${esc(s.title)}</h1>
    <p>${esc(s.client)}, ${dateText(s)}, ${count(s.photos.length, 'photo')}</p>
    <p class="path">${esc(s.path)}</p>
    <div class="actions">${actions(s)}</div></div>${photos(s)}`
}

// A link starts at the top of the new page. Back and Forward return to where you were.
history.scrollRestoration = 'manual'
const scrolls = new Map()
let clicked = false
addEventListener('click', e => { if (e.target.closest?.('a[href^="#"]')) clicked = true }, true)

function route() {
  if ($('box').open) $('box').close()
  if (route.last !== undefined) scrolls.set(route.last, scrollY)
  const [path, query] = location.hash.slice(1).split('?')
  const folder = path.startsWith('/f/') && shoots.find(s => s.id === path.slice(3)), f = Object.fromEntries(new URLSearchParams(query))
  if (folder) renderFolder(folder)
  else renderBrowse(f)
  $('folder').hidden = !folder
  $('browse').hidden = !!folder
  document.querySelector('.nav__link').toggleAttribute('aria-current', !folder && !f.k)
  document.title = (folder ? `${folder.client}: ${folder.title} | ` : f.k ? `${f.k} | ` : '') + 'Stryde Gallery'
  scrollTo(0, clicked ? 0 : scrolls.get(location.hash) || 0)
  clicked = false
  route.last = location.hash
}

function setFilters(replace) {
  const p = new URLSearchParams()
  for (const [k, v] of [['q', $('q').value.trim()], ...Object.entries(sel).map(([k, e]) => [k, e.value])]) if (v) p.set(k, v)
  const hash = '#/' + (p.size ? '?' + p : '')
  history[replace ? 'replaceState' : 'pushState'](null, '', hash)
  route.last = hash
  renderBrowse(Object.fromEntries(p))
}

function show(i) {
  const list = current.photos
  at = (i + list.length) % list.length
  const [id, name] = list[at], img = $('boximg'), full = new Image()
  full.crossOrigin = 'anonymous'
  img.src = source.thumb(id)   // small version first, so the photo is there at once
  img.alt = name
  full.onload = () => { if (current?.photos[at]?.[0] === id) img.src = full.src }
  full.src = source.preview(id)
  $('boxname').textContent = name
  $('boxpos').textContent = `${at + 1} of ${list.length}`
  $('boxdl').href = source.original(id)
  $('boxdrive').href = `https://drive.google.com/file/d/${id}/view`
}

let timer
$('q').oninput = () => { clearTimeout(timer); timer = setTimeout(() => setFilters(true), 120) }
$('searchform').onsubmit = e => { e.preventDefault(); clearTimeout(timer); setFilters(true) }
form.onchange = () => setFilters()
$('clear').onclick = () => { $('q').value = ''; for (const e of Object.values(sel)) e.value = ''; setFilters() }
document.querySelector('main').onclick = e => {
  const z = e.target.closest('[data-zip]'), b = e.target.closest('[data-i]'), j = e.target.closest('[data-jump]')
  if (z && source.saveZip) { e.preventDefault(); saveZip(z) }
  if (j) $('set-' + j.dataset.jump).scrollIntoView()
  if (b) { current = shoots.find(s => s.id === b.dataset.set); show(+b.dataset.i); $('box').showModal() }
}
async function saveZip(b) {
  if (b.dataset.busy) return
  const s = shoots.find(s => s.id === b.dataset.zip), label = b.textContent, total = s.photos.length
  const date = [s.y, s.m, s.d].filter(Boolean).map(n => String(n).padStart(2, '0')).join('-')
  b.dataset.busy = 1
  b.textContent = `Downloading 0 of ${total}`
  try {
    const failed = await source.saveZip(s, `${s.client} ${date} ${s.title}.zip`.replace(/[/:\\]+/g, '-'), n => { b.textContent = `Downloading ${n} of ${total}` })
    b.textContent = failed.length ? `Saved, ${failed.length} failed` : 'Saved'
    b.title = failed.join(', ')
  } catch {
    b.textContent = 'Failed, try again'
  }
  delete b.dataset.busy
  setTimeout(() => { if (!b.dataset.busy) b.textContent = label }, 6000)
}
$('prev').onclick = () => show(at - 1)
$('next').onclick = () => show(at + 1)
$('boxclose').onclick = () => $('box').close()
$('box').onclose = () => document.querySelector(`main > :not([hidden]) [data-set="${current.id}"][data-i="${at}"]`)?.focus()
$('box').onkeydown = e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1) }
document.addEventListener('error', e => {
  if (e.target.closest?.('.card__cover, .photo__open')) e.target.outerHTML = '<span class="broken">Photo could not load</span>'
}, true)
if ($('refresh')) $('refresh').onclick = async () => {
  const b = $('refresh')
  b.disabled = true
  b.textContent = 'Checking Drive…'
  try {
    await source.refresh()
    await load()
    route()
    b.textContent = 'Up to date'
  } catch {
    b.textContent = 'Failed, try again'
  }
  b.disabled = false
  setTimeout(() => { b.textContent = 'Refresh' }, 4000)
}
addEventListener('hashchange', route)
load().then(route).catch(() => { $('count').textContent = 'The archive did not load. Check that the gallery is running, then reload the page.' })
