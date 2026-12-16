const mineflayer = require('mineflayer')
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder')
const readline = require('readline')

// ================== CẤU HÌNH ==================
const config = {
  host: 'luckyvn.com',
  port: 25565,
  version: '1.21.4',            // false = tự dò
  auth: 'offline',
  owner: 'KokkoYume',           // chỉ nhận lệnh từ tên này
  loginPassword: '13112007',    // mật khẩu mặc định cho mọi bot
  reconnectDelay: 1000,
  joinGap: 1000,               // bot sau vào cách bot trước bao nhiêu ms (0 = vào cùng lúc)
  debug: false,                 // true = in toàn bộ chat của server ([SV]) để debug

  // ----- Tự động tham gia sự kiện NOEL -----
  noelAuto: true,               // true = thấy thông báo "/noel join" thì tự gõ
  noelCooldown: 30000,          // ms, chống gõ lặp lại nhiều lần cho cùng 1 thông báo
  noelDelayMin: 500,            // mỗi bot trễ ngẫu nhiên từ min...
  noelDelayMax: 3000,           // ...đến max ms để không spam cùng lúc

  // Danh sách bot. Mỗi bot có thể có password / autoJoin riêng (không bắt buộc).
  accounts: [
    { username: 'KokkoYume_1' },
    { username: 'KokkoYume_2' },
    { username: 'KokkoYume_3' },
    { username: 'KokkoYume_4' },
    { username: 'KokkoYume_5' },
    { username: 'KokkoYume_6' },
    { username: 'KokkoYume_7' },
    { username: 'KokkoYume_8' },
    { username: 'KokkoYume_9' },
    { username: 'KokkoYume_10' },
    //{ username: 'KokkoYume_11' },
    //{ username: 'KokkoYume_12' },
   // { username: 'KokkoYume_13' },
    //{ username: 'KokkoYume_14' },
    //{ username: 'KokkoYume_15' },
    //{ username: 'KokkoYume_16' },
    //{ username: 'KokkoYume_17' },
   // { username: 'KokkoYume_18' },
    //{ username: 'KokkoYume_19' },
    //{ username: 'KokkoYume_20' },
    //{ username: 'KokkoYume_21' },
    //{ username: 'KokkoYume_22' },
    //{ username: 'KokkoYume_23' },
    //{ username: 'KokkoYume_24' },
    //{ username: 'KokkoYume_25' },
    //{ username: 'KokkoYume_26' },
    //{ username: 'KokkoYume_27' },
    //{ username: 'KokkoYume_28' },
    //{ username: 'KokkoYume_29' },
    //{ username: 'KokkoYume_30' },
    //{ username: 'KokkoYume_31' },
    //{ username: 'KokkoYume_32' },
    //{ username: 'KokkoYume_33' },
    //{ username: 'KokkoYume_34' },
    //{ username: 'KokkoYume_35' },
    //{ username: 'KokkoYume_36' },
    //{ username: 'KokkoYume_37' },
    //{ username: 'KokkoYume_38' },
    //{ username: 'KokkoYume_39' },
    //{ username: 'KokkoYume_40' },
    //{ username: 'KokkoYume_41' },
    //{ username: 'KokkoYume_42' },
    //{ username: 'KokkoYume_43' },
    //{ username: 'KokkoYume_44' },
    //{ username: 'KokkoYume_45' },
    //{ username: 'KokkoYume_46' },
    //{ username: 'KokkoYume_47' },
    //{ username: 'KokkoYume_48' },
    //{ username: 'KokkoYume_49' },
    //{ username: 'KokkoYume_50' },
  ],

  // Chuỗi bước mặc định sau khi vào server (cách nhau 3 giây)
  autoJoin: [
    '/survival',
    'click 22',                 // ô đếm từ 0: ô thứ 23 tính từ 1 = 22
//    'wait 1000',
//    '/warp bequan',
//    'walk forward 7',
  ]
}
// ==============================================

const STEP_CMDS = ['say', 'use', 'click', 'close', 'jump', 'wait', 'walk', 'turn']
const WALK_SPEED = 4.317
const DIR = {
  forward: 'forward', tien: 'forward', toi: 'forward',
  back: 'back', lui: 'back',
  left: 'left', trai: 'left',
  right: 'right', phai: 'right'
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const bots = []   // tất cả bot đang quản lý

// ============================================================
//  Mỗi bot = 1 đối tượng riêng, có trạng thái riêng
// ============================================================
class Bot {
  constructor(acc, index) {
    this.acc = acc
    this.index = index
    this.name = acc.username
    this.password = acc.password || config.loginPassword
    this.autoJoin = acc.autoJoin || config.autoJoin
    this.bot = null
    this.retry = 0
    this.stopped = false
    this.following = false
    this.seqToken = 0
    this.afkTimer = null
    this.chatQueue = []
    this.chatBusy = false
    this.nextDelay = null        // thời gian chờ vào lại do lệnh !rejoin đặt (ms)
    this.lastNoel = 0            // lần cuối tự gõ /noel join (chống lặp)
  }

  log(...a) { console.log(`[${this.name}]`, ...a) }

  // Lệnh có nhắm tới bot này không? target: 'all' | tên | số thứ tự (1,2,3...)
  matches(target) {
    const t = String(target).toLowerCase()
    return t === 'all' || t === this.name.toLowerCase() || t === String(this.index + 1)
  }

  // ---------- Chat có hàng đợi ----------
  async flushChat() {
    if (this.chatBusy) return
    this.chatBusy = true
    while (this.chatQueue.length && this.bot && this.bot.entity) {
      this.bot.chat(this.chatQueue.shift())
      await sleep(1200)
    }
    this.chatBusy = false
  }
  say(text) {
    if (!this.bot || !this.bot.entity) return this.log('[!] Chưa vào server, bỏ qua:', text)
    for (let i = 0; i < text.length; i += 250) this.chatQueue.push(text.slice(i, i + 250))
    this.flushChat()
  }

  // ---------- GUI / hotbar ----------
  waitWindow(ms = 5000) {
    return new Promise((resolve) => {
      const b = this.bot
      if (!b) return resolve(null)
      const h = (w) => { clearTimeout(t); resolve(w) }
      const t = setTimeout(() => { b.removeListener('windowOpen', h); resolve(null) }, ms)
      b.once('windowOpen', h)
    })
  }
  async useHotbar(n) {
    this.bot.setQuickBarSlot(n - 1)
    await sleep(300)
    this.bot.activateItem()
  }
  async clickSlot(slot) {
    if (isNaN(slot)) return this.log('[!] Số ô không hợp lệ')
    if (!this.bot) return
    let win = this.bot.currentWindow
    if (!win) {
      this.log('[*] Đang chờ menu mở...')
      win = await this.waitWindow(10000)
    }
    if (!win) return this.log('[!] Hết 10s mà menu vẫn không mở')
    await sleep(800)
    if (!this.bot) return
    const item = win.slots[slot]
    if (!item) this.log(`[!] Ô ${slot} đang trống, vẫn thử bấm`)
    else this.log(`[*] Bấm ô ${slot}: ${item.displayName} (${item.name})`)
    try {
      await this.bot.clickWindow(slot, 0, 0)
      this.log(`[+] Đã bấm ô ${slot}`)
    } catch (e) { this.log('[!] Lỗi khi bấm ô:', e.message) }
  }
  listWindow(win) {
    this.log(`[GUI] Menu ${win.title ? JSON.stringify(win.title) : ''}`)
    win.slots.forEach((it, i) => {
      if (it && i < win.inventoryStart) this.log(`   ô ${i}: ${it.displayName} (${it.name})`)
    })
  }
  listHotbar() {
    this.log('[Hotbar]')
    for (let i = 0; i < 9; i++) {
      const it = this.bot.inventory.slots[36 + i]
      if (it) this.log(`   số ${i + 1}: ${it.displayName} (${it.name})`)
    }
  }

  // ---------- Di chuyển ----------
  stopMoving() {
    if (!this.bot) return
    ;['forward', 'back', 'left', 'right', 'sprint'].forEach((s) => this.bot.setControlState(s, false))
  }
  async walk(arg) {
    const parts = arg.split(/\s+/).filter(Boolean)
    const num = parts.find((p) => /^\d+(\.\d+)?$/.test(p))
    const word = parts.find((p) => !/^\d+(\.\d+)?$/.test(p))
    const dir = DIR[(word || 'forward').toLowerCase()]
    if (!dir) return this.log('[!] Hướng không hợp lệ (forward/back/left/right hoặc tien/lui/trai/phai)')
    const steps = Math.min(Math.max(parseFloat(num) || 1, 0.5), 200)
    this.stopMoving()
    this.bot.setControlState(dir, true)
    await sleep((steps / WALK_SPEED) * 1000)
    if (this.bot) this.bot.setControlState(dir, false)
    this.log(`[+] Đã đi ${dir} ~${steps} bước`)
  }
  async turn(where) {
    const y = this.bot.entity.yaw
    const map = {
      left: y + Math.PI / 2, trai: y + Math.PI / 2,
      right: y - Math.PI / 2, phai: y - Math.PI / 2,
      back: y + Math.PI, sau: y + Math.PI,
      north: 0, bac: 0,
      west: Math.PI / 2, tay: Math.PI / 2,
      south: Math.PI, nam: Math.PI,
      east: -Math.PI / 2, dong: -Math.PI / 2
    }
    const yaw = map[(where || '').toLowerCase()]
    if (yaw === undefined) return this.log('[!] Hướng quay không hợp lệ')
    await this.bot.look(yaw, 0, true)
    this.log(`[+] Đã quay ${where}`)
  }

  // ---------- Chạy bước / chuỗi bước ----------
  async runStep(s) {
    s = String(s).trim()
    if (!s || !this.bot) return
    if (s.startsWith('/')) return this.say(s)
    const [cmd, ...rest] = s.split(' ')
    const arg = rest.join(' ')
    switch (cmd.toLowerCase()) {
      case 'say': return this.say(arg)
      case 'wait': return sleep(parseInt(arg) || 1000)
      case 'walk': return this.walk(arg)
      case 'turn': return this.turn(arg)
      case 'use': { const w = this.waitWindow(3000); await this.useHotbar(parseInt(arg) || 1); await w; return }
      case 'click': return this.clickSlot(parseInt(arg))
      case 'close': return this.bot.currentWindow && this.bot.closeWindow(this.bot.currentWindow)
      case 'jump':
        this.bot.setControlState('jump', true)
        return sleep(300).then(() => this.bot && this.bot.setControlState('jump', false))
      default: return this.say(s)
    }
  }
  async runSeq(steps, token, gap) {
    for (let i = 0; i < steps.length; i++) {
      if (token !== this.seqToken || !this.bot) return
      if (i > 0 && gap) await sleep(gap)
      if (token !== this.seqToken || !this.bot) return
      try {
        this.log(`[>] Bước ${i + 1}/${steps.length}: ${steps[i]}`)
        await this.runStep(steps[i])
      } catch (e) { this.log(`[!] Lỗi ở bước "${steps[i]}":`, e.message) }
    }
  }

  // ---------- Follow ----------
  startFollow() {
    const p = this.bot.players[config.owner]
    const target = p && p.entity
    if (!target) return this.log('[!] Không thấy owner (phải đứng gần bot)')
    this.following = true
    this.bot.pathfinder.setGoal(new goals.GoalFollow(target, 2), true)
    this.log('[+] Đang đi theo owner')
  }
  stopFollow() {
    this.following = false
    if (this.bot && this.bot.pathfinder) this.bot.pathfinder.setGoal(null)
  }

  // ---------- Tự động tham gia sự kiện NOEL ----------
  // Thông báo mẫu: "NOEL xxx KHAI MỞ TUYẾT PHONG (CÒN 60s) — /noel join ĐỒNG HÀNH (+5% ...)!"
  async autoNoel(b, text) {
    const now = Date.now()
    if (now - this.lastNoel < config.noelCooldown) return
    if (this.bot !== b || !b.entity) return
    this.lastNoel = now
    const wait = config.noelDelayMin + Math.random() * (config.noelDelayMax - config.noelDelayMin)
    await sleep(wait)
    if (this.bot !== b || !b.entity) return
    this.log('[NOEL] Thấy thông báo -> /noel join')
    this.say('/noel join')
  }

  // ---------- Xử lý lệnh của owner ----------
  // fromChat = true: tin chat công khai (chỉ nhận lệnh bắt đầu bằng "!")
  async handle(message, fromChat = false) {
    if (!this.bot || !this.bot.entity) return this.log('[!] Chưa vào server')
    const msg = message.trim()
    if (!msg) return

    if (!msg.startsWith('!')) {
      if (fromChat) return
      return this.runStep(msg.startsWith('/') ? msg : `say ${msg}`)
    }

    const [cmd, ...rest] = msg.slice(1).split(' ')
    const arg = rest.join(' ').trim()
    const c = cmd.toLowerCase()

    if (STEP_CMDS.includes(c)) return this.runStep(`${c} ${arg}`.trim())

    switch (c) {
      case 'pos': {
        const p = this.bot.entity.position
        return this.say(`Toa do: ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`)
      }
      case 'hp': return this.say(`Mau: ${this.bot.health} | Doi: ${this.bot.food}`)
      case 'hotbar': return this.listHotbar()
      case 'gui': return this.bot.currentWindow ? this.listWindow(this.bot.currentWindow) : this.log('[!] Chưa có menu nào mở')
      case 'do': { // !do /survival ; click 22 ; wait 3000 ; say xong
        const steps = arg.split(';').map((s) => s.trim()).filter(Boolean)
        return this.runSeq(steps, ++this.seqToken, 1500)
      }
      case 'join': // chạy lại chuỗi autoJoin
        return this.runSeq(this.autoJoin, ++this.seqToken, 3000)
      case 'follow': return this.startFollow()
      case 'unfollow': this.stopFollow(); return this.log('[+] Đã dừng đi theo')
      case 'stop':
        this.seqToken++
        this.stopFollow()
        this.stopMoving()
        return this.log('[+] Đã dừng')
      case 'noel': { // !noel on | !noel off | !noel (chạy /noel join ngay)
        const a = arg.toLowerCase()
        if (a === 'on') { config.noelAuto = true; return this.log('[+] Bật tự động /noel join') }
        if (a === 'off') { config.noelAuto = false; return this.log('[+] Tắt tự động /noel join') }
        return this.say('/noel join')
      }
      case 'rejoin':
      case 'rc': { // !rejoin | !rejoin 60 (out 60 giây rồi vào lại)
        const sec = parseInt(arg)
        this.nextDelay = (sec > 0 ? sec : 15) * 1000
        this.log(`[*] Thoát, vào lại sau ${this.nextDelay / 1000}s`)
        return this.bot.quit()
      }
      case 'quit':
        this.stopped = true
        this.say('Tam biet!')
        return setTimeout(() => { if (this.bot) this.bot.quit() }, 1500)
      case 'help':
        return this.say('!say !walk !turn !use !click !wait !jump !do !join !noel !follow !unfollow !stop !rejoin !quit')
      default: return this.say('Lenh khong ton tai. Go !help')
    }
  }

  startAntiAfk() {
    clearInterval(this.afkTimer)
    this.afkTimer = setInterval(() => {
      const b = this.bot
      if (!b || !b.entity || b.currentWindow || this.following) return
      b.look(Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.5, false)
      b.setControlState('jump', true)
      setTimeout(() => this.bot && this.bot.setControlState('jump', false), 250)
    }, 30000)
  }

  scheduleReconnect(reason) {
    clearInterval(this.afkTimer)
    this.bot = null
    this.following = false
    this.chatQueue.length = 0
    this.seqToken++
    if (this.stopped) {
      const i = bots.indexOf(this)
      if (i >= 0) bots.splice(i, 1)
      this.log('[*] Đã thoát hẳn')
      if (!bots.length) process.exit(0)
      return
    }
    this.retry++
    let delay
    if (this.nextDelay != null) {
      delay = this.nextDelay          // do !rejoin đặt
      this.nextDelay = null
      this.retry = 0                  // out chủ động, không tính là lỗi
    } else {
      delay = Math.min(config.reconnectDelay * this.retry, 120000) + Math.random() * 3000
    }
    this.log(`[!] Mất kết nối (${reason}). Kết nối lại sau ${(delay / 1000).toFixed(0)}s...`)
    setTimeout(() => this.connect(), delay)
  }

  connect() {
    this.log(`[*] Đang kết nối ${config.host}:${config.port}`)
    const b = mineflayer.createBot({
      host: config.host,
      port: config.port,
      username: this.name,
      version: config.version,
      auth: config.auth,
      checkTimeoutInterval: 90000,
      hideErrors: true
    })
    b.loadPlugin(pathfinder)
    this.bot = b
    let ended = false
    let loggedIn = false

    b.on('messagestr', async (text) => {
      if (config.debug && text.trim()) this.log('[SV]', text)

      // Tự động /noel join khi server thông báo sự kiện
      // (đặt TRƯỚC đoạn login, vì đoạn login sẽ return khi đã đăng nhập)
      if (config.noelAuto && /\/noel\s+join/i.test(text) && /noel/i.test(text)) {
        this.autoNoel(b, text)
        return
      }

      if (loggedIn || !this.password) return
      const t = text.toLowerCase()
      if (t.includes('/register') || t.includes('đăng ký')) {
        loggedIn = true
        await sleep(1000)
        if (this.bot === b) b.chat(`/register ${this.password} ${this.password}`)
      } else if (t.includes('/login') || t.includes('đăng nhập')) {
        loggedIn = true
        await sleep(1000)
        if (this.bot === b) b.chat(`/login ${this.password}`)
      }
    })

    b.once('spawn', async () => {
      this.retry = 0
      b.pathfinder.setMovements(new Movements(b))
      this.log('[+] Đã vào server!')
      this.startAntiAfk()
      await sleep(5000)
      if (this.bot !== b) return
      this.runSeq(this.autoJoin, ++this.seqToken, 3000).catch((e) => this.log('[!] Lỗi autoJoin:', e.message))
    })

    b.on('windowOpen', (win) => this.listWindow(win))

    // Whisper tới bot nào thì chỉ bot đó nghe -> điều khiển riêng từng bot
    b.on('whisper', (u, m) => { if (u === config.owner) this.handle(m) })

    // Chat công khai: "!lệnh" -> TẤT CẢ bot làm | "@tên !lệnh" hoặc "@số !lệnh" -> chỉ bot đó
    b.on('chat', (u, m) => {
      if (u !== config.owner) return
      const { target, text } = parseTarget(m)
      if (this.matches(target) && text.startsWith('!')) this.handle(text, true)
    })

    b.on('kicked', (r) => this.log('[!] Bị kick:', JSON.stringify(r)))
    b.on('error', (e) => this.log('[!] Lỗi:', e.message))
    b.on('end', (reason) => { if (!ended) { ended = true; this.scheduleReconnect(reason) } })
  }
}

// "@2 !walk 5" -> { target: '2', text: '!walk 5' } ; không có @ -> target 'all'
function parseTarget(msg) {
  const m = String(msg).trim().match(/^@(\S+)\s+([\s\S]*)$/)
  return m ? { target: m[1], text: m[2] } : { target: 'all', text: String(msg).trim() }
}

// ============================================================
//  Khởi động: các bot vào lần lượt, cách nhau joinGap
// ============================================================
config.accounts.forEach((acc, i) => {
  const inst = new Bot(acc, i)
  bots.push(inst)
  setTimeout(() => inst.connect(), i * config.joinGap)
})

// Gõ ở terminal:
//   !walk forward 5         -> tất cả bot
//   @2 !walk forward 5      -> chỉ bot số 2
//   @KokkoYume_1 xin chao   -> chỉ bot đó nói "xin chao"
//   /spawn                  -> tất cả bot chạy lệnh /spawn
//   @24 !rejoin 60          -> bot 24 out 60 giây rồi vào lại
//   !noel off / !noel on    -> tắt / bật tự động /noel join
//   !noel                   -> tất cả bot gõ /noel join ngay
const rl = readline.createInterface({ input: process.stdin })
rl.on('line', (line) => {
  const { target, text } = parseTarget(line)
  bots.filter((b) => b.matches(target)).forEach((b) => b.handle(text))
})

process.on('uncaughtException', (e) => console.log('[!] uncaught:', e.message))
process.on('unhandledRejection', (e) => console.log('[!] unhandled:', e && e.message))