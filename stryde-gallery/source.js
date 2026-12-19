// Website version: no server, so the archive is an encrypted file. Opening it takes the private link (a random key,
// saved on this device after the first visit) and the PIN together. A PIN alone could be guessed offline.
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)))
const link = location.hash.match(/^#k=([\w-]{43})$/)
if (link) {
  localStorage.setItem('stryde-link', link[1])
  history.replaceState(null, '', location.pathname)
}

async function decrypt(rawKey) {
  const r = await fetch('archive.bin')
  if (!r.ok) throw new Error(r.status)
  const file = new Uint8Array(await r.arrayBuffer())
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt'])
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.subarray(0, 12) }, key, file.subarray(12)).catch(() => null)
  return plain && new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}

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

const source = {
  offline: 'The archive did not load. Check your connection and try again.',
  notice: localStorage.getItem('stryde-link') ? '' : 'This device is not set up yet. Open your private link here once.',
  async login(pin) {
    const saved = localStorage.getItem('stryde-link')
    if (!saved) return { message: source.notice }
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
    const raw = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saved), iterations: 600000 }, base, 256)
    if (!await decrypt(raw)) return {}
    sessionStorage.setItem('stryde-open', b64(raw))
    return { ok: true }
  },
  enter: () => location.replace('gallery.html' + location.hash),
  async archive() {
    const key = sessionStorage.getItem('stryde-open'), data = key && await decrypt(unb64(key))
    if (!data) location.replace('./')
    return data
  },
  thumb: id => `https://lh3.googleusercontent.com/d/${id}=w480-rw-l70`,
  preview: id => `https://lh3.googleusercontent.com/d/${id}=w1600-rw-l75`,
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
