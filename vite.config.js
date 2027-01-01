import { createHash } from 'node:crypto'
import { defineConfig, loadEnv, minifySync } from 'vite'

const TARGET = 'safari15.4' // 不設的話，新版語法會讓舊 iPhone 跑版

// 打包後壓縮程式（Vite 不會壓寫在 HTML 裡的），再加上 CSP：只准跑這一頁自己的程式，只准連 Supabase。
// GitHub Pages 不能設 HTTP 標頭，所以寫在 <meta>；frame-ancestors 在 <meta> 無效，不放。
const finish = supabaseUrl => ({
  name: 'finish',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) { // 寫檔之前就改好，出錯時舊檔不會被蓋掉
    const page = bundle['index.html'], html = page.source.replace(/\r\n/g, '\n')
      .replace(/<!--[\s\S]*?-->\n?/g, '')
      .replace(/(<script>)([\s\S]*?)(<\/script>)/, (_, open, js, close) => {
        const { code, errors } = minifySync('inline.js', js, { module: false, compress: { target: TARGET } })
        if (errors.length || code.includes('</script')) throw new Error('壓縮失敗：' + JSON.stringify(errors))
        return open + code + close
      })
    const hash = tag => {
      const found = [...html.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))]
      if (found.length !== 1) throw new Error(`預期剛好一個 <${tag}>，找到 ${found.length} 個`)
      return `'sha256-${createHash('sha256').update(found[0][1]).digest('base64')}'`
    }
    const policy = [
      "default-src 'none'",
      `script-src ${hash('script')}`,
      `style-src ${hash('style')}`,
      'img-src data:',
      `connect-src ${supabaseUrl} ${supabaseUrl.replace('https', 'wss')}`,
      "base-uri 'none'",
      "form-action 'none'",
      "require-trusted-types-for 'script'", // 就算以後不小心用了 innerHTML，瀏覽器也會擋
      "trusted-types 'none'",
    ].join('; ')
    const charset = /<meta charset="utf-8"\s*\/?>/i
    if (!charset.test(html)) throw new Error('找不到 <meta charset>，CSP 沒加上')
    page.source = html.replace(charset, m => `${m}\n<meta http-equiv="Content-Security-Policy" content="${policy}">`)
  },
})

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd())
  // 先檢查再打包，免得壞掉的版本蓋掉好的
  if (command === 'build' && !(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_KEY)) throw new Error('.env 少了 VITE_SUPABASE_URL 或 VITE_SUPABASE_KEY')
  return {
    plugins: [finish(env.VITE_SUPABASE_URL)],
    build: { outDir: 'docs', target: TARGET },
    server: { port: 5327, strictPort: true },
    preview: { port: 5327, strictPort: true },
  }
})
