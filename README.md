# baka-zan

Bilibili 直播间点赞数实时监听 + 音频联动工具。点赞数增加时播放 WAV 音效，适合直播互动场景。

[![License](https://img.shields.io/github/license/Chun-QiuCC/baka-zan?style=flat&label=license)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Chun-QiuCC/baka-zan?style=flat&label=release)](https://github.com/Chun-QiuCC/baka-zan/releases)

## 特性

- 监听 Bilibili 直播间实时点赞数
- 点赞增加时播放自定义 WAV 音效
- 两种播放模式：单次 / 连击（支持间隔调节）
- Combo 阈值触发特殊音效
- 音量控制（0-100）
- 扫码登录，无需手动获取 Cookie
- 打包为独立 EXE，无需安装 Node.js

## 快速开始（EXE）

从 [Releases](https://github.com/Chun-QiuCC/baka-zan/releases) 下载 `login.exe` 和 `zan.exe`，放到同一目录，准备一个 `.wav` 音频文件和 `config.json`：

```powershell
login.exe      # 扫码登录（首次使用，生成 .bili-cookie）
zan.exe        # 启动监听
```

## 快速开始（源码）

```bash
git clone https://github.com/Chun-QiuCC/baka-zan.git
cd baka-zan
npm install
node login.mjs           # 扫码登录
node zan.mjs             # 启动监听
```

## 配置

编辑 `config.json`：

```json
{
  "roomId": 7163508,
  "audioFile": "./zan.wav",
  "maxPlays": 10,
  "mode": "multi",
  "interval": 200,
  "volume": 100,
  "comboThreshold": 0,
  "comboAudioFile": "./combo.wav"
}
```

| 字段 | 说明 | 默认值 |
|------|------|--------|
| `roomId` | 直播间号 | - |
| `audioFile` | 音频文件路径 | `./zan.wav` |
| `maxPlays` | 单次最多播放次数 | `10` |
| `mode` | `single` 或 `multi` | `single` |
| `interval` | 播放间隔（毫秒） | `0` |
| `volume` | 音量 0-100 | `100` |
| `comboThreshold` | Combo 触发阈值，0=关闭 | `0` |
| `comboAudioFile` | Combo 音效路径 | - |

## 播放模式

| 模式 | 行为 |
|------|------|
| `single` | 每次 Δ>0 播放 1 次，可并发 |
| `multi` | Δ=n 播放 n 次（间隔 `interval`ms，上限 `maxPlays`） |
| combo | Δ≥`comboThreshold` 时播放 combo 音效（仅 1 次） |

## 环境变量（可选）

| 变量 | 说明 |
|------|------|
| `BILI_ROOM_ID` | 覆盖 `config.json` 中的房间号 |
| `BILI_COOKIE` | 手动指定 Cookie（优先于 `.bili-cookie`） |

## 构建

```bash
npm install --include=dev
node build.mjs              # 构建 exe
node build.mjs --watch      # 监听变化自动构建
```

> 使用 Node.js SEA 打包，产物约 67MB，调用 Windows 内置 WMPlayer 播放音频，无需额外依赖。

## 许可

MIT
