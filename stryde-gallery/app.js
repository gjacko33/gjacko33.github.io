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
const ico = name => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`
const sum = list => list.reduce((n, s) => n + s.photos.length, 0)

let shoots = [], logos = {}, current = null, at = 0
const form = $('tools')
const sel = Object.fromEntries([...form.querySelectorAll('select')].map(e => [e.name, e]))

async function load() {
  const data = await source.archive()
  if (!data) return new Promise(() => {})   // locked: the page is already going to the PIN page
  ;({ shoots, logos } = data)
  $('updated').textContent = `${count(sum(shoots), 'photo')}, updated ${new Date(data.built).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`
  $('updated').hidden = false
  if (!source.refresh) $('refresh')?.remove()
  for (const s of shoots) {
    s.words = words([s.client, s.title, s.d, s.y, s.m, s.m && MONTHS[s.m - 1], s.m && ID[s.m - 1]].filter(Boolean).join(' '))
    s.pathWords = words(s.path)
    s.joined = words(`${s.client} ${s.title}`).join('')   // "garage32" finds "Garage 32"
    s.files = s.photos.map(p => p[1].toLowerCase()).join('\n')
  }
}

const logo = c => {
  const names = c.split(' x '), file = n => (names[1] && logos[slug(n) + '-cube']) || logos[slug(n)]   // a joint client shows both symbols with an x between
  return names.every(file) ? names.map(n => `<img src="${file(n)}" alt="${esc(n)}">`).join('<b class="x" aria-hidden="true">×</b>') : ''
}

// One letter wrong, missing or extra, so "illumo" still finds "iilumo".
function close(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0, x = a.length, y = b.length
  while (i < x && a[i] === b[i]) i++
  while (x > i && y > i && a[x - 1] === b[y - 1]) x--, y--
  return x - i < 2 && y - i < 2
}
// Short numbers must match a whole word, so "1" does not match "15".
const has = (list, t) => list.some(w => /^\d{1,2}$/.test(t) ? w === t : w.startsWith(t))
const LEVELS = [
  (s, t) => has(s.words, t) || (t.length > 2 && s.files.includes(t)) || (t.length > 4 && (s.joined.includes(t) || words(s.client).some(w => close(w, t)))),   // a client's name may be misspelled
  (s, t) => LEVELS[0](s, t) || (t.length > 3 && !/\d/.test(t) && s.words.some(w => close(w, t))),
  (s, t) => LEVELS[0](s, t) || has(s.pathWords, t)
]
// Exact matches first. Close spelling, then Drive folder names, only when there are none.
let level = 0
const setLevel = q => { const t = words(q || ''); level = Math.max(0, LEVELS.findIndex(fit => shoots.some(s => t.every(w => fit(s, w))))) }
function filtered(f, skip) {
  const tokens = words(f.q || '')
  return shoots.filter(s => ['k', 'y', 'm', 'd'].every(n => n === skip || !f[n] || String({ k: s.client, y: s.y, m: s.m, d: s.d }[n] || 0) === f[n]) && tokens.every(t => LEVELS[level](s, t)))
}

function options(name, label, f, values, text = v => v) {
  if (f[name] && !values.some(v => String(v) === f[name])) values.unshift(f[name])
  sel[name].innerHTML = `<option value="">${label}</option>` + values.map(v => `<option value="${esc(v)}">${esc(text(v))}</option>`).join('')
  sel[name].value = f[name] || ''
}

const az = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })
const link = f => '#/?' + new URLSearchParams(f)
const monthName = s => s.m ? MONTHS[s.m - 1] : 'Month not recorded'
const monthTitle = s => `${monthName(s)}${s.m ? ' ' : ', '}${s.y}`
const monthLink = s => link({ k: s.client, y: s.y, m: s.m || 0 })
const total = list => `${count(list.length, 'photo shoot')}, ${count(sum(list), 'photo')}`
// The back button and the path to this page. The floating Back button goes to the same place.
function trail([name, href], ...steps) {
  $('floatback').href = href
  return `<div class="trail"><a class="btn btn--line" href="${esc(href)}" data-back>${ico('left')}Back to ${esc(name)}</a><nav class="crumbs" aria-label="Breadcrumb">${[['All clients', '#/'], ...steps].map(([name, href]) => href ? `<a href="${esc(href)}">${esc(name)}</a>` : `<span aria-current="page">${esc(name)}</span>`).join('')}</nav></div>`
}
const NAMES = ['k', 'y', 'm', 'd'], filterText = (n, v) => n === 'd' ? `Day ${v}` : n === 'm' ? MONTHS[v - 1] || 'Month not recorded' : v
const isSearch = f => f.q || f.d || (f.m && !f.y) || (f.y && !f.k)

const SORT = {
  az: () => 0,
  new: (a, b) => ['y', 'm', 'd'].map(k => (b[1][0][k] || 0) - (a[1][0][k] || 0)).find(Boolean) || 0,
  most: (a, b) => sum(b[1]) - sum(a[1])
}
function renderClients() {
  $('clients').innerHTML = [...Map.groupBy(shoots, s => s.client)].sort((a, b) => az(a[0], b[0])).sort(SORT[$('sort').value]).map(([c, list]) => `<a class="client" href="${esc(link({ k: c }))}">
      <span class="client__logo">${logo(c) || esc(c)}</span>
      <span class="client__text">${logo(c) && `<b>${esc(c)}</b>`}<span>${count(sum(list), 'photo')}</span><span><i>Latest: </i>${dateText(list[0], 3)}</span></span></a>`).join('')
}

function renderBrowse(f) {
  // Search results are the only page that mixes clients, and even there each client has its own section.
  const searching = isSearch(f), client = !searching && f.k, month = client && f.m
  setLevel(f.q)
  const list = filtered(f), clients = new Set(list.map(s => s.client)).size, home = !searching && !client
  $('hero').hidden = $('home').hidden = !home
  $('floatback').hidden = home
  $('tools').classList.toggle('tools--inner', !!client)
  $('clear').hidden = !searching || !list.length
  $('counter').classList.toggle('sr', !searching || !list.length)   // other pages show the count in their heading
  // Phones hide the menus, so the filters in use are listed here. A tap removes one.
  $('active').innerHTML = searching ? NAMES.filter(n => f[n]).map(n => `<button type="button" class="btn btn--line" data-drop="${n}" aria-label="Remove filter: ${esc(filterText(n, f[n]))}">${esc(filterText(n, f[n]))}${ico('x')}</button>`).join('') : ''
  $('qlabel').textContent = f.k ? `Search in ${f.k}` : 'Search all clients'
  if ($('q').value !== (f.q || '')) $('q').value = f.q || ''
  // Each filter only offers what the ones before it leave.
  const uniq = (key, g) => [...new Set(filtered(g).map(s => s[key]).filter(Boolean))]
  options('k', 'All clients', f, uniq('client', { q: f.q }).sort(az))
  options('y', 'All years', f, uniq('y', { q: f.q, k: f.k }).sort((a, b) => b - a))
  options('m', 'All months', f, uniq('m', { q: f.q, k: f.k, y: f.y }).sort((a, b) => a - b), m => MONTHS[m - 1] || 'Not recorded')
  options('d', 'All days', f, uniq('d', { q: f.q, k: f.k, y: f.y, m: f.m }).sort((a, b) => a - b))
  $('count').textContent = `${searching ? 'Found ' : ''}${count(sum(list), 'photo')}${client ? ` in ${count(list.length, 'photo shoot')}` : ` from ${count(clients, 'client')}`}.` +
    (f.q && list.length && level ? ` No exact match for “${f.q}”, so these are ${level === 1 ? 'close spellings' : 'matches in the Drive folder names'}.` : '')
  $('trail').innerHTML = home ? '' : searching ? trail(['all clients', '#/'], ['Search results']) : month
    ? trail([f.k, link({ k: f.k })], [f.k, link({ k: f.k })], [list.length ? monthTitle(list[0]) : 'Month']) : trail(['all clients', '#/'], [f.k])
  if (home) { $('results').innerHTML = ''; return renderClients() }
  if (!list.length) return $('results').innerHTML = NONE
  if (client) return $('results').innerHTML = month ? monthPage(list) : clientPage(list)
  $('results').innerHTML = [...Map.groupBy(list, s => s.client)].sort((a, b) => az(a[0], b[0])).map(([c, own]) => `<section class="group"><h2>${esc(c)}</h2><div class="cards">${own.map(shootCard).join('')}</div></section>`).join('')
}

const NONE = '<div class="empty"><b>No photos found</b>Check the spelling or try fewer words.<button class="btn btn--line" data-drop="all">Clear search and filters</button></div>'
const card = (href, cover, title, text) => `<a class="card" href="${esc(href)}">
  <span class="card__cover"><img src="${source.thumb(...cover)}" crossorigin="anonymous" alt="" loading="lazy" decoding="async"></span>
  <span class="card__text"><b>${esc(title)}</b>${text}</span></a>`

function clientPage(list) {
  const c = list[0].client, years = [...Map.groupBy(list, s => s.y)]
  return `<div class="head head--client"><h1>${logo(c) ? `<span class="head__logo">${logo(c)}</span>` : esc(c)}</h1><p>${logo(c) && `${esc(c)}, `}${total(list)}</p></div>` +
    years.map(([y, inYear]) => `<section class="group"><h2>${y}</h2><div class="cards">${[...Map.groupBy(inYear, s => s.m).values()].map(inMonth =>
      card(inMonth.length > 1 ? monthLink(inMonth[0]) : `#/f/${inMonth[0].id}`, inMonth[0].photos[0], monthName(inMonth[0]), total(inMonth))).join('')}</div></section>`).join('')
}

const shootCard = s => card(`#/f/${s.id}`, s.photos[0], s.title, `${s.d ? dateText(s) : `${dateText(s)}, day not recorded`}<br>${count(s.photos.length, 'photo')}`)
const monthPage = list => `<div class="head"><h1>${monthTitle(list[0])}</h1><p>${esc(list[0].client)}, ${total(list)}. Choose a photo shoot to see its photos.</p></div><div class="cards">${list.map(shootCard).join('')}</div>`

const size = bytes => bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : bytes < 1e9 ? `${+(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB` : `${(bytes / 1e9).toFixed(1)} GB`
// The parts in <i> are left out on phones, so all the buttons fit in two short rows.
const tools = s => `<div class="actions">
  <a class="btn btn--grad" href="zip/${s.id}" data-zip="${s.id}" download>${ico('dl')}<span>Download ${s.photos.length > 1 ? `all ${s.photos.length} photos` : 'this photo'} (${size(s.photos.reduce((n, p) => n + p[2], 0))})</span></a>
  <a class="btn btn--line" href="${folderUrl(s.id)}" target="_blank" rel="noreferrer" aria-label="Open in Google Drive">${ico('ext')}<span><i>Open in Google </i>Drive</span></a>
  ${s.raw ? `<a class="btn btn--line" href="${folderUrl(s.raw)}" target="_blank" rel="noreferrer" title="${esc(s.rawPath)}" aria-label="Open RAW folder">${ico('ext')}<span><i>Open </i>RAW<i> folder</i></span></a>` : '<p class="btn btn--none">No RAW<i>&nbsp;folder</i></p>'}
  <button class="btn btn--line" data-copy="${s.id}">${ico('link')}Copy link</button></div>`

const FIRST = 20, expanded = new Set(), picked = new Map()   // picked: photo id -> photo
const tile = (s, p, i) => `<div class="photo">
  <button class="photo__open" data-set="${s.id}" data-i="${i}" aria-label="Open ${esc(p[1])}"><img src="${source.thumb(...p)}" crossorigin="anonymous" alt="" loading="lazy" decoding="async"></button>
  <p><span title="${esc(p[1])}">${esc(p[1])}</span>${size(p[2])}</p>
  <div class="photo__row">${source.saveZip ? `<label><input type="checkbox" data-pick="${s.id}" data-n="${i}" aria-label="Select ${esc(p[1])}"${picked.has(p[0]) ? ' checked' : ''}>Select</label>` : ''}<a href="${source.original(p[0])}" data-one download aria-label="Download ${esc(p[1])}">${ico('dl')}<span>Download</span></a></div></div>`
const photos = s => {
  const n = expanded.has(s.id) ? s.photos.length : FIRST
  return `<div class="photos">${s.photos.slice(0, n).map((p, i) => tile(s, p, i)).join('')}</div>${s.photos.length > n ? `<button class="btn btn--line more" data-more="${s.id}">Show all ${s.photos.length} photos</button>` : ''}`
}

function renderFolder(s) {
  const from = route.prev && isSearch(Object.fromEntries(new URLSearchParams(route.prev.split('?')[1])))
  const only = filtered({ k: s.client, y: String(s.y), m: String(s.m || 0) }).length < 2   // its month card opened this page directly
  $('folder').innerHTML = `${trail(from ? ['search results', route.prev] : only ? [s.client, link({ k: s.client })] : [monthTitle(s), monthLink(s)], [s.client, link({ k: s.client })], [monthTitle(s), monthLink(s)], [s.title])}<div class="head">
    <h1>${esc(s.title)}</h1>
    <p>${esc(s.client)}, ${dateText(s)}, ${count(s.photos.length, 'photo')}</p></div>${tools(s)}${photos(s)}`
}

// A link starts at the top of the new page. Back and Forward return to where you were.
history.scrollRestoration = 'manual'
const scrolls = new Map()
let clicked = false
addEventListener('click', e => { if (e.target.closest?.('a[href^="#"]:not([data-back])')) clicked = true }, true)

function route() {
  for (const d of document.querySelectorAll('dialog[open]')) d.close()
  if (route.last !== undefined) scrolls.set(route.last, scrollY)
  if (route.last !== location.hash) route.prev = route.last
  const [path, query] = location.hash.slice(1).split('?')
  const folder = path.startsWith('/f/') && shoots.find(s => s.id === path.slice(3)), f = Object.fromEntries(new URLSearchParams(query))
  $('floatback').hidden = false
  if (folder) renderFolder(folder)
  else renderBrowse(f)
  $('folder').hidden = !folder
  $('browse').hidden = !!folder
  document.querySelector('.nav__link').toggleAttribute('aria-current', !folder && !$('home').hidden)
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

const load1600 = ([id, name]) => Object.assign(new Image(), { crossOrigin: 'anonymous', src: source.preview(id, name) })
function show(i) {
  const list = current.photos
  at = (i + list.length) % list.length
  const [id, name, bytes] = list[at], img = $('boximg'), full = load1600(list[at])
  img.src = source.thumb(id, name)   // small version first, so the photo is there at once
  img.alt = name
  sharp = false
  full.onload = () => { if (current?.photos[at]?.[0] === id && !sharp) img.src = full.src }
  if (list.length > 1) load1600(list[(at + 1) % list.length])
  $('boxname').textContent = name
  $('boxinfo').textContent = [current.client, current.title, dateText(current), size(bytes)].filter(Boolean).join(', ')
  $('boxpos').innerHTML = `<i>Photo </i>${at + 1} of ${list.length}`
  $('prev').disabled = $('next').disabled = list.length < 2
  $('boxdl').href = source.original(id)
  fit()
  $('boxdrive').href = `https://drive.google.com/file/d/${id}/view`
}

// A dialog gets its own step in the history, so the Back button closes it instead of leaving the page.
function openDialog(d) {
  history.pushState({ dialog: 1 }, '')
  d.showModal()
}
addEventListener('popstate', () => { for (const d of document.querySelectorAll('dialog[open]')) d.close() })
const closed = () => { if (history.state?.dialog) history.back() }

let toastTimer
function toast(text) {
  $('toast').textContent = text
  $('toast').hidePopover()   // shown again, so it is on top of an open photo
  $('toast').showPopover()
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { $('toast').hidePopover() }, 9000)
}

function renderTray() {
  $('tray').hidden = !picked.size
  document.body.classList.toggle('has-tray', picked.size > 0)
  $('traycount').textContent = `${count(picked.size, 'photo')} selected (${size([...picked.values()].reduce((n, p) => n + p[2], 0))})`
}

let timer
$('q').oninput = () => { clearTimeout(timer); timer = setTimeout(() => setFilters(true), 200) }
form.onsubmit = e => { e.preventDefault(); clearTimeout(timer); setFilters(true); if (matchMedia('(pointer:coarse)').matches) $('q').blur() }
form.onchange = e => {
  if (e.target === $('q')) return
  // Changing the client keeps the year, month and day only if that client has photos there.
  const f = { q: $('q').value.trim() }
  for (const n of NAMES) { f[n] = sel[n].value; if (f[n] && !filtered(f).length) f[n] = sel[n].value = '' }
  setFilters()
}
function drop(name) {
  if (name === 'all') $('q').value = ''
  for (const n in sel) if (name === 'all' || n === name) sel[n].value = ''
  setFilters()
  $('main').focus({ preventScroll: true })   // the button that was pressed is gone
}
$('clear').onclick = () => drop('all')
$('sort').onchange = renderClients
document.addEventListener('click', e => {
  const on = name => e.target.closest?.(`[data-${name}]`), byId = id => shoots.find(s => s.id === id)
  const z = on('zip'), b = on('i'), c = on('copy'), m = on('more'), x = on('drop')
  if (x) drop(x.dataset.drop)
  if (z && source.saveZip) {
    e.preventDefault()
    const s = byId(z.dataset.zip), date = [s.y, s.m, s.d].filter(Boolean).map(n => String(n).padStart(2, '0')).join('-')
    saveZip(z, s, `${s.client} ${date} ${s.title}`)
  } else if (z || on('one')) toast('Your download is starting. Look in the Downloads folder.')
  if (b) { current = byId(b.dataset.set); show(+b.dataset.i); openDialog($('box')); if (e.pointerType !== 'touch') lastTap = e.timeStamp }
  if (c) {
    const url = `${location.origin}${location.pathname}#/f/${c.dataset.copy}`
    navigator.clipboard.writeText(url).then(() => toast('Link copied. Paste it into a message or email.'), () => prompt('Copy this link:', url))
  }
  if (m) {
    const s = byId(m.dataset.more), grid = m.previousElementSibling
    expanded.add(s.id)
    grid.insertAdjacentHTML('beforeend', s.photos.slice(FIRST).map((p, i) => tile(s, p, i + FIRST)).join(''))
    m.remove()
    grid.children[FIRST].querySelector('button').focus({ preventScroll: true })
  }
})
document.addEventListener('change', e => {
  if (!e.target.dataset.pick) return
  const p = shoots.find(s => s.id === e.target.dataset.pick).photos[e.target.dataset.n]
  e.target.checked ? picked.set(p[0], p) : picked.delete(p[0])
  renderTray()
})
$('trayclear').onclick = () => {
  picked.clear()
  for (const e of document.querySelectorAll('[data-pick]:checked')) e.checked = false
  renderTray()
}
$('traysave').onclick = () => {
  const used = {}   // photos from two shoots can share a file name
  const list = [...picked.values()].map(([id, name, bytes]) => {
    const n = used[name] = (used[name] || 0) + 1
    return [id, n > 1 ? name.replace(/(\.\w+)?$/, ` (${n})$1`) : name, bytes]
  })
  saveZip($('traysave'), { photos: list }, `Stryde Gallery ${count(list.length, 'photo')}`)
}
async function saveZip(b, s, name) {
  if (b.dataset.busy) return
  const text = b.querySelector('b, span'), label = text.textContent, total = s.photos.length
  b.dataset.busy = 1
  text.textContent = `Downloading 0 of ${total}…`
  try {
    const failed = await source.saveZip(s, `${name}.zip`.replace(/[/:\\]+/g, '-'), n => { text.textContent = `Downloading ${n} of ${total}…` })
    toast(failed.length ? `Saved, but ${count(failed.length, 'photo')} did not download: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}. Try again, or open the folder in Google Drive.`
      : 'Saved in your Downloads folder. Double-click the zip file to open your photos.')
  } catch {
    toast('The download did not work. Check your internet and try again, or open the folder in Google Drive.')
  }
  text.textContent = label
  delete b.dataset.busy
}

$('prev').onclick = () => show(at - 1)
$('next').onclick = () => show(at + 1)
$('boxclose').onclick = () => $('box').close()
$('box').onclose = () => {
  closed()
  document.querySelector(`main > :not([hidden]) [data-set="${current.id}"][data-i="${at}"]`)?.focus()
}
$('box').onkeydown = e => {
  if (e.metaKey || e.ctrlKey) return
  if (e.key === 'ArrowLeft') show(at - 1)
  if (e.key === 'ArrowRight') show(at + 1)
  if (e.key === '+' || e.key === '=') zoomBy(1.5)
  if (e.key === '-') zoomBy(1 / 1.5)
  if (e.key === '0') fit()
}

// Zoom and move the photo inside the stage, like Figma. 100% means the whole photo fits the screen.
const MAX = 8, stage = $('stage'), fingers = new Map()
let zoom = 1, x = 0, y = 0, sharp = false, moved = 0, startX = 0, pinched = false, lastTap = 0
function photoSize() {
  const { naturalWidth: w, naturalHeight: h } = $('boximg'), k = Math.min(stage.clientWidth / w, stage.clientHeight / h)
  return w ? [w * k, h * k] : [stage.clientWidth, stage.clientHeight]
}
// Smaller than the stage: stay centred. Larger: no gap between the photo and the edge.
const hold = (at, full, photo) => {
  const gap = (full - photo) / 2 * zoom
  return photo * zoom <= full ? (full - full * zoom) / 2 : Math.min(-gap, Math.max(full - photo * zoom - gap, at))
}
function place() {
  const [w, h] = photoSize()
  x = hold(x, stage.clientWidth, w)
  y = hold(y, stage.clientHeight, h)
  $('boximg').style.transform = `translate(${x}px,${y}px) scale(${zoom})`
  $('zoomtext').textContent = `${Math.round(zoom * 100)}%`
  $('zoomout').disabled = $('zoomfit').disabled = zoom === 1
  $('zoomin').disabled = zoom === MAX
  stage.classList.toggle('is-zoomed', zoom > 1)
  if (zoom > 1.5 && !sharp) {   // the preview gets soft when enlarged, so fetch a sharper one
    sharp = true
    const [id, name] = current.photos[at], img = Object.assign(new Image(), { crossOrigin: 'anonymous', src: source.sharp(id, name) })
    img.onload = () => { if (current?.photos[at]?.[0] === id && sharp) $('boximg').src = img.src }
  }
}
function fit() { zoom = 1; x = y = 0; place() }
// Zooms towards a point on the screen, so what is under the cursor stays there. No point: the middle.
function zoomBy(by, cx, cy) {
  const r = stage.getBoundingClientRect(), px = cx === undefined ? r.width / 2 : cx - r.left, py = cy === undefined ? r.height / 2 : cy - r.top
  const next = Math.min(MAX, Math.max(1, zoom * by)), k = next / zoom
  x = px - (px - x) * k
  y = py - (py - y) * k
  zoom = next
  place()
}
$('zoomin').onclick = () => zoomBy(1.5)
$('zoomout').onclick = () => zoomBy(1 / 1.5)
$('zoomfit').onclick = fit
$('box').addEventListener('wheel', e => {
  e.preventDefault()   // also stops a pinch over the buttons from zooming the whole page
  if (stage.contains(e.target)) zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 20 : e.deltaY)) * (e.ctrlKey ? .012 : .005)), e.clientX, e.clientY)
}, { passive: false })
const spread = ([a, b]) => ({ d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const onPhoto = e => {
  const r = stage.getBoundingClientRect(), [w, h] = photoSize()
  return zoom > 1 || (Math.abs(e.clientX - r.left - r.width / 2) <= w / 2 && Math.abs(e.clientY - r.top - r.height / 2) <= h / 2)
}
stage.onpointerdown = e => {
  if (e.button) return
  if (!fingers.size) { moved = 0; startX = e.clientX; pinched = false }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (fingers.size > 1) pinched = true
  stage.setPointerCapture(e.pointerId)
}
stage.onpointermove = e => {
  const last = fingers.get(e.pointerId)
  if (!last) return stage.classList.toggle('off-photo', !onPhoto(e))   // no zoom cursor on the black area
  const before = fingers.size === 2 && spread([...fingers.values()])
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  moved += Math.hypot(e.clientX - last.x, e.clientY - last.y)
  if (before) {
    const now = spread([...fingers.values()])
    x += now.x - before.x
    y += now.y - before.y
    zoomBy(now.d / before.d, now.x, now.y)
  } else if (fingers.size === 1 && zoom > 1) {
    x += e.clientX - last.x
    y += e.clientY - last.y
    place()
  }
}
stage.onpointercancel = e => fingers.delete(e.pointerId)
stage.onpointerup = e => {
  if (!fingers.delete(e.pointerId) || fingers.size || pinched) return
  if (moved > 8) {
    const swipe = e.clientX - startX
    if (e.pointerType === 'touch' && zoom === 1 && Math.abs(swipe) > 50) show(at + (swipe < 0 ? 1 : -1))
    return
  }
  // One click with a mouse, two taps with a finger. The second click of a double-click does nothing.
  const mouse = e.pointerType === 'mouse', again = e.timeStamp - lastTap < 350
  lastTap = again ? 0 : e.timeStamp
  if (mouse && again) return
  if (!onPhoto(e)) return $('box').close()
  if (mouse || again) zoom > 1 ? fit() : zoomBy(2.5, e.clientX, e.clientY)
}
addEventListener('resize', () => { if ($('box').open) place() })

// Lightning strikes the bolt on the home page: a random forked path, one bright flash with a softer echo, then sparks.
const sky = $('sky'), ink = sky.getContext('2d'), rand = (a, b) => a + Math.random() * (b - a)
let forks = [], sparks = [], hit

function fork(x1, y1, x2, y2, width, depth) {
  let points = [[x1, y1], [x2, y2]]
  for (let jag = Math.hypot(x2 - x1, y2 - y1) * .11; jag > .7; jag *= .54) {
    points = points.flatMap((p, i) => {
      const q = points[i + 1]
      if (!q) return [p]
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, off = rand(-jag, jag)
      return [p, [(p[0] + q[0]) / 2 - dy / len * off, (p[1] + q[1]) / 2 + dx / len * off]]
    })
  }
  forks.push({ points, width, tip: depth > 0 })
  if (depth > 2) return
  const angle = Math.atan2(y2 - y1, x2 - x1), long = Math.hypot(x2 - x1, y2 - y1)
  for (let n = [6, 3, 1][depth]; n--;) {
    const at = rand(.08, .8), [x, y] = points[Math.floor(at * points.length)], turn = angle + rand(.3, .85) * (Math.random() < .5 ? -1 : 1), reach = long * rand(.16, .42) * (1.1 - at * .6)
    fork(x, y, x + Math.cos(turn) * reach, y + Math.sin(turn) * reach, width * rand(.35, .6), depth + 1)
  }
}

function aim() {
  const s = sky.getBoundingClientRect(), b = $('bolt').getBoundingClientRect(), sharp = Math.min(2, devicePixelRatio)
  sky.width = s.width * sharp; sky.height = s.height * sharp; ink.setTransform(sharp, 0, 0, sharp, 0, 0)
  hit = { x: b.left - s.left + b.width * .3, y: b.top - s.top + b.height * .3, w: b.width }
  forks = []
  fork(hit.x - b.width * (innerWidth > 700 ? rand(.6, 1) : rand(.1, .5)), -30, hit.x, hit.y, 2, 0)
  sparks = Array.from({ length: 34 }, () => ({ angle: rand(-3.3, -.6), speed: rand(60, 330), life: rand(300, 950) }))
}

function drawStrike(ms) {
  const after = ms - 80, flash = after < 0 ? 0 : Math.max(Math.exp(-after / 110), after < 170 ? 0 : .55 * Math.exp(-(after - 170) / 190))
  ink.clearRect(0, 0, sky.width, sky.height)
  ink.globalCompositeOperation = 'lighter'
  ink.lineCap = ink.lineJoin = 'round'
  const glow = ink.createRadialGradient(hit.x + hit.w * .2, hit.y + hit.w * .2, 0, hit.x + hit.w * .2, hit.y + hit.w * .2, hit.w * 1.7)
  glow.addColorStop(0, `rgba(255,205,60,${.42 * flash})`); glow.addColorStop(.4, `rgba(255,180,20,${.13 * flash})`); glow.addColorStop(1, 'rgba(255,170,0,0)')
  ink.fillStyle = glow; ink.fillRect(0, 0, sky.width, sky.height)
  const light = after < 0 ? .55 : flash, grown = Math.min(1, ms / 80)
  if (light > .02) for (const [spread, rgb, alpha] of [[22, '255,140,0', .03], [12, '255,180,0', .06], [6, '255,210,40', .14], [2.6, '255,236,130', .5], [1, '255,255,240', 1]]) {
    for (const { points, width, tip } of forks) {
      const end = Math.ceil(points.length * grown), piece = Math.max(2, Math.ceil(points.length / 6))
      for (let i = 0; i < end - 1; i += piece) {   // branches get thinner and fainter towards the tip
        const fade = tip ? 1 - i / points.length * .85 : 1
        ink.strokeStyle = `rgba(${rgb},${alpha * light * fade * Math.min(1, .35 + width / 2)})`
        ink.lineWidth = Math.max(.5, width * fade * spread)
        ink.beginPath()
        points.slice(i, Math.min(end, i + piece + 1)).forEach(([x, y]) => ink.lineTo(x, y))
        ink.stroke()
      }
    }
  }
  if (after > 0) for (const { angle, speed, life } of sparks) {
    const spot = t => [hit.x + Math.cos(angle) * speed * t * (1 - t * .35), hit.y + Math.sin(angle) * speed * t * (1 - t * .35) + 260 * t * t]
    if (after > life) continue
    ink.strokeStyle = `rgba(255,${200 + 40 * (1 - after / life)},90,${(1 - after / life) ** 1.5})`
    ink.lineWidth = 1.4
    ink.beginPath(); ink.moveTo(...spot(after / 1000)); ink.lineTo(...spot(Math.max(0, after - 22) / 1000)); ink.stroke()
  }
  $('bolt').style.filter = flash > .02 ? `brightness(${1 + 1.1 * flash})` : ''
}

function strike() {
  if (document.hidden || !sky.offsetWidth || scrollY > 300) return
  aim()
  let ms = 0, last
  const frame = now => {   // a slow frame may delay the hit, never skip it; the fade after it keeps real time
    const step = now - (last ?? now)
    ms += ms < 120 ? Math.min(34, step) : step; last = now
    drawStrike(ms)
    if (ms < 1100) requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
if (matchMedia('(prefers-reduced-motion:reduce)').matches) $('bolt').pause()
else {
  new IntersectionObserver(([e]) => { e.isIntersecting ? $('bolt').play().catch(() => {}) : $('bolt').pause() }).observe($('bolt'))   // saves battery
  setTimeout(strike, 700); setInterval(strike, 8000)
}

// Phones: the client, year, month and day menus stay hidden until asked for
$('more').onclick = () => {
  const open = form.classList.toggle('tools--open')
  $('more').setAttribute('aria-expanded', open)
  $('more').querySelector('use').setAttribute('href', open ? '#i-minus' : '#i-plus')
  $('more').querySelector('span').textContent = open ? 'Hide details' : 'Detailed search'
}

// Every logo gets the same area, so wide and square ones look equally big
document.addEventListener('load', e => {
  if (e.target.matches?.('.client__logo img, .head__logo img')) e.target.style.setProperty('--s', Math.sqrt(e.target.naturalWidth / e.target.naturalHeight))
}, true)

$('skip').onclick = e => { e.preventDefault(); $('main').focus() }
$('totop').onclick = () => { scrollTo(0, 0); $('main').focus({ preventScroll: true }) }
addEventListener('scroll', () => { $('float').hidden = scrollY < innerHeight * 1.2 }, { passive: true })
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
load().then(route).catch(() => { $('counter').classList.remove('sr'); $('count').textContent = 'The archive did not load. Check that the gallery is running, then reload the page.' })
