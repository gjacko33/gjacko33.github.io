// Website version: no server and no PIN, so anyone with the address can open it.

// Browsers may keep an old page for 10 minutes. If a newer one is published, load it, once per version.
const VERSION = 'mxyh54q1'   // publish.mjs fills this in
function reloadFor(version) {
  if (sessionStorage.getItem('stryde-version') === version) return
  sessionStorage.setItem('stryde-version', version)
  location.reload()
}
if (document.getElementById('pin')) reloadFor(VERSION)   // an old saved PIN page
fetch('version.txt', { cache: 'no-store' }).then(r => r.ok ? r.text() : VERSION).then(v => { if (v !== VERSION) reloadFor(v) }).catch(() => {})

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n })
const crc32 = bytes => { let c = ~0; for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8); return ~c >>> 0 }

// Uncompressed zip, built as Blob parts. shortcut: no zip64, needed only if one folder passes 4 GB.
function zip(files) {
  const parts = [], central = []
  let at = 0
  for (const { name, blob, crc } of files) {
    const n = new TextEncoder().encode(name)
    const common = [20, 0x0800, 0, 0, 0x21, crc & 0xFFFF, crc >>> 16, blob.size & 0xFFFF, blob.size >>> 16, blob.size & 0xFFFF, blob.size >>> 16, n.length, 0]
    parts.push(new Uint16Array([0x4B50, 0x0403, ...common]), n, blob)
    central.push(new Uint16Array([0x4B50, 0x0201, 20, ...common, 0, 0, 0, 0, 0, at & 0xFFFF, at >>> 16]), n)
    at += 30 + n.length + blob.size
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0)
  const end = new Uint16Array([0x4B50, 0x0605, 0, 0, files.length, files.length, size & 0xFFFF, size >>> 16, at & 0xFFFF, at >>> 16, 0])
  return new Blob([...parts, ...central, end], { type: 'application/zip' })
}

// Google makes WebP copies of PNG photos without compression, 10 times heavier than JPG
const kind = name => /\.png$/i.test(name) ? 'rj' : 'rw'

const source = {
  async archive() {
    const r = await fetch('archive.bin?v=mxyh54q1')
    if (!r.ok) throw new Error(r.status)
    return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
  },
  thumb: (id, name) => `https://lh3.googleusercontent.com/d/${id}=w480-${kind(name)}-l70`,
  preview: (id, name) => `https://lh3.googleusercontent.com/d/${id}=w1600-${kind(name)}-l75`,
  sharp: (id, name) => `https://lh3.googleusercontent.com/d/${id}=w3200-${kind(name)}-l80`,
  original: id => `https://lh3.googleusercontent.com/d/${id}=d`,
  async saveZip(shoot, name, progress) {
    const files = [], failed = [], todo = shoot.photos.map((p, i) => [i, ...p])
    let done = 0
    await Promise.all([1, 2, 3, 4].map(async () => {
      for (let t; (t = todo.shift());) {
        const [i, id, file] = t
        for (let attempt = 1; attempt <= 3 && !files[i]; attempt++) {
          try {
            const r = await fetch(source.original(id), { credentials: 'omit' })
            if (!r.ok) throw new Error(r.status)
            const data = await r.arrayBuffer()
            files[i] = { name: file, blob: new Blob([data]), crc: crc32(new Uint8Array(data)) }
          } catch {
            if (attempt === 3) failed.push(file)
          }
        }
        progress(++done)
      }
    }))
    const ok = files.filter(Boolean)
    if (!ok.length) throw new Error('nothing downloaded')
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(zip(ok)), download: name })
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 600000)
    return failed
  }
}
