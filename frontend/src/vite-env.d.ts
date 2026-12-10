/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Trang WHEP của MediaMTX (live stream camera), VD http://localhost:8889
  readonly VITE_STREAM_URL?: string
  // Khoá Vietmap cho ô bản đồ chọn vị trí trang trại; để trống thì dùng OpenStreetMap
  readonly VITE_VIETMAP_API_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
