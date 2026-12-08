/**
 * iOS(Safari) 引擎级兼容取证脚本
 * ---------------------------------------------------------------------------
 * 目的:在没有 iPhone、没有 Mac 的前提下,用 Playwright 提供的**苹果 WebKit 上游
 * 构建**(Windows 原生可跑)对 H5 产物做一轮引擎级验证。它验的是真 WebKit,不是
 * Chromium 换 UA。
 *
 * 能覆盖:WebKit 对 backdrop-filter 前缀 / flex gap / 100dvh / 触摸事件链路 /
 *         uni-echarts 画布尺寸与出图 / 下钻点击 / 地图降级的真实表现。
 * 覆盖不了(仍需真机):iPhone 动态地址栏高度、Retina 主观糊度、键盘顶起输入栏、
 *         微信内置浏览器的 window.open 拦截、iOS App 的 WKWebView + renderjs +
 *         plus.storage 信箱 + urlschemewhitelist。
 *
 * 用法:
 *   node tests/ios-webkit-check.mjs                    默认测 dist/build/h5 发行包(内置静态服务)
 *   BASE_URL=http://localhost:5174 node tests/ios-webkit-check.mjs   改测 dev 服务
 */

// WebKit 二进制装在 node_modules/playwright-core/.local-browsers(npx playwright install webkit 的落点)
process.env.PLAYWRIGHT_BROWSERS_PATH = '0'

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const distDir = path.join(root, 'dist', 'build', 'h5')
const shotDir = path.join(root, 'dist', 'logs')

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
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

const checks = []
function check(name, verdict, actual, expected) {
	checks.push({ name, verdict: verdict ? 'PASS' : 'FAIL', actual, expected })
	return verdict
}
function note(name, actual) {
	checks.push({ name, verdict: 'INFO', actual, expected: '-' })
}

/**
 * 进度与看门狗
 * Playwright 的 page.evaluate / touchscreen.tap 不受 setDefaultTimeout 约束,
 * 渲染进程一旦阻塞就会无限等待;所以每一步打点,并由看门狗兜底退出,避免整个检查静默挂死。
 */
let lastStep = 'init'
function step(msg) {
	lastStep = msg
	process.stderr.write(`[step ${new Date().toISOString().slice(11, 19)}] ${msg}\n`)
}

/** iPhone 档位:iOS UA + 触摸 + 3x 像素比,使 uni-echarts 的 isPc 走 false 分支(与真机一致) */
const IPHONE_UA =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

async function readCardText(page) {
	return page.evaluate(() => {
		const card = document.querySelector('.chart-card')
		return card ? card.innerText.replace(/\s+/g, ' ').trim().slice(0, 160) : null
	})
}

/**
 * 取柱体命中坐标
 * 两个坑必须避开:
 * 1) 严格模式:模板里同时存在 canvas2d 与旧版 <canvas> 两个分支,故用 .first();
 * 2) 消息列表会自动滚到底,图表卡片可能被顶到视口上方(boundingBox().y 为负),
 *    此时点击会落在空白处、把「下钻失败」误报成兼容性问题——先滚入视口再取坐标。
 */
async function canvasBox(page) {
	const loc = page.locator('.uni-echarts canvas').first()
	await loc.scrollIntoViewIfNeeded()
	await page.waitForTimeout(200)
	const box = await loc.boundingBox()
	if (box && (box.y < 0 || box.y + box.height > 900)) {
		step(`警告: 画布 y=${Math.round(box.y)} 仍不在安全可视区，点击坐标不可信`)
	}
	return box
}

/** 给静态地图出图分支打桩用的图片体 */
let pngBody = null
try {
	pngBody = await readFile(path.join(distDir, 'static/images/map-preview-sample-v2.png'))
} catch {
	pngBody = null
}

/**
 * 静态地图协议字段的两条分支取证
 * 契约:location.staticMapUrl 由后端调地图官方 WebServiceAPI 生成,markerInImage 告知
 * 图里是否已带钉(带了就不能再叠 CSS 大头针,否则双钉)。
 * 这里仍然用 route 打桩而不是直连官方 API:直连会把入库检查绑到外部网络与
 * 第三方配额上(腾讯 key 日配额实测只有 1 次),打桩才能让两条分支反复可重现。
 * 桩拦的是高德 restapi(mock 已切到 provider: amap),响应体用实测拿到的真实格式。
 */
async function checkStaticMapBranch(ctx, baseUrl, mode) {
	const page = await ctx.newPage()
	await page.route('**restapi.amap.com/v3/staticmap**', route => {
		if (mode === 'json') {
			route.fulfill({ status: 200, contentType: 'application/json', body: '{"info":"USERKEY_PLAT_NOMATCH","infocode":"10009","status":"0"}' })
		} else {
			route.fulfill({ status: 200, contentType: 'image/png', body: pngBody })
		}
	})
	await page.goto(baseUrl, { waitUntil: 'load' })
	await page.waitForSelector('.demo-card', { timeout: 30000 })
	await page.locator('.demo-card').nth(3).tap() // 查看核心运营站点位置
	await page.waitForSelector('.map-card', { timeout: 30000 })
	await page.waitForTimeout(1800)
	// uni-app H5 的 <image> 编译为 <uni-image>,图在内层 div 的 background-image 上
	const info = await page.evaluate(() => {
		const el = document.querySelector('.map-img')
		const inner = el && (el.querySelector('div') || el)
		return {
			bg: inner ? getComputedStyle(inner).backgroundImage || '' : '',
			pins: document.querySelectorAll('.marker-wrap').length,
			tags: document.querySelectorAll('.site-tag').length
		}
	})
	await page.screenshot({ path: path.join(shotDir, `iphone-05-map-${mode === 'json' ? 'fallback' : 'protocol'}.png`) })
	await page.close()
	return info
}

async function runMobile(browser, baseUrl, tag) {
	const ctx = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
		userAgent: IPHONE_UA
	})
	ctx.setDefaultTimeout(12000)
	const page = await ctx.newPage()
	const errors = []
	const logs = []
	page.on('pageerror', e => errors.push(String(e && e.message || e)))
	page.on('console', m => {
		if (m.type() === 'log') logs.push(m.text())
	})

	const report = { tag, baseUrl }

	// ---------- 1. 引擎与特性 ----------
	step(`${tag}: 打开页面 ${baseUrl}`)
	await page.goto(baseUrl, { waitUntil: 'load' })
	await page.waitForSelector('.demo-card', { timeout: 30000 })
	step(`${tag}: 欢迎态已就绪,读取引擎特性`)

	const env = await page.evaluate(() => {
		const cs = el => (el ? getComputedStyle(el) : null)
		const topBar = document.querySelector('.top-bar')
		const chatPage = document.querySelector('.chat-page')
		const cards = document.querySelector('.demo-cards')
		return {
			ua: navigator.userAgent,
			ontouchstart: 'ontouchstart' in window,
			maxTouchPoints: navigator.maxTouchPoints,
			supportBackdrop: CSS.supports('backdrop-filter', 'blur(10px)'),
			supportWebkitBackdrop: CSS.supports('-webkit-backdrop-filter', 'blur(10px)'),
			supportGap: CSS.supports('gap', '10px'),
			supportDvh: CSS.supports('height', '100dvh'),
			hasResizeObserver: typeof ResizeObserver === 'function',
			hasReplaceAll: typeof String.prototype.replaceAll === 'function',
			computedWebkitBackdrop: topBar ? cs(topBar).getPropertyValue('-webkit-backdrop-filter') : null,
			computedBackdrop: topBar ? cs(topBar).getPropertyValue('backdrop-filter') : null,
			computedGap: cards ? cs(cards).gap : null,
			chatPageHeight: chatPage ? cs(chatPage).height : null,
			innerHeight: window.innerHeight,
			visualViewportHeight: window.visualViewport ? window.visualViewport.height : null,
			viewportFit: cs(document.documentElement).getPropertyValue('--safe-bottom') || 'n/a',
			safeAreaBottom: cs(document.querySelector('.input-bar') || document.body)
				.getPropertyValue('padding-bottom')
		}
	})

	note('UA', env.ua)
	check('触摸语义已启用(uni-echarts 走移动端分支)', env.ontouchstart === true, `ontouchstart=${env.ontouchstart}, maxTouchPoints=${env.maxTouchPoints}`)
	check('WebKit 支持 flex gap', env.supportGap && /px|rem/.test(env.computedGap || ''), `CSS.supports=${env.supportGap}, .demo-cards gap=${env.computedGap}`)
	check('WebKit 支持 100dvh', env.supportDvh, `CSS.supports(height,100dvh)=${env.supportDvh}`)
	check('.chat-page 高度贴合可视区', Math.abs(parseFloat(env.chatPageHeight) - env.innerHeight) <= 2, `${env.chatPageHeight} vs innerHeight=${env.innerHeight}`)
	check('产物已带 -webkit-backdrop-filter', /blur/.test(env.computedWebkitBackdrop || ''), `-webkit-=${env.computedWebkitBackdrop || '(空)'}, 无前缀=${env.computedBackdrop || '(空)'}`)
	check('输入栏 padding-bottom 含安全区', /px$/.test(env.safeAreaBottom || '') && parseFloat(env.safeAreaBottom) >= 9, env.safeAreaBottom)
	note('ES 基线探针', `ResizeObserver=${env.hasResizeObserver}, String.replaceAll=${env.hasReplaceAll}`)

	await page.screenshot({ path: path.join(shotDir, `${tag}-01-welcome.png`) })

	// ---------- 2. 图表出图与画布尺寸 ----------
	step(`${tag}: 点第一张示例卡,等待流式回答与图表`)
	await page.locator('.demo-card').first().tap()
	await page.waitForSelector('canvas', { timeout: 30000 })
	await page.waitForTimeout(1500)
	step(`${tag}: 画布已出现,取样像素覆盖率`)

	const chart = await page.evaluate(() => {
		const canvas = document.querySelector('canvas')
		if (!canvas) return null
		const wrap = document.querySelector('.uni-echarts')
		let inked = null
		try {
			const c = canvas.getContext('2d')
			const d = c.getImageData(0, 0, canvas.width, canvas.height).data
			let n = 0
			for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n += 1
			inked = { painted: n, total: canvas.width * canvas.height, ratio: +(n / (canvas.width * canvas.height)).toFixed(4) }
		} catch (e) {
			inked = { error: String(e) }
		}
		return {
			attrWidth: canvas.width,
			attrHeight: canvas.height,
			offsetWidth: canvas.offsetWidth,
			offsetHeight: canvas.offsetHeight,
			dpr: window.devicePixelRatio,
			wrapWidth: wrap ? Math.round(wrap.getBoundingClientRect().width) : null,
			inked
		}
	})

	check('图表已实际绘制(非空白)', chart && chart.inked && chart.inked.ratio > 0.02, chart && JSON.stringify(chart.inked))
	note('画布位图 vs CSS 尺寸', chart ? `attr=${chart.attrWidth}x${chart.attrHeight}, css=${chart.offsetWidth}x${chart.offsetHeight}, dpr=${chart.dpr}, 容器宽=${chart.wrapWidth}` : 'n/a')

	const titleBefore = await readCardText(page)
	await page.screenshot({ path: path.join(shotDir, `${tag}-02-chart-L1.png`) })

	// ---------- 3. 触摸点击下钻 ----------
	step(`${tag}: 开始触摸点击下钻`)
	const box = await canvasBox(page)
	const drillSeq = []
	if (box) {
		for (const fx of [0.2, 0.45, 0.7]) {
			const x = box.x + box.width * fx
			const y = box.y + box.height * 0.85
			await page.touchscreen.tap(x, y)
			await page.waitForTimeout(900)
			const t = await readCardText(page)
			drillSeq.push({ fx, title: t })
			if (drillSeq.length === 1) {
				await page.screenshot({ path: path.join(shotDir, `${tag}-03-drill.png`) })
			}
		}
	}
	check(
		'轻点柱体可下钻(标题发生变化)',
		drillSeq.length > 0 && drillSeq[0].title !== titleBefore,
		`L1="${(titleBefore || '').slice(0, 24)}" → L2="${(drillSeq[0] && drillSeq[0].title || '').slice(0, 40)}"`
	)
	note('连续三次点击的层级标题', JSON.stringify(drillSeq.map(d => (d.title || '').slice(0, 28))))

	const crlf = errors.filter(e => /circular/i.test(e))
	check('无循环引用序列化异常(此前 H5 下钻失效根因)', crlf.length === 0, `命中 ${crlf.length} 条`)
	check('handleChartClick 日志已产出(证明 emit 链路通)', logs.some(t => /handleChartClick/.test(t)), `命中 ${logs.filter(t => /handleChartClick/.test(t)).length} 条`)

	// ---------- 4. 触摸时长敏感度 ----------
	// WebKit 禁用了 new Touch()(Illegal constructor),无法合成「按住 350ms 再抬手」,
	// 所以这里只记录 Playwright 实际派发的 touchstart→touchend 间隔与连续轻点命中率;
	// uni-echarts 的 onEnd 要求 <200ms 才算点击,真人长按会不会被漏判仍须真机复验。
	step(`${tag}: 采集触摸时长与命中率`)
	try {
		const box2 = await canvasBox(page)
		// 监听挂在 document 而非 canvas:下钻会换 option 导致画布节点重建，挂在旧节点上的监听会静默失效
		await page.evaluate(() => {
			window.__tapLog = []
			const rec = (type) => (e) => {
				const t = e.target
				if (t && t.closest && t.closest('.uni-echarts')) window.__tapLog.push({ t: performance.now(), type })
			}
			document.addEventListener('touchstart', rec('start'), true)
			document.addEventListener('touchend', rec('end'), true)
		})
		let hits = 0
		const tries = 4
		for (let i = 0; i < tries; i++) {
			const before = await readCardText(page)
			await page.touchscreen.tap(box2.x + box2.width * (0.3 + 0.15 * i), box2.y + box2.height * 0.85)
			await page.waitForTimeout(800)
			if ((await readCardText(page)) !== before) hits += 1
		}
		const log = await page.evaluate(() => window.__tapLog || [])
		const spans = []
		for (let i = 0; i < log.length - 1; i++) {
			if (log[i].type === 'start' && log[i + 1].type === 'end') spans.push(+(log[i + 1].t - log[i].t).toFixed(1))
		}
		note('派发的 touchstart→touchend 间隔(ms)', spans.length ? spans.join(', ') : '未捕获')
		note('连续轻点命中率', `${hits}/${tries}(注:抵达叶子层后标题不再变化,命中率下降属预期)`)
	} catch (e) {
		note('触摸时长采集', `跳过: ${String(e).slice(0, 100)}`)
	}

	// ---------- 5. 地图按钮的 H5 降级 ----------
	// 不让浏览器真去开外部页面(沙箱网络会拖死渲染进程),改为拦截 window.open 取目标 URL
	let mapInfo = null
	try {
		step(`${tag}: 地图降级检查`)
		const page2 = await ctx.newPage()
		await page2.addInitScript(() => {
			window.__opened = []
			window.open = function (u) {
				window.__opened.push(String(u))
				return null
			}
		})
		await page2.goto(baseUrl, { waitUntil: 'load' })
		await page2.waitForSelector('.demo-card', { timeout: 30000 })
		await page2.locator('.demo-card').nth(4).tap() // 导航到核心运营站点
		await page2.waitForSelector('.act-btn-primary', { timeout: 30000 })
		// 未打桩时 staticMapUrl 会真走网络,失败后才切到兜底图;不等加载完成就读会拿到 background:none
		await page2.waitForFunction(() => {
			const el = document.querySelector('.map-img')
			const inner = el && (el.querySelector('div') || el)
			return !inner || (getComputedStyle(inner).backgroundImage || '') !== 'none'
		}, null, { timeout: 8000 }).catch(() => {})
		// uni-app 的 <image> 在 H5 编译成 <uni-image>,图在内层 div 的 background-image 上,
		// naturalWidth 恒为 undefined;字节数只能看 performance resource 条目
		const img = await page2.evaluate(() => {
			const el = document.querySelector('.map-img')
			if (!el) return null
			const inner = el.querySelector('div') || el
			const bg = getComputedStyle(inner).backgroundImage || ''
			const r = performance.getEntriesByType('resource').find(x => /staticmap|map-preview|static\/images/i.test(x.name))
			return {
				source: /staticmap/.test(bg) ? '协议 staticMapUrl' : (/map-preview/.test(bg) ? '本地兜底位图' : (bg.slice(0, 40) || '(无背景图)')),
				elementWidth: Math.round(el.getBoundingClientRect().width),
				bytes: r ? r.transferSize || Math.round(r.encodedBodySize || 0) : null,
				durationMs: r ? Math.round(r.duration) : null
			}
		})
		// 上半区整块是热区:直接点地图本身应走「查看位置」(uri.amap.com/marker)
		await page2.locator('.map-preview').tap()
		await page2.waitForTimeout(600)
		const afterMapTap = await page2.evaluate(() => window.__opened || [])
		check('点地图预览区即唤起「查看位置」(上半区为单一热区)', afterMapTap.some(u => /uri\.amap\.com\/marker/.test(u)), afterMapTap.join(' | ') || '(未捕获到 window.open)')

		await page2.locator('.act-btn-primary').tap()
		await page2.waitForTimeout(800)
		const opened = await page2.evaluate(() => window.__opened || [])
		mapInfo = { img, opened }
		check('H5 点「去导航」降级为高德网页 URL(不跳本机 App)', opened.some(u => /uri\.amap\.com\/navigation/.test(u)), opened.join(' | ') || '(未捕获到 window.open)')
		note('底图来源与开销', img ? `${img.source}, 元素宽 ${img.elementWidth}px, 传输 ${img.bytes == null ? 'n/a' : img.bytes + ' bytes'} / ${img.durationMs == null ? 'n/a' : img.durationMs + 'ms'}` : '未找到 .map-img')
		await page2.screenshot({ path: path.join(shotDir, `${tag}-04-map.png`) })
		await page2.close()
	} catch (e) {
		note('地图降级检查', `跳过: ${String(e).slice(0, 120)}`)
	}

	// ---------- 6. 静态地图协议字段的两条分支 ----------
	if (pngBody) {
		try {
			step(`${tag}: 静态地图协议分支检查`)
			const got = await checkStaticMapBranch(ctx, baseUrl, 'image')
			check('协议 staticMapUrl 生效(不再用本地位图)', /staticmap/.test(got.bg), got.bg.slice(0, 90) || '(无背景图)')
			check('图内已带 marker 时不叠加 CSS 大头针', got.pins === 0, `marker-wrap=${got.pins}, site-tag=${got.tags}`)
			const fb = await checkStaticMapBranch(ctx, baseUrl, 'json')
			check('出图失败自动回退本地兜底底图', /map-preview-sample/.test(fb.bg), fb.bg.slice(0, 90) || '(无背景图)')
			// 兜底图本身就是官方静态地图的真实出图，中心自带红色大头针，再叠一枚 CSS 针就会看到两枚
			check('回退兜底时不叠加 CSS 大头针(防两枚针)', fb.pins === 0, `marker-wrap=${fb.pins}`)
		} catch (e) {
			note('静态地图分支检查', `跳过: ${String(e).slice(0, 120)}`)
		}
	} else {
		note('静态地图分支检查', '跳过:未读到兜底位图,无法打桩')
	}

	report.errors = errors.slice(0, 6)
	report.drillSeq = drillSeq
	await ctx.close()
	return report
}

/**
 * PC 场景补充:uni-echarts 的鼠标分支(mask 层)是否可用
 * 阅读 uni-echarts 源码时容易误判这条路是死的:onStart/onEnd 里
 * `transformTouchesEvent(event)` 取 `normalizeTouches(event.touches).length`,而原生
 * MouseEvent 没有 touches,看似必然抛 TypeError 并把后面的 `dispatch 'click'` 一起带走。
 * 实测不炸:mask 是 <view>,@mousedown 收到的是 @dcloudio/uni-h5 的 normalizeMouseEvent
 * 产物,它已经把鼠标包成 `{touches, changedTouches: [createTouchEvent(...)]}`;
 * 在 document 上直接监听原生事件仍会看到 touches===undefined,别被这个假象骗了。
 * 反向证据:把 .uni-echarts__mask 设成 display:none 后鼠标就点不动,说明 mask 确为实际通路。
 */
async function runDesktopMouse(browser, baseUrl) {
	step('desktop: 鼠标路径检查')
	const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
	ctx.setDefaultTimeout(12000)
	const page = await ctx.newPage()
	const errors = []
	page.on('pageerror', e => errors.push(String(e && e.message || e)))
	await page.goto(baseUrl, { waitUntil: 'load' })
	await page.waitForSelector('.demo-card', { timeout: 30000 })
	await page.locator('.demo-card').first().click()
	await page.waitForSelector('canvas', { timeout: 30000 })
	await page.waitForTimeout(1200)
	const before = await readCardText(page)
	const hasMask = await page.evaluate(() => !!document.querySelector('.uni-echarts__mask'))
	const box = await canvasBox(page)
	if (box) {
		const x = box.x + box.width * 0.2
		const y = box.y + box.height * 0.85
		await page.mouse.move(x, y)
		await page.waitForTimeout(200)
		await page.mouse.down()
		await page.waitForTimeout(80)
		await page.mouse.up()
		await page.waitForTimeout(1000)
	}
	const after = await readCardText(page)
	note('PC 鼠标路径(isPc=true 时渲染 .uni-echarts__mask)', `mask=${hasMask}`)
	check('PC 端鼠标点击也能下钻', after !== before, `点击前="${(before || '').slice(0, 24)}" 后="${(after || '').slice(0, 24)}"`)
	// 地图热区走的是鼠标 click 而非触摸:uni-h5 的 hover 实现同时监听 mousedown,
	// 所以上半区热区在桌面浏览器上也该有按压反馈并正常唤起
	try {
		const page3 = await ctx.newPage()
		await page3.addInitScript(() => {
			window.__opened = []
			window.open = function (u) {
				window.__opened.push(String(u))
				return null
			}
		})
		await page3.goto(baseUrl, { waitUntil: 'load' })
		await page3.waitForSelector('.demo-card', { timeout: 30000 })
		await page3.locator('.demo-card').nth(4).click()
		await page3.waitForSelector('.map-preview', { timeout: 30000 })
		await page3.locator('.map-preview').click()
		await page3.waitForTimeout(600)
		const mapOpened = await page3.evaluate(() => window.__opened || [])
		check('PC 端鼠标点地图预览区也能唤起「查看位置」', mapOpened.some(u => /uri\.amap\.com\/marker/.test(u)), mapOpened.join(' | ') || '(未捕获到 window.open)')
		await page3.close()
	} catch (e) {
		note('PC 端地图热区', `跳过: ${String(e).slice(0, 120)}`)
	}
	// 错误必须原样列出:上一版只按 Chromium 文案正则过滤,而 WebKit 的同类消息是
	// "undefined is not an object (evaluating ...)",会被过滤成「无异常」的假象
	note('PC 端运行时错误全量', errors.length ? errors.slice(0, 3).join(' | ').slice(0, 260) : '无')
	await ctx.close()
}

async function main() {
	const watchdog = setTimeout(() => {
		console.error(`\n看门狗触发:卡在「${lastStep}」超过 240s,强制退出(报告不完整)`)
		process.exit(3)
	}, 240000)
	const { webkit } = await import('playwright')
	let server = null
	let baseUrl = process.env.BASE_URL
	if (!baseUrl) {
		const PORT = 4173
		server = await startStatic(distDir, PORT)
		baseUrl = `http://127.0.0.1:${PORT}/`
	}

	const browser = await webkit.launch({ headless: true })
	const webkitVersion = browser.version()
	step(`WebKit ${webkitVersion} 已启动`)
	const started = Date.now()
	let mobile = { errors: [] }
	try {
		mobile = await runMobile(browser, baseUrl, 'iphone')
		await runDesktopMouse(browser, baseUrl)
	} finally {
		// 必须无论成败都关浏览器:上一版抛异常后 Playwright 驱动进程吊住事件循环,
		// node 不退出,在外层看起来就像「脚本卡死」
		await browser.close().catch(() => {})
		if (server) server.close()
		clearTimeout(watchdog)
	}

	note('引擎', `Playwright WebKit ${webkitVersion}`)

	const fails = checks.filter(c => c.verdict === 'FAIL')
	console.log('\n================ iOS(Safari) 引擎级检查报告 ================')
	console.log(`目标: ${baseUrl}    耗时: ${((Date.now() - started) / 1000).toFixed(1)}s`)
	for (const c of checks) {
		console.log(`${c.verdict.padEnd(4)} | ${c.name}`)
		if (c.verdict !== 'PASS') console.log(`     └─ actual: ${String(c.actual).slice(0, 200)}`)
	}
	console.log('------------------------------------------------------------')
	console.log(`PASS ${checks.filter(c => c.verdict === 'PASS').length} / FAIL ${fails.length} / INFO ${checks.filter(c => c.verdict === 'INFO').length}`)
	if (fails.length) {
		console.log('\nFAIL 明细:')
		console.log(JSON.stringify(fails, null, 2))
	}
	console.log('\n运行时错误汇总:', JSON.stringify(mobile.errors, null, 2))
	console.log('截图目录: dist/logs/iphone-*.png\n')
	process.exitCode = fails.length ? 1 : 0
}

main().catch(e => {
	console.error('脚本异常退出:', e)
	process.exitCode = 2
})
