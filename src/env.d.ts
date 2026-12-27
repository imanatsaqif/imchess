declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent
  export default component
}

/** Reads QR codes. Chrome on Android has it; TypeScript does not know it yet. */
declare class BarcodeDetector {
  constructor(options: { formats: string[] })
  static getSupportedFormats(): Promise<string[]>
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>
}
