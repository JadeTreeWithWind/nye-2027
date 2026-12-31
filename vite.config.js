import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'

const OUT = 'docs', FILE = OUT + '/index.html'

// 打包後加上 CSP：只准跑這一頁自己的程式，只准連 YouTube 播放器和 Supabase 聊天室。
// GitHub Pages 不能設 HTTP 標頭，所以寫在 <meta>；frame-ancestors 在 <meta> 無效，不放。
const csp = supabaseUrl => ({
  name: 'csp',
  apply: 'build',
  closeBundle(error) {
    if (error) return // 打包失敗就別動舊檔
    const html = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n')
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
      'frame-src https://www.youtube.com',
      `connect-src ${supabaseUrl.replace('https', 'wss')}`,
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; ')
    const charset = /<meta charset="utf-8"\s*\/?>/i
    if (!charset.test(html)) throw new Error('找不到 <meta charset>，CSP 沒加上')
    writeFileSync(FILE, html.replace(charset, m => `${m}\n<meta http-equiv="Content-Security-Policy" content="${policy}">`))
  },
})

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd())
  // 先檢查再打包，免得壞掉的版本蓋掉好的
  if (command === 'build' && !(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_KEY)) throw new Error('.env 少了 VITE_SUPABASE_URL 或 VITE_SUPABASE_KEY')
  return {
    plugins: [csp(env.VITE_SUPABASE_URL)],
    build: { outDir: OUT, target: 'safari15.4' }, // 不設的話，新版 CSS 語法會讓舊 iPhone 跑版
    server: { port: 5327, strictPort: true },
    preview: { port: 5327, strictPort: true },
  }
})
