/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MASTER_WS_URL: string
  readonly VITE_SLAVE_WS_URLS: string
  readonly VITE_VAPID_PUBLIC_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
