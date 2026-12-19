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

let shoots = [], logos = {}, current = null, at = 0, browseScroll = 0
const form = $('filters')
const sel = Object.fromEntries([...form.querySelectorAll('select')].map(e => [e.name, e]))

async function load() {
  const data = await source.archive()
  if (!data) return new Promise(() => {})   // locked: the page is already going to the PIN page
  ;({ shoots, logos } = data)
  if (!source.refresh) $('refresh').replaceWith(Object.assign(document.createElement('span'), { className: 'updated', textContent: `Updated ${new Date(data.built).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}` }))
  for (const s of shoots) {
    s.words = words([s.client, s.title, s.path, s.d, s.y, s.m, s.m && MONTHS[s.m - 1], s.m && ID[s.m - 1]].filter(Boolean).join(' '))
    s.files = s.photos.map(p => p[1].toLowerCase()).join('\n')
  }
}

const logo = c => {
  const names = c.split(' x ')   // a joint client shows both logos
  return names.every(n => logos[slug(n)]) ? names.map(n => `<img src="${logos[slug(n)]}" alt="${esc(n)}">`).join('') : ''
}
const driveLinks = s => `<a class="link" href="${folderUrl(s.id)}" target="_blank" rel="noreferrer">Open in Drive</a>` +
  (s.raw ? `<a class="link" href="${folderUrl(s.raw)}" target="_blank" rel="noreferrer" title="${esc(s.rawPath)}">View RAW folder</a>` : '')

function filtered(f, skip) {
  const tokens = words(f.q || '')
  return shoots.filter(s => ['k', 'y', 'm', 'd'].every(n => n === skip || !f[n] || String({ k: s.client, y: s.y, m: s.m, d: s.d }[n]) === f[n]) &&
    // Short numbers must match a whole word, so "1" does not match "15".
    tokens.every(t => s.words.some(w => /^\d{1,2}$/.test(t) ? w === t : w.startsWith(t)) || (t.length > 2 && s.files.includes(t))))
}

function options(name, label, f, values, text = v => v) {
  if (f[name] && !values.some(v => String(v) === f[name])) values.unshift(f[name])
  sel[name].innerHTML = `<option value="">${label}</option>` + values.map(v => `<option value="${esc(v)}">${esc(text(v))}</option>`).join('')
  sel[name].value = f[name] || ''
}

function renderBrowse(f) {
  const uniq = (n, key) => [...new Set(filtered(f, n).map(s => s[key]).filter(Boolean))]
  const az = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })
  options('k', 'All', f, uniq('k', 'client').sort(az))
  options('y', 'All', f, uniq('y', 'y').sort((a, b) => b - a))
  options('m', 'All', f, uniq('m', 'm').sort((a, b) => a - b), m => MONTHS[m - 1])
  options('d', 'All', f, uniq('d', 'd').sort((a, b) => a - b))
  if ($('q').value !== (f.q || '')) $('q').value = f.q || ''

  const active = Object.values(f).some(Boolean), list = filtered(f)
  $('clear').hidden = !active
  $('heading').innerHTML = f.k ? (logo(f.k) || esc(f.k)) : 'Graded <span class="grad-text">archive</span>'
  $('count').textContent = `${count(sum(list), 'graded photo')} in ${count(list.length, 'folder')}` + (f.k ? '' : `, ${count(new Set(list.map(s => s.client)).size, 'client')}`)

  const by = Map.groupBy(active ? [] : shoots, s => s.client)
  $('clients').hidden = active
  $('clients').innerHTML = [...by.keys()].sort(az).map(c => `<a class="client" href="#/?k=${encodeURIComponent(c)}">
    <span class="client__logo">${logo(c) || esc(c)}</span>
    <span class="client__text">${logo(c) && `<b>${esc(c)}</b>`}${count(sum(by.get(c)), 'photo')}<br>Latest ${dateText(by.get(c)[0], 3)}</span></a>`).join('')

  const months = Map.groupBy(list, s => `${s.m ? MONTHS[s.m - 1] + ' ' : ''}${s.y}${s.m ? '' : ', month not recorded'}`)
  $('results').innerHTML = [...months].map(([name, items]) => `<section class="month"><h2>${name}</h2><div class="cards">${items.map(card).join('')}</div></section>`).join('') ||
    '<div class="empty"><b>No matching photos</b>Try another word, or clear one of the filters.</div>'
}

const card = s => `<article class="card">
  <a class="card__cover" href="#/f/${s.id}" tabindex="-1" aria-hidden="true"><img src="${source.thumb(s.photos[0][0])}" crossorigin="anonymous" alt="" loading="lazy" decoding="async"></a>
  <h3><a href="#/f/${s.id}">${esc(s.title)}</a></h3>
  <p>${esc(s.client)}, ${count(s.photos.length, 'photo')}<br>${dateText(s)}</p>
  <div class="links">${driveLinks(s)}</div></article>`

function renderFolder(s) {
  const mb = s.photos.reduce((n, p) => n + p[2], 0) / 1e6
  $('folder').innerHTML = `<div class="fhead">
    <a class="link" href="#/?k=${encodeURIComponent(s.client)}">All ${esc(s.client)} photos</a>
    <h1>${esc(s.title)}</h1>
    <p>${esc(s.client)}, ${dateText(s)}, ${count(s.photos.length, 'photo')}</p>
    <p class="path">${esc(s.path)}</p>
    <div class="actions"><a class="btn btn--grad" href="zip/${s.id}" id="zip" download>Download all (${mb < 1000 ? num(Math.ceil(mb)) + ' MB' : num(+(mb / 1000).toFixed(1)) + ' GB'})</a>${driveLinks(s)}</div></div>
    <div class="photos">${s.photos.map((p, i) => `<div class="photo">
      <button class="photo__open" data-i="${i}" aria-label="Open ${esc(p[1])}"><img src="${source.thumb(p[0])}" crossorigin="anonymous" alt="" loading="lazy" decoding="async"></button>
      <div class="photo__row"><span title="${esc(p[1])}">${esc(p[1])}</span><a href="${source.original(p[0])}" download aria-label="Download ${esc(p[1])}">Download</a></div></div>`).join('')}</div>`
}

function route() {
  if ($('box').open) $('box').close()
  const [path, query] = location.hash.slice(1).split('?')
  const folder = path.startsWith('/f/') && shoots.find(s => s.id === path.slice(3))
  if (folder) {
    if (!current) browseScroll = scrollY
    current = folder
    renderFolder(folder)
  } else {
    renderBrowse(Object.fromEntries(new URLSearchParams(query)))
  }
  const back = !folder && current
  if (!folder) current = null
  $('folder').hidden = !folder
  $('browse').hidden = !!folder
  document.title = folder ? `${folder.client}: ${folder.title} | Stryde Gallery` : 'Stryde Gallery'
  scrollTo(0, back && route.last === location.hash ? browseScroll : 0)
  if (!folder) route.last = location.hash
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
$('folder').onclick = e => {
  if (e.target.id === 'zip' && source.saveZip) { e.preventDefault(); return saveZip(e.target) }
  const b = e.target.closest('[data-i]'); if (b) { show(+b.dataset.i); $('box').showModal() } }
async function saveZip(b) {
  if (b.dataset.busy) return
  const s = current, label = b.textContent, total = s.photos.length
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
$('box').onclose = () => $('folder').querySelector(`[data-i="${at}"]`)?.focus()
$('box').onkeydown = e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1) }
document.addEventListener('error', e => {
  if (e.target.closest?.('.card__cover, .photo__open')) e.target.outerHTML = '<span class="broken">Photo could not load</span>'
}, true)
$('refresh').onclick = async () => {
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
