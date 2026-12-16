import { execFile } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { ADB, SCREENSHOT_DIR } from './androidEnv'

const execFileAsync = promisify(execFile)

// Một phần tử của cây giao diện native, đọc từ `uiautomator dump`
export interface UiNode {
  text: string
  description: string
  className: string
  left: number
  top: number
  right: number
  bottom: number
  clickable: boolean
}

// Tìm theo chữ hiện ra (text) hoặc accessibilityLabel (content-desc): chuỗi là khớp nguyên văn, RegExp là khớp mẫu
export type Label = string | RegExp

const XML_ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

function decodeXml(value: string): string {
  return value.replace(/&(#\d+|lt|gt|amp|quot|apos);/g, (_, entity: string) =>
    entity.startsWith('#') ? String.fromCharCode(Number(entity.slice(1))) : XML_ENTITIES[entity],
  )
}

function readAttribute(node: string, name: string): string {
  return decodeXml(new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1] ?? '')
}

function parseNodes(xml: string): UiNode[] {
  return [...xml.matchAll(/<node [^>]*>/g)].map(match => {
    const node = match[0]
    const [left, top, right, bottom] = (readAttribute(node, 'bounds').match(/\d+/g) ?? ['0', '0', '0', '0']).map(Number)
    return {
      text: readAttribute(node, 'text'),
      description: readAttribute(node, 'content-desc'),
      className: readAttribute(node, 'class').split('.').pop() ?? '',
      left,
      top,
      right,
      bottom,
      clickable: readAttribute(node, 'clickable') === 'true',
    }
  })
}

function matchesLabel(node: UiNode, label: Label): boolean {
  if (typeof label === 'string') return node.text === label || node.description === label
  return label.test(node.text) || label.test(node.description)
}

const sleep = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds))

// Điều khiển máy Android qua adb: đọc cây giao diện, bấm theo toạ độ, gõ chữ, vuốt, chụp màn hình
export class AndroidDevice {
  constructor(readonly serial: string) {}

  async adb(...args: string[]): Promise<string> {
    const { stdout } = await execFileAsync(ADB, ['-s', this.serial, ...args], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 })
    return stdout
  }

  // Cây giao diện hiện tại. uiautomator lỗi khi màn còn chạy hiệu ứng ("could not get idle state") và để nguyên
  // file của lần trước, nên xoá file trước mỗi lần và chỉ đọc khi lệnh báo đã ghi, kẻo bấm theo màn cũ
  async nodes(): Promise<UiNode[]> {
    const file = '/sdcard/window_dump.xml'
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await this.adb('shell', 'rm', '-f', file)
      const output = await this.adb('shell', 'uiautomator', 'dump', file).catch(() => '')
      if (output.includes('dumped to')) {
        const xml = await this.adb('exec-out', 'cat', file).catch(() => '')
        if (xml.includes('<hierarchy')) return parseNodes(xml)
      }
      await sleep(500)
    }
    throw new Error('Không đọc được cây giao diện (uiautomator dump)')
  }

  // Phần tử khớp nhãn; khi có cả nút và chữ bên trong nút thì ưu tiên phần tử bấm được
  async find(label: Label, options: { index?: number } = {}): Promise<UiNode | undefined> {
    const matches = (await this.nodes()).filter(node => matchesLabel(node, label))
    const clickable = matches.filter(node => node.clickable)
    return (clickable.length > 0 ? clickable : matches)[options.index ?? 0]
  }

  async isVisible(label: Label): Promise<boolean> {
    return (await this.find(label)) !== undefined
  }

  async waitFor(label: Label, options: { timeout?: number; index?: number } = {}): Promise<UiNode> {
    const deadline = Date.now() + (options.timeout ?? 20_000)
    for (;;) {
      const node = await this.find(label, options)
      if (node) return node
      if (Date.now() > deadline) throw new Error(`Không thấy "${String(label)}" trên màn hình`)
      await sleep(700)
    }
  }

  // Chờ một trong các nhãn hiện ra, trả về nhãn thấy trước
  async waitForAny(labels: Label[], timeout = 20_000): Promise<Label> {
    const deadline = Date.now() + timeout
    for (;;) {
      const nodes = await this.nodes()
      const found = labels.find(label => nodes.some(node => matchesLabel(node, label)))
      if (found !== undefined) return found
      if (Date.now() > deadline) throw new Error(`Không thấy nhãn nào trong: ${labels.map(String).join(' | ')}`)
      await sleep(700)
    }
  }

  async tapPoint(x: number, y: number): Promise<void> {
    await this.adb('shell', 'input', 'tap', String(Math.round(x)), String(Math.round(y)))
  }

  // Đọc lại cây trước mỗi lần bấm và chỉ bấm khi phần tử đứng yên qua hai lần đọc:
  // bàn phím, hiệu ứng và danh sách sắp xếp lại khi dữ liệu về làm phần tử đổi chỗ
  async tap(label: Label, options: { timeout?: number; index?: number } = {}): Promise<void> {
    let node = await this.waitFor(label, options)
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await sleep(400)
      const again = await this.waitFor(label, options)
      const isStill =
        again.left === node.left && again.top === node.top && again.right === node.right && again.bottom === node.bottom
      node = again
      if (isStill) break
    }
    // E2E_TAP_LOG=1 in ra mỗi cú bấm để tìm chỗ bấm nhầm khi test hỏng
    if (process.env.E2E_TAP_LOG === '1') {
      process.stdout.write(
        `  tap "${String(label)}" → ${node.className} "${node.description || node.text}" [${node.left},${node.top}]\n`,
      )
    }
    await this.tapPoint((node.left + node.right) / 2, (node.top + node.bottom) / 2)
  }

  // Chạm hai lần liền tay như người dùng sốt ruột: hai lệnh trong một phiên adb, cách nhau chưa tới 0,2 giây
  async doubleTap(label: Label): Promise<void> {
    await this.waitFor(label)
    await sleep(600)
    const node = await this.waitFor(label)
    const point = `${Math.round((node.left + node.right) / 2)} ${Math.round((node.top + node.bottom) / 2)}`
    await this.adb('shell', `input tap ${point}; input tap ${point}`)
  }

  // Chờ nhãn biến mất (bảng đã đóng, màn đã chuyển)
  async waitForGone(label: Label, timeout = 20_000): Promise<void> {
    const deadline = Date.now() + timeout
    while (await this.isVisible(label)) {
      if (Date.now() > deadline) throw new Error(`"${String(label)}" vẫn còn trên màn hình`)
      await sleep(700)
    }
  }

  async isKeyboardShown(): Promise<boolean> {
    return /mInputShown=true/.test(await this.adb('shell', 'dumpsys', 'input_method'))
  }

  // Ẩn bàn phím ảo để nó không che nút bên dưới; chỉ bấm Back khi bàn phím đang mở, kẻo rời màn hình
  async hideKeyboard(): Promise<void> {
    if (await this.isKeyboardShown()) {
      await this.adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
      await sleep(500)
    }
  }

  // Ô đã chứa đúng giá trị chưa: ô trống thì text là chữ gợi ý, ô mật khẩu hiện toàn dấu • nên so độ dài
  private hasValue(node: UiNode, label: Label, value: string): boolean {
    if (/^•+$/.test(node.text)) return node.text.length === value.length
    return node.text === value && !matchesLabel({ ...node, description: '' }, label)
  }

  // Gõ vào ô theo nhãn rồi đọc lại; bàn phím ảo vừa mở đôi khi lặp ký tự đầu nên sai thì xoá và gõ lại.
  // Dấu cách gửi dạng %s theo `input text`
  async typeInto(label: Label, value: string): Promise<void> {
    const escaped = value.replace(/ /g, '%s').replace(/'/g, "'\\''")
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const node = await this.waitFor(label)
      await this.tapPoint((node.left + node.right) / 2, (node.top + node.bottom) / 2)
      for (let wait = 0; wait < 10 && !(await this.isKeyboardShown()); wait += 1) await sleep(300)
      await sleep(500)
      const isPlaceholder = matchesLabel({ ...node, description: '' }, label)
      if (node.text && !isPlaceholder) {
        await this.adb(
          'shell',
          'input',
          'keyevent',
          'KEYCODE_MOVE_END',
          ...Array<string>(node.text.length + 5).fill('KEYCODE_DEL'),
        )
      }
      await this.adb('shell', 'input', 'text', `'${escaped}'`)
      await sleep(500)
      const typed = await this.waitFor(label)
      if (this.hasValue(typed, label, value)) return
    }
    throw new Error(`Gõ "${String(label)}" ba lần vẫn không đúng giá trị`)
  }

  async back(): Promise<void> {
    await this.adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
    await sleep(700)
  }

  async swipeUp(): Promise<void> {
    await this.adb('shell', 'input', 'swipe', '540', '1900', '540', '900', '400')
    await sleep(800)
  }

  // Vuốt lên tới khi thấy phần tử (danh sách dài, nút cuối trang)
  async scrollTo(label: Label, maxSwipes = 6): Promise<UiNode> {
    let previousTop: number | undefined
    for (let swipe = 0; swipe <= maxSwipes; swipe += 1) {
      const node = await this.find(label)
      // Phần tử phải nằm trọn trên màn, không bị thanh tab dưới cùng che
      if (node && node.bottom < 2200 && node.bottom - node.top > 20) return node
      // Đã tới cuối trang (vuốt mà phần tử không dời) trên màn không có thanh tab: phần tử vẫn nằm trọn trên thanh điều hướng
      if (node && node.top === previousTop && node.bottom < 2350) return node
      previousTop = node?.top
      await this.swipeUp()
    }
    throw new Error(`Vuốt ${maxSwipes} lần vẫn không thấy "${String(label)}"`)
  }

  // Cuộn chậm một đoạn ngắn (700 px trong gần 1 giây) không trôi theo đà: dò từng khối của trang không bỏ sót dòng nào
  async scrollStep(): Promise<void> {
    await this.adb('shell', 'input', 'swipe', '540', '1700', '540', '1000', '900')
    await sleep(600)
  }

  // Vuốt xuống (ngón tay kéo từ trên xuống) để về phần trên của danh sách
  async swipeDown(): Promise<void> {
    await this.adb('shell', 'input', 'swipe', '540', '900', '540', '1900', '400')
    await sleep(800)
  }

  // Đưa phần tử vào màn dù nó nằm trên hay dưới chỗ đang xem: vuốt ngược lên đầu trước, chưa thấy thì vuốt xuống dần
  async reveal(label: Label, maxSwipes = 8): Promise<UiNode> {
    for (let swipe = 0; swipe < maxSwipes; swipe += 1) {
      const node = await this.find(label)
      if (node && node.top > 150 && node.bottom < 2200) return node
      if (node && node.bottom >= 2200) break
      await this.swipeDown()
    }
    return this.scrollTo(label, maxSwipes)
  }

  // Ảnh PNG của màn hình, lưu vào test-results/technician-flow/<tên>.png
  async screenshot(name: string): Promise<string> {
    const { stdout } = await execFileAsync(ADB, ['-s', this.serial, 'exec-out', 'screencap', '-p'], {
      encoding: 'buffer',
      maxBuffer: 50 * 1024 * 1024,
    })
    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    const file = join(SCREENSHOT_DIR, `${name}.png`)
    writeFileSync(file, stdout)
    return file
  }

  async focusedWindow(): Promise<string> {
    return /mCurrentFocus=.*$/m.exec(await this.adb('shell', 'dumpsys', 'window'))?.[0] ?? ''
  }

  // Máy ảo để nghỉ một lúc thì tắt màn và khoá: app mở dưới màn khoá không lấy được focus. Bật màn, bỏ màn khoá (máy ảo không
  // đặt mật khẩu) rồi về màn chính trước khi mở app
  async unlockScreen(): Promise<void> {
    await this.adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP')
    await this.adb('shell', 'wm', 'dismiss-keyguard')
    await sleep(800)
    if (/NotificationShade|Keyguard/.test(await this.focusedWindow())) {
      await this.adb('shell', 'input', 'keyevent', 'KEYCODE_MENU')
      await sleep(800)
    }
  }

  // Mở lại app trong Expo Go từ Metro của e2e. Mở ngay sau force-stop đôi khi bị Android đóng lại
  // cùng task cũ, nên chờ một nhịp rồi mở, và mở lại nếu Expo Go không đứng ở màn hình trước
  async launchExpoApp(packageName: string, url: string): Promise<void> {
    await this.unlockScreen()
    await this.adb('shell', 'am', 'force-stop', packageName)
    await sleep(1_500)
    for (let attempt = 0; attempt < 3; attempt += 1) {
      // Màn có thể tắt lại giữa các lần thử khi máy ảo vừa nghỉ lâu
      if (attempt > 0) await this.unlockScreen()
      await this.adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url, packageName)
      await sleep(5_000)
      if ((await this.focusedWindow()).includes(packageName)) return
    }
    throw new Error(`Không mở được ${url} trong ${packageName}`)
  }
}

// Máy ảo đang chạy có tên AVD cần dùng
export async function connectAndroidDevice(avdName: string): Promise<AndroidDevice> {
  const { stdout } = await execFileAsync(ADB, ['devices'], { encoding: 'utf8' })
  const serials = stdout
    .split(/\r?\n/)
    .map(line => /^(\S+)\s+device$/.exec(line)?.[1])
    .filter((serial): serial is string => Boolean(serial))
  for (const serial of serials) {
    const { stdout: name } = await execFileAsync(ADB, ['-s', serial, 'emu', 'avd', 'name'], { encoding: 'utf8' }).catch(() => ({
      stdout: '',
    }))
    if (name.split(/\r?\n/)[0].trim() === avdName) return new AndroidDevice(serial)
  }
  throw new Error(`Không thấy máy ảo ${avdName} trong adb devices (đang có: ${serials.join(', ') || 'không có'})`)
}
