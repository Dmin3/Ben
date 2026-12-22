// PDF가 심지 않은 한국어·중국어 글자표와 기본 글꼴, 스캔 이미지(JBIG2·JPEG2000) 풀이 파일. 필요한 것만 그때 받는다
const assets = import.meta.glob<string>(
  [
    '/node_modules/pdfjs-dist/cmaps/{Adobe-Korea1,KSC,UniKS,Adobe-GB1,GB,UniGB}*.bcmap',
    '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}',
    '/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm',
  ],
  { query: '?url', import: 'default' },
)
const FOLDER: Record<string, string> = { cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' }
class Assets {
  async fetch({ kind, filename }: { kind: string; filename: string }) {
    const load = assets[`/node_modules/pdfjs-dist/${FOLDER[kind]}/${filename}`]
    if (!load) throw new Error(`no pdf asset: ${filename}`)
    return new Uint8Array(await (await fetch(await load())).arrayBuffer())
  }
}

/** PDF 열기. 다 쓰면 task.destroy()로 닫는다. 라이브러리가 커서 처음 열 때 받는다 */
export async function openPdf(data: ArrayBuffer) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs.getDocument({ data, BinaryDataFactory: Assets, useWorkerFetch: false })
}
