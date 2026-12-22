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

// The address of the comment script (comments/Code.gs). Empty: no comment box, and the viewer links to Drive instead.
const COMMENTS = ''
let shoots = [], logos = {}, current = null, at = 0
const form = $('tools')
const sel = Object.fromEntries([...form.querySelectorAll('select')].map(e => [e.name, e]))

async function load() {
  const data = await source.archive()
  if (!data) return new Promise(() => {})   // locked: the page is already going to the PIN page
  ;({ shoots, logos } = data)
  $('updated').textContent = `Updated ${new Date(data.built).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`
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
  const names = c.split(' x ')   // a joint client shows both logos
  return names.every(n => logos[slug(n)]) ? names.map(n => `<img src="${logos[slug(n)]}" alt="${esc(n)}">`).join('') : ''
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
const isSearch = f => f.q || f.d || (f.m && !f.y) || (f.y && !f.k)

const SORT = {
  az: () => 0,
  new: (a, b) => ['y', 'm', 'd'].map(k => (b[1][0][k] || 0) - (a[1][0][k] || 0)).find(Boolean) || 0,
  most: (a, b) => sum(b[1]) - sum(a[1])
}
function renderClients() {
  $('clients').innerHTML = [...Map.groupBy(shoots, s => s.client)].sort((a, b) => az(a[0], b[0])).sort(SORT[$('sort').value]).map(([c, list]) => `<a class="client" href="${esc(link({ k: c }))}">
      <span class="client__logo">${logo(c) || esc(c)}</span>
      <span class="client__text"><b>${esc(c)}</b>${count(sum(list), 'photo')}<br>Latest: ${dateText(list[0], 3)}</span></a>`).join('')
}

function renderBrowse(f) {
  // Search results are the only page that mixes clients, and even there each client has its own section.
  const searching = isSearch(f), client = !searching && f.k, month = client && f.m
  setLevel(f.q)
  const list = filtered(f), clients = new Set(list.map(s => s.client)).size, home = !searching && !client
  $('hero').hidden = $('home').hidden = !home
  $('floatback').hidden = home
  $('tools').classList.toggle('tools--inner', !!client)
  $('clear').hidden = !searching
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
  $('results').innerHTML = [...Map.groupBy(list, s => s.client)].sort((a, b) => az(a[0], b[0])).map(([c, own]) => `<section class="group"><h2>${esc(c)}</h2><div class="cards">${own.map(s => card(`#/f/${s.id}`, s.photos[0], s.title, `${dateText(s)}<br>${count(s.photos.length, 'photo')}`)).join('')}</div></section>`).join('')
}

const NONE = '<div class="empty"><b>No photos found</b>Check the spelling, try fewer words, or click “Clear search and filters” above.</div>'
const card = (href, cover, title, text) => `<a class="card" href="${esc(href)}">
  <span class="card__cover"><img src="${source.thumb(cover[0])}" crossorigin="anonymous" alt="" loading="lazy" decoding="async"></span>
  <span class="card__text"><b>${esc(title)}</b>${text}</span></a>`

function clientPage(list) {
  const c = list[0].client, years = [...Map.groupBy(list, s => s.y)]
  return `<div class="head head--client"><h1>${logo(c) ? `<span class="head__logo">${logo(c)}</span>` : esc(c)}</h1><p>${logo(c) && `${esc(c)}, `}${total(list)}</p></div>` +
    years.map(([y, inYear]) => `<section class="group"><h2>${y}</h2><div class="cards">${[...Map.groupBy(inYear, s => s.m).values()].map(inMonth =>
      card(monthLink(inMonth[0]), inMonth[0].photos[0], monthName(inMonth[0]), total(inMonth))).join('')}</div></section>`).join('')
}

const day = s => s.d && s.m ? `${s.d} ${MONTHS[s.m - 1]}` : ''
function monthPage(list) {
  return `<div class="head"><h1>${monthTitle(list[0])}</h1><p>${esc(list[0].client)}, ${total(list)}</p></div>` +
    (list.length > 1 ? `<div class="jump"><h2>Go to a photo shoot</h2><div>${list.map(s => `<button data-jump="${s.id}">${day(s) ? `<b>${day(s)}</b>` : ''}${esc(s.title)}</button>`).join('')}</div>
      <select aria-label="Go to a photo shoot"><option value="">Choose one of ${list.length}</option>${list.map(s => `<option value="${s.id}">${esc([day(s), s.title].filter(Boolean).join(': '))}</option>`).join('')}</select></div>` : '') +
    list.map(s => `<section class="set" id="set-${s.id}"><div class="set__head"><h2>${day(s) ? `${day(s)} <span>${esc(s.title)}</span>` : esc(s.title)}</h2><p>${count(s.photos.length, 'photo')}${day(s) ? '' : ', day not recorded'}</p></div>${tools(s)}${photos(s)}</section>`).join('')
}

const size = bytes => bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : bytes < 1e9 ? `${+(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB` : `${(bytes / 1e9).toFixed(1)} GB`
const tools = s => `<div class="actions">
  <a class="tool tool--main" href="zip/${s.id}" data-zip="${s.id}" download>${ico('dl')}<b>Download ${s.photos.length > 1 ? `all ${s.photos.length} photos` : 'this photo'}</b><span>One zip file, ${size(s.photos.reduce((n, p) => n + p[2], 0))}</span></a>
  <a class="tool" href="${folderUrl(s.id)}" target="_blank" rel="noreferrer">${ico('ext')}<b>Open in Google Drive</b><span>The folder with these photos</span></a>
  ${s.raw ? `<a class="tool" href="${folderUrl(s.raw)}" target="_blank" rel="noreferrer" title="${esc(s.rawPath)}">${ico('ext')}<b>View RAW folder</b><span>Camera originals, not edited</span></a>` : '<p class="tool tool--none"><b>No RAW folder</b><span>None was found in Drive</span></p>'}
  <button class="tool" data-copy="${s.id}">${ico('link')}<b>Copy link</b><span>Send this photo shoot to someone</span></button></div>`

const FIRST = 20, expanded = new Set(), picked = new Map()   // picked: photo id -> photo
const tile = (s, p, i) => `<div class="photo">
  <button class="photo__open" data-set="${s.id}" data-i="${i}" aria-label="Open ${esc(p[1])}"><img src="${source.thumb(p[0])}" crossorigin="anonymous" alt="" loading="lazy" decoding="async"></button>
  <p><span title="${esc(p[1])}">${esc(p[1])}</span>${size(p[2])}</p>
  <div class="photo__row">${source.saveZip ? `<label><input type="checkbox" data-pick="${s.id}" data-n="${i}" aria-label="Select ${esc(p[1])}"${picked.has(p[0]) ? ' checked' : ''}>Select</label>` : ''}<a href="${source.original(p[0])}" data-one download aria-label="Download ${esc(p[1])}">${ico('dl')}Download</a></div>${noteButton(s, p[0], i)}</div>`
const photos = s => {
  const n = expanded.has(s.id) ? s.photos.length : FIRST
  return `<div class="photos">${s.photos.slice(0, n).map((p, i) => tile(s, p, i)).join('')}</div>${s.photos.length > n ? `<button class="btn btn--line more" data-more="${s.id}">Show all ${s.photos.length} photos</button>` : ''}`
}

function renderFolder(s) {
  const from = route.prev && isSearch(Object.fromEntries(new URLSearchParams(route.prev.split('?')[1])))
  $('folder').innerHTML = `${trail(from ? ['search results', route.prev] : [monthTitle(s), monthLink(s)], [s.client, link({ k: s.client })], [monthTitle(s), monthLink(s)], [s.title])}<div class="head">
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

const load1600 = id => Object.assign(new Image(), { crossOrigin: 'anonymous', src: source.preview(id) })
function show(i) {
  const list = current.photos
  at = (i + list.length) % list.length
  const [id, name, bytes] = list[at], img = $('boximg'), full = load1600(id)
  img.src = source.thumb(id)   // small version first, so the photo is there at once
  img.alt = name
  sharp = false
  full.onload = () => { if (current?.photos[at]?.[0] === id && !sharp) img.src = full.src }
  if (list.length > 1) load1600(list[(at + 1) % list.length][0])
  $('boxname').textContent = name
  $('boxinfo').textContent = [current.client, current.title, dateText(current), size(bytes)].filter(Boolean).join(', ')
  $('boxpos').innerHTML = `<i>Photo </i>${at + 1} of ${list.length}`
  $('prev').disabled = $('next').disabled = list.length < 2
  $('boxdl').href = source.original(id)
  fit()
  renderTalk()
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
const NAMES = ['k', 'y', 'm', 'd']
$('q').oninput = () => { clearTimeout(timer); timer = setTimeout(() => setFilters(true), 200) }
form.onsubmit = e => { e.preventDefault(); clearTimeout(timer); setFilters(true); if (matchMedia('(pointer:coarse)').matches) $('q').blur() }
form.onchange = e => {
  if (e.target === $('q')) return
  // Changing the client keeps the year, month and day only if that client has photos there.
  const f = { q: $('q').value.trim() }
  for (const n of NAMES) { f[n] = sel[n].value; if (f[n] && !filtered(f).length) f[n] = sel[n].value = '' }
  setFilters()
}
$('clear').onclick = () => { $('q').value = ''; for (const e of Object.values(sel)) e.value = ''; setFilters() }
$('sort').onchange = renderClients
document.addEventListener('click', e => {
  const on = name => e.target.closest?.(`[data-${name}]`), byId = id => shoots.find(s => s.id === id)
  const z = on('zip'), b = on('i'), j = on('jump'), c = on('copy'), m = on('more')
  if (z && source.saveZip) {
    e.preventDefault()
    const s = byId(z.dataset.zip), date = [s.y, s.m, s.d].filter(Boolean).map(n => String(n).padStart(2, '0')).join('-')
    saveZip(z, s, `${s.client} ${date} ${s.title}`)
  } else if (z || on('one')) toast('Your download is starting. Look in the Downloads folder.')
  if (j) $('set-' + j.dataset.jump).scrollIntoView()
  if (b) { current = byId(b.dataset.set); show(+b.dataset.i); openDialog($('box')); if (Date.now() - notesAt > 60000) loadNotes() }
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
  if (e.target.closest('.jump') && e.target.value) { $('set-' + e.target.value).scrollIntoView(); e.target.value = '' }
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
  const text = b.querySelector('b'), label = text.textContent, total = s.photos.length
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
  if (e.metaKey || e.ctrlKey || e.target.matches('input, textarea')) return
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
    const id = current.photos[at][0], img = Object.assign(new Image(), { crossOrigin: 'anonymous', src: source.sharp(id) })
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
  if (stage.contains(e.target) || e.ctrlKey) e.preventDefault()   // a pinch over the buttons must not zoom the whole page
  if (stage.contains(e.target)) zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 20 : e.deltaY)) * (e.ctrlKey ? .012 : .005)), e.clientX, e.clientY)
}, { passive: false })
const spread = ([a, b]) => ({ d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
stage.onpointerdown = e => {
  if (e.button) return
  if (!fingers.size) { moved = 0; startX = e.clientX; pinched = false }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (fingers.size > 1) pinched = true
  stage.setPointerCapture(e.pointerId)
}
stage.onpointermove = e => {
  const last = fingers.get(e.pointerId)
  if (!last) return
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
  const r = stage.getBoundingClientRect(), [w, h] = photoSize()
  if (zoom === 1 && (Math.abs(e.clientX - r.left - r.width / 2) > w / 2 || Math.abs(e.clientY - r.top - r.height / 2) > h / 2)) return $('box').close()
  if (e.timeStamp - lastTap < 350) { zoom > 1 ? fit() : zoomBy(2.5, e.clientX, e.clientY); lastTap = 0 } else lastTap = e.timeStamp
}
addEventListener('resize', () => { if ($('box').open) place() })

// Comments: everyone sees the same list. The browser that wrote a comment keeps its key, so it can delete it.
let notes = [], notesAt = 0, notesState = 'loading'
const drafts = new Map(), saved = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback } catch { return fallback } }
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
const notesOn = id => notes.filter(n => n.photo === id)
function noteButton(s, id, i) {
  const n = COMMENTS ? notesOn(id).length : 0
  return `<button class="photo__notes" data-set="${s.id}" data-i="${i}" data-notes="${id}"${n ? '' : ' hidden'}>${ico('chat')}<span>${count(n, 'comment')}</span></button>`
}
async function talkTo(body) {
  const r = await fetch(COMMENTS, body && { method: 'POST', body: JSON.stringify(body) }), data = await r.json()   // sent as plain text: Google's script cannot answer the check a browser makes for JSON
  if (!r.ok || data.error) throw new Error(data.error || r.status)
  return data
}
async function loadNotes() {
  if (!COMMENTS) return
  try {
    notes = await talkTo()
    notesAt = Date.now()
    notesState = 'ready'
  } catch {
    if (notesState !== 'ready') notesState = 'failed'
  }
  notesChanged()
}
function notesChanged() {
  for (const b of document.querySelectorAll('[data-notes]')) {
    const n = notesOn(b.dataset.notes).length
    b.hidden = !n
    b.querySelector('span').textContent = count(n, 'comment')
  }
  if (current) renderTalk(true)
}
function renderTalk(same) {
  if (!COMMENTS) return
  const id = current.photos[at][0], list = notesOn(id).sort((a, b) => a.time - b.time), mine = saved('stryde-comments', {})
  $('talkinfo').textContent = notesState === 'loading' ? 'Loading comments…' : notesState === 'failed' ? 'Comments could not load. Check your internet, then open the photo again.' : list.length ? `${count(list.length, 'comment')} on this photo` : 'No comments on this photo yet.'
  $('talklist').innerHTML = list.map(n => `<li><p><b>${esc(n.name)}</b> <time>${new Date(n.time).toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>${mine[n.id] ? `<button class="link" data-forget="${n.id}">Delete</button>` : ''}</p>${esc(n.text)}</li>`).join('')
  $('talklist').hidden = !list.length
  $('talklist').scrollTop = 1e6
  if (!same) $('talktext').value = drafts.get(id) || ''
  if (current) requestAnimationFrame(() => $('box').open && place())   // the list changes the room left for the photo
}
$('talk').hidden = !COMMENTS
$('boxdrive').hidden = $('helpdrive').hidden = !!COMMENTS
$('helptalk').hidden = !COMMENTS
$('talkname').value = saved('stryde-name', '')
$('talk').classList.toggle('is-named', !!$('talkname').value)   // phones hide the name field once it is known, until you start writing
$('talktext').oninput = () => drafts.set(current.photos[at][0], $('talktext').value)
$('talkform').addEventListener('focusin', () => $('talk').classList.add('is-open'))
$('talkform').onsubmit = async e => {
  e.preventDefault()
  const s = current, [photo, file] = s.photos[at], name = $('talkname').value.trim(), text = $('talktext').value.trim(), send = $('talksend')
  if (!name || !text) return $(name ? 'talktext' : 'talkname').focus()
  if (send.disabled) return
  const last = saved('stryde-sending', {}), retry = last.photo === photo && last.text === text   // the same comment again after an error keeps its id, so it is saved once
  const note = { id: retry ? last.id : crypto.randomUUID(), key: retry ? last.key : crypto.randomUUID(), photo, text }
  store('stryde-sending', note)
  store('stryde-name', name)
  send.disabled = true
  send.textContent = 'Sending…'
  try {
    await talkTo({ ...note, name, shoot: s.id, where: [s.client, s.title, file].join(' / ') })
    store('stryde-comments', { ...saved('stryde-comments', {}), [note.id]: note.key })
    store('stryde-sending', {})
    if (!notes.some(n => n.id === note.id)) notes.push({ id: note.id, photo, name, text, time: Date.now() })
    drafts.delete(photo)
    if (current.photos[at][0] === photo) $('talktext').value = ''
    notesChanged()
    $('talk').className = 'talk is-named'
    toast('Comment sent. Thank you.')
  } catch {
    toast('Your comment was not sent. Check your internet, then click Send again.')
  }
  send.disabled = false
  send.textContent = 'Send'
}
$('talklist').onclick = async e => {
  const b = e.target.closest('[data-forget]'), mine = saved('stryde-comments', {}), id = b?.dataset.forget
  if (!b || !confirm('Delete this comment? This cannot be undone.')) return
  b.disabled = true
  try {
    await talkTo({ id, key: mine[id], remove: true })
    delete mine[id]
    store('stryde-comments', mine)
    notes = notes.filter(n => n.id !== id)
    notesChanged()
    $('talktext').focus()
  } catch {
    b.disabled = false
    toast('The comment was not deleted. Check your internet and try again.')
  }
}

$('helpselect').hidden = !source.saveZip
$('helpopen').onclick = () => openDialog($('help'))
$('helpclose').onclick = () => $('help').close()
$('help').onclick = e => { if (e.target === $('help')) $('help').close() }
$('help').onclose = closed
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
load().then(route).then(() => { loadNotes() }).catch(() => { $('count').textContent = 'The archive did not load. Check that the gallery is running, then reload the page.' })
