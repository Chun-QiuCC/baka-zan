import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { BiliLive, getRoomId, getLoginedUid } from 'bili-live-listener'

const ROOT_DIR = process.cwd()
const CONFIG_FILE = path.join(ROOT_DIR, 'config.json')
const COOKIE_FILE = path.join(ROOT_DIR, '.bili-cookie')

// ========== 加载配置 ==========

let config = {}
if (fs.existsSync(CONFIG_FILE)) {
  config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'))
}

const ROOM_ID = process.env.BILI_ROOM_ID || config.roomId
const KEY = process.env.BILI_KEY
const UID = process.env.BILI_UID
const PLAY_MODE = config.mode || 'single'
const AUDIO_FILE = config.audioFile
  ? path.resolve(ROOT_DIR, config.audioFile)
  : path.join(ROOT_DIR, 'zan.wav')
const MAX_PLAYS = config.maxPlays ?? 10
const INTERVAL = config.interval ?? 0
const VOLUME = config.volume ?? 100
const COMBO_THRESHOLD = config.comboThreshold || 0
const COMBO_AUDIO_FILE = config.comboAudioFile
  ? path.resolve(ROOT_DIR, config.comboAudioFile)
  : null

let COOKIE = process.env.BILI_COOKIE
if (!COOKIE && fs.existsSync(COOKIE_FILE)) {
  COOKIE = fs.readFileSync(COOKIE_FILE, 'utf-8').trim()
}

if (!ROOM_ID) {
  console.error('请设置 config.json 中的 roomId 或环境变量 BILI_ROOM_ID')
  process.exit(1)
}

if (!COOKIE && (!KEY || !UID)) {
  console.error('请设置 BILI_COOKIE 环境变量，或运行 node login.mjs 扫码登录')
  process.exit(1)
}

// ========== 音频播放 (WMPlayer.OCX via wscript) ==========

const playerVbs = path.join(os.tmpdir(), 'zan-player.vbs')
fs.writeFileSync(
  playerVbs,
  `Set o=CreateObject("WMPlayer.OCX"):o.settings.volume=CInt(WScript.Arguments(0)):o.URL=WScript.Arguments(1):Do While o.playState<>1:WScript.Sleep 100:Loop`
)

function playAsync(vol, filePath) {
  if (!fs.existsSync(filePath)) return
  spawn('wscript', ['//B', playerVbs, String(vol), filePath], {
    detached: true,
    stdio: 'ignore',
  }).unref()
}

function playSync(vol, filePath) {
  return new Promise((resolve) => {
    if (!fs.existsSync(filePath)) return resolve()
    const p = spawn('wscript', ['//B', playerVbs, String(vol), filePath], {
      stdio: 'ignore',
    })
    p.on('exit', resolve)
  })
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function playSequence(filePath, times) {
  const ext = path.extname(filePath).toLowerCase()
  if (ext !== '.wav') {
    console.log(`  不支持格式: ${ext}（仅支持 .wav）`)
    return
  }
  if (PLAY_MODE === 'single') {
    playAsync(VOLUME, filePath)
  } else {
    const capped = Math.min(times, MAX_PLAYS)
    for (let i = 0; i < capped; i++) {
      playAsync(VOLUME, filePath)
      if (INTERVAL > 0 && i < capped - 1) {
        await sleep(INTERVAL)
      }
    }
  }
}

function triggerAudio(delta) {
  if (COMBO_THRESHOLD > 0 && COMBO_AUDIO_FILE && delta >= COMBO_THRESHOLD) {
    playSequence(COMBO_AUDIO_FILE, 1)
  } else {
    playSequence(AUDIO_FILE, delta)
  }
}

// 退出时清理 VBS
process.on('exit', () => {
  try { fs.unlinkSync(playerVbs) } catch {}
})

// ========== 主逻辑 ==========

async function main() {
  const { longRoomId, shortRoomId } = await getRoomId(Number(ROOM_ID))
  console.log(`直播间: ${shortRoomId ? `${shortRoomId} (长号: ${longRoomId})` : longRoomId}`)

  let key, uid

  if (COOKIE) {
    console.log('通过 Cookie 获取认证信息...')
    const confRes = await fetch(
      `https://api.live.bilibili.com/room/v1/Danmu/getConf?room_id=${longRoomId}&platform=web`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Referer': 'https://live.bilibili.com/',
          'Cookie': COOKIE,
        },
      }
    )
    const confData = await confRes.json()
    if (!confData.data?.token) {
      console.error('获取直播间 token 失败:', confData.message || confData)
      process.exit(1)
    }
    key = confData.data.token
    uid = await getLoginedUid(COOKIE)
  } else {
    key = KEY
    uid = Number(UID)
  }

  const biliLive = new BiliLive(longRoomId, { key, uid })

  biliLive.onOpen(() => {
    console.log(`[${time()}] 连接已建立`)
  })

  biliLive.onLive(() => {
    console.log(`[${time()}] 已进入房间，开始监听点赞数变动...`)
  })

  let prevCount = null

  biliLive.onLikeCountUpdate(({ data }) => {
    const cur = data.num
    const delta = prevCount !== null ? cur - prevCount : 0
    prevCount = cur

    const deltaStr = delta > 0 ? ` (+${delta.toLocaleString()})` : ''
    console.log(`[${time()}] 点赞数: ${cur.toLocaleString()}${deltaStr}`)

    if (delta > 0) {
      triggerAudio(delta)
    }
  })

  biliLive.onHeartbeat(() => {
    // 心跳约30s一次，不输出以保持日志整洁
  })

  biliLive.onError((err) => {
    console.error(`[${time()}] 连接错误:`, err)
  })

  biliLive.onClose(() => {
    console.log(`[${time()}] 连接已关闭`)
    process.exit(0)
  })

  process.on('SIGINT', () => {
    console.log('\n正在断开连接...')
    biliLive.close()
  })
}

function time() {
  return new Date().toLocaleString('zh-CN', { hour12: false })
}

main().catch((err) => {
  console.error('启动失败:', err)
  process.exit(1)
})
