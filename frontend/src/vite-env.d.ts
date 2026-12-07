/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Trang WHEP của MediaMTX (live stream camera), VD http://localhost:8889
  readonly VITE_STREAM_URL?: string
  // Playback server của MediaMTX (xem lại phiên đếm), VD http://localhost:9996; staging /playback
  readonly VITE_PLAYBACK_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
