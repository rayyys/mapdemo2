/**
 * 「返回首页」按钮取证脚本
 * ---------------------------------------------------------------------------
 * 背景:pages.json 只注册了 pages/chat/index 一个页面,H5 端单页工程不创建 vue-router,
 * 旧实现 uni.reLaunch('/pages/chat/index') 在 uni-h5 的 navigate() 中因
 * getApp().$router 为 undefined 直接 reject,页面毫无变化。
 * 本脚本验的是改成「就地复位」后:
 *   A. 有对话时点首页 → 回到欢迎态(消息清空、示例卡恢复)
 *   B. 打字进行中点首页 → 迟到响应不得把内容重新吐回页面
 *   C. 复位后立即追问 → 发送锁未被旧会话污染,新会话能正常出图
 *   D. 欢迎态再点首页 → 只提示「已在首页」,不触发任何跳转 API
 *
 * 用法:
 *   npm run check:home-btn                     默认内置静态服务测 dist/build/h5 发行包
 *   BASE_URL=http://localhost:5173/ npm run check:home-btn   改测 dev 服务
 */
process.env.PLAYWRIGHT_BROWSERS_PATH = '0'

import { webkit } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import fs from 'node:fs'
import path from 'node:path'

const shotDir = path.resolve('dist/logs')
const distDir = path.resolve('dist/build/h5')
const TAG = 'home-btn'

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.svg': 'image/svg+xml',
	'.ico': 'image/x-icon',
	'.woff2': 'font/woff2'
}

/** 极简单页静态服务:发行包默认 hash 路由,无需 history fallback */
function startStatic(dir, port) {
	return new Promise((resolve, reject) => {
		const server = createServer(async (req, res) => {
			try {
				const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname)
				let file = path.join(dir, pathname === '/' ? 'index.html' : pathname)
				if (!file.startsWith(dir)) file = path.join(dir, 'index.html')
				let buf
				try {
					buf = await readFile(file)
				} catch {
					buf = await readFile(path.join(dir, 'index.html'))
				}
				res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
				res.end(buf)
			} catch (e) {
				res.writeHead(500)
				res.end(String(e))
			}
		})
		server.on('error', reject)
		server.listen(port, () => resolve(server))
	})
}

let lastStep = 'init'
const step = m => {
	lastStep = m
	process.stderr.write(`[step ${new Date().toISOString().slice(11, 19)}] ${m}\n`)
}
// 看门狗:Playwright 的 evaluate/tap 不受 setDefaultTimeout 约束,兜底退出防挂死
const watchdog = setTimeout(() => {
	process.stderr.write(`[watchdog] 超时卡在: ${lastStep}\n`)
	process.exit(7)
}, 180000)

const results = []
function check(name, verdict, actual) {
	results.push({ name, verdict: verdict ? 'PASS' : 'FAIL', actual })
	return verdict
}

/** 页面状态探针:顺便把跳转类 API 的调用记录一并取回 */
const probe = page =>
	page.evaluate(() => ({
		url: location.href,
		welcome: !!document.querySelector('.welcome'),
		msgItems: document.querySelectorAll('.message-item').length,
		demoCards: document.querySelectorAll('.demo-card').length,
		canvases: document.querySelectorAll('canvas').length,
		sendBtnText: (document.querySelector('.send-text') || {}).textContent || '',
		inputValue: (document.querySelector('.chat-input input, uni-input input') || {}).value || '',
		toasts: [...document.querySelectorAll('.uni-sample-toast, .uni-toast')].map(t => t.textContent.trim()),
		jumpLog: window.__jumpLog || []
	}))

/**
 * 上面的 PLAYWRIGHT_BROWSERS_PATH 赋值会被 ESM import 提升抢先读取,单靠它并不总有数;
 * 这里直接从 node_modules/playwright-core/.local-browsers 兜底定位 WebKit 二进制。
 */
function localWebkitExecutable() {
	if (process.platform !== 'win32') return undefined
	const dir = path.resolve('node_modules/playwright-core/.local-browsers')
	if (!fs.existsSync(dir)) return undefined
	const wk = fs.readdirSync(dir).find(d => d.startsWith('webkit-'))
	const exe = wk && path.join(dir, wk, 'Playwright.exe')
	return exe && fs.existsSync(exe) ? exe : undefined
}

// 默认测发行包(产物级校验),给了 BASE_URL 就改测 dev 服务
let server = null
let BASE = process.env.BASE_URL
if (!BASE) {
	if (!fs.existsSync(path.join(distDir, 'index.html'))) {
		process.stderr.write(`未找到发行包 ${distDir}/index.html,先执行 npm run build:h5,或用 BASE_URL 指向 dev 服务\n`)
		process.exit(2)
	}
	const PORT = 4174
	server = await startStatic(distDir, PORT)
	BASE = `http://127.0.0.1:${PORT}/`
}
step(`目标地址 ${BASE}`)

const browser = await webkit.launch({ executablePath: localWebkitExecutable() })
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true })
const page = await ctx.newPage()
const consoleErrors = []
page.on('console', m => {
	if (m.type() === 'error' || m.type() === 'warning') {
		const t = m.text().slice(0, 160)
		consoleErrors.push(`${m.type()}: ${t}`)
		step(`console.${m.type()}: ${t}`)
	}
})
page.on('pageerror', e => {
	consoleErrors.push(`pageerror: ${e.message}`)
	step(`pageerror: ${e.message}`)
})

await page.goto(BASE, { waitUntil: 'networkidle' })
// 监听逻辑层是否还在调跳转 API(改完应当为 0 次)
await page.evaluate(() => {
	window.__jumpLog = []
	;['reLaunch', 'redirectTo', 'navigateTo', 'switchTab', 'navigateBack'].forEach(name => {
		const origin = window.uni[name]
		if (typeof origin !== 'function') return
		window.uni[name] = args => {
			const rec = { api: name, args: JSON.stringify(args || {}), outcome: 'pending' }
			window.__jumpLog.push(rec)
			const p = origin.call(window.uni, args)
			if (p && p.then) p.then(() => (rec.outcome = 'resolve')).catch(e => (rec.outcome = 'reject:' + (e && e.errMsg) || String(e)))
			return p
		}
	})
})

const homeBtn = page.locator('.home-btn')

// ---------- A. 正常对话后返回首页 ----------
step('A: 点示例卡出图后点首页')
await page.locator('.demo-card').first().tap()
await page.waitForSelector('canvas', { timeout: 30000 })
await page.waitForTimeout(1000)
const beforeA = await probe(page)
check('A 前置:已进入对话态', !beforeA.welcome && beforeA.msgItems === 2 && beforeA.canvases > 0, `msg=${beforeA.msgItems}, canvas=${beforeA.canvases}`)
await page.screenshot({ path: path.join(shotDir, `${TAG}-A1-with-chat.png`) })

await homeBtn.tap()
await page.waitForTimeout(600)
const afterA = await probe(page)
check('A 首页后回到欢迎态', afterA.welcome && afterA.msgItems === 0 && afterA.demoCards === 5, `welcome=${afterA.welcome}, msg=${afterA.msgItems}, cards=${afterA.demoCards}`)
check('A 首页后图表实例已卸载', afterA.canvases === 0, `canvas=${afterA.canvases}`)
await page.screenshot({ path: path.join(shotDir, `${TAG}-A2-after-home.png`) })

// ---------- B. 打字进行中返回首页 ----------
step('B: 重新提问,流式打字中途点首页')
await page.locator('.demo-card').nth(1).tap()
await page.waitForSelector('.message-item', { timeout: 15000 })
await page.waitForTimeout(500) // 此时应仍处于 thinking/streaming
const midB = await probe(page)
check('B 前置:回答进行中', !midB.welcome && midB.msgItems === 2 && midB.sendBtnText.trim() === '...', `sendBtn=${midB.sendBtnText.trim()}`)
await homeBtn.tap()
await page.waitForTimeout(300)
const justB = await probe(page)
check('B 中途首页立即回欢迎态', justB.welcome && justB.msgItems === 0, `welcome=${justB.welcome}, msg=${justB.msgItems}`)
// 等足一次完整问答的时长,确认迟到响应没有把内容吐回来
await page.waitForTimeout(6000)
const lateB = await probe(page)
check('B 迟到响应未复活动画/回灌内容', lateB.welcome && lateB.msgItems === 0, `welcome=${lateB.welcome}, msg=${lateB.msgItems}, sendBtn=${lateB.sendBtnText.trim()}`)
check('B 发送锁已释放(按钮非 ...)', lateB.sendBtnText.trim() !== '...', `sendBtn=${lateB.sendBtnText.trim()}`)

// ---------- C. 复位后立即追问 ----------
step('C: 复位后立即追问,新会话应正常出图')
await page.locator('.demo-card').nth(2).tap()
await page.waitForSelector('canvas', { timeout: 30000 })
await page.waitForTimeout(1200)
const afterC = await probe(page)
check('C 新会话正常出图', !afterC.welcome && afterC.msgItems === 2 && afterC.canvases > 0, `msg=${afterC.msgItems}, canvas=${afterC.canvases}`)
check('C 新会话结束态', afterC.sendBtnText.trim() !== '...', `sendBtn=${afterC.sendBtnText.trim()}`)
await page.screenshot({ path: path.join(shotDir, `${TAG}-C-new-session.png`) })

// ---------- D. 欢迎态点首页 ----------
step('D: 先复位到欢迎态,再点一次首页')
await homeBtn.tap()
await page.waitForTimeout(500)
await homeBtn.tap()
await page.waitForTimeout(500)
const afterD = await probe(page)
check('D 仅提示不跳转', afterD.welcome && afterD.toasts.some(t => t.includes('已在首页')), `toasts=${JSON.stringify(afterD.toasts)}`)

const finalProbe = await page.evaluate(() => window.__jumpLog)
check('全程未调用任何跳转 API', finalProbe.length === 0, JSON.stringify(finalProbe))
check('控制台无 error', !consoleErrors.some(e => e.startsWith('error') || e.startsWith('pageerror')), consoleErrors.slice(0, 3).join(' | ') || '(无)')

await browser.close()
if (server) server.close()

console.log('\n================ 返回首页取证 ================')
let failed = 0
results.forEach(r => {
	if (r.verdict === 'FAIL') failed++
	console.log(`${r.verdict}  ${r.name}  [${r.actual}]`)
})
console.log(`============================================= ${failed ? failed + ' 项 FAIL' : '全部 PASS'}`)
clearTimeout(watchdog)
process.exit(failed ? 1 : 0)
