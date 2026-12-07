// fetch yang dipakai scraper. Electron memakai fetch bawaan Node; versi Tauri menggantinya
// dengan fetch plugin-http (lewat Rust, tanpa batasan CORS) memakai setHttpFetch.
let impl: typeof fetch = (input, init) => fetch(input, init)

export const httpFetch: typeof fetch = (input, init) => impl(input, init)

export function setHttpFetch(f: typeof fetch) {
  impl = f
}
