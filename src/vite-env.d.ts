/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_DASHSCOPE_API_KEY?: string;
  readonly VITE_QWEN_MODEL?: string;
  readonly VITE_QWEN_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
