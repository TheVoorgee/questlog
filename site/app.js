// Isi tombol download dengan file installer terbaru dari GitHub Releases.
// Kalau API GitHub gagal (offline / kena limit), tombol tetap mengarah ke halaman Releases.
;(async () => {
  const REPO = 'TheVoorgee/questlog'
  const mb = (bytes) => (bytes / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB'
  const date = (iso) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

  const fill = (key, release, asset) => {
    const box = document.querySelector(`.ver[data-ver="${key}"]`)
    if (!box) return
    const meta = box.querySelector('.meta')
    if (!release || !asset) {
      meta.textContent = 'Lihat semua file di halaman Releases.'
      return
    }
    box.querySelector('.dl').href = asset.browser_download_url
    box.querySelector('.dl').textContent = `Download ${release.tag_name.replace(/^tauri-/, '')}`
    meta.textContent = `${asset.name} · ${mb(asset.size)} · ${date(release.published_at)}`
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, {
      headers: { Accept: 'application/vnd.github+json' }
    })
    if (!res.ok) throw new Error(res.status)
    const list = (await res.json()).filter((r) => !r.draft)
    const exe = (r) => r && r.assets.find((a) => a.name.toLowerCase().endsWith('.exe'))

    const electron = list.find((r) => /^v\d/.test(r.tag_name) && !r.prerelease)
    const tauri = list.find((r) => r.tag_name.startsWith('tauri-v'))
    fill('electron', electron, exe(electron))
    fill('tauri', tauri, exe(tauri))
  } catch {
    fill('electron')
    fill('tauri')
  }
})()
