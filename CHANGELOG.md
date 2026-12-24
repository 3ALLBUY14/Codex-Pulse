# Codex Pulse 更新记录

## [1.0.1] - 2026-12-24

### Codex Pulse V1.0.1 · 壁纸轮播与任务进度

- 本地暗房最多保存 21 个图片或视频，支持勾选轮播、长按排序、顺序循环和随机播放。下一段视频首帧就绪后再叠化，开启「减少动态效果」时也保留短过渡。
- 切换配色默认保留壁纸。输入框和右侧浮窗可分别调节不透明度和背景模糊。
- 执行轨和工具统计显示具体操作与耗时。侧栏用蓝点提示未读回复，用绿勾提示刚完成的任务。

![黑曜石墨与液态水银背景下的工作区](docs/showcase/workspace.png)

*图中数据均为示例。*

### 启动与更新

已安装 V1.0.0 的用户可在「概览 → 实时与体检」点击「检查更新」，按提示升级。

插件版启动更快，点提问通知可回到当前窗口。
官方 Codex 更新后，Pulse 会尝试自动连接。需要重启时，保存工作后点「重启并恢复 Pulse」即可。
已开普通版时，可以在一个窗口完成重启。
悬停排版卡片的小窗图标，直接预览右栏和底栏。
星台每天检查一次新版。下载前可按 Esc 取消，新版连接失败时会尝试回退。

### 多任务进度

| 收起分组看光点 | 展开找运行中的对话 |
| :---: | :---: |
| ![收起分组看光点](docs/showcase/group.gif) | ![展开找运行中的对话](docs/showcase/ring.gif) |

任务球显示当前状态，执行轨列出步骤和用时。光点与圆环能调强弱，任务球可单独隐藏。

![任务球的六种状态](docs/showcase/phases.gif)

### 额度与趋势

点底栏看明细，按 `Alt + B` 切成悬浮条。

![底栏示例，距下次重置 3 小时，上下文已用 46%，额度剩余 82%](docs/showcase/usage-guide.png)

<details>
<summary>低额度提醒与全年回顾</summary>

| 提前提醒额度不足 | 回顾近一年活动 |
| :---: | :---: |
| ![提前提醒额度不足](docs/showcase/warning.png) | ![回顾近一年活动](docs/showcase/year.png) |

右栏和底栏可以分别排序、隐藏指标。社区重置预测默认关闭，开启后联网，仅供参考。

</details>

### 复用提示词，接续长对话

- `/g` 选追问方式，`Alt + J` 调出项目词库。
- `Alt + F` 搜旧对话。选中文字可引用或转到侧聊。
- `Alt + Enter` 暂存下一条任务。`Alt + P` 打开星台。

<details>
<summary>追问、词库与历史搜索</summary>

| 先问清需求 | 复用项目提示词 |
| :---: | :---: |
| ![先问清需求](docs/showcase/clarify.png) | ![复用项目提示词](docs/showcase/quick-prompts.png) |

| 搜索旧对话 | 查看上下文占用 |
| :---: | :---: |
| ![搜索旧对话](docs/showcase/history.png) | ![查看上下文占用](docs/showcase/liquid.gif) |

</details>

![换对话用一键交接复制摘要，留在原对话可填入 /compact 或按 Alt + K，检查后发送](docs/showcase/handover-guide.png)

### 查看改动，粘贴截图

点分支名查看增删，选单个文件交给 Codex 审阅。微信截图支持右键粘贴，图片可直接另存。

| ① 选文件 | ② 看差异，发起审阅 |
| :---: | :---: |
| ![① 选文件](docs/showcase/git-files.png) | ![② 看差异，发起审阅](docs/showcase/git-compare.png) |

### 主题、壁纸和像素伙伴

10 套配色、8 款动态场景、8 款静态微光，也能用自己的图片或视频。窗口完全遮挡时自动暂停。

在「定制 → 壁纸暗房 → 本地暗房」勾选至少两张卡片，长按缩略图拖动排序，再点「开始轮播」。图片默认停留 30 秒，视频播完切换。每张壁纸分别记住显示方式、模糊、压暗和画布遮罩。

| 本地壁纸轮播 | 只换主题，保留背景 |
| :---: | :---: |
| ![勾选壁纸并随机播放](docs/showcase/wallpaper.png) | ![切换主题时同步更换背景默认关闭](docs/showcase/themes.png) |

| 黑曜石墨 × 液态水银 | 陶瓷暖纸 × 流彩珠母 |
| :---: | :---: |
| ![黑曜石墨 × 液态水银](docs/showcase/galaxy.png) | ![陶瓷暖纸 × 流彩珠母](docs/showcase/silk.png) |

从四只伙伴中挑一两只，换装、漫步，陪你专注 25 分钟。

![黑曜猫与小柴犬在输入框边漫步](docs/showcase/companions-walk.gif)

### 安装

Windows 10 / 11（x64） · Microsoft Store 版 Codex · [Node.js](https://nodejs.org/) 22 或以上

1. 完整解压 `Codex-Pulse-v1.0.1-win-x64.zip`，双击 `一键安装并启动.cmd`。
2. 进度到 100% 后，从桌面打开 **Codex (Pulse 插件版)**。

> **火绒等安全管家拦截快捷方式？** 核对来源和路径后，仅允许本次创建快捷方式。卡在 90% 时重新运行安装脚本。只缺图标时，右键托盘里的 Pulse，选「创建桌面快捷方式」。

更多操作见随包 README。社区独立开发，与 OpenAI 无隶属关系。

## [1.0.0] - 2026-12-23

### Codex Pulse V1 正式版

- 在右栏跟进任务，查看改动、上下文和剩余额度。
- 用书签、提示词和交接摘要接续长对话，按喜好调整主题、壁纸和像素伙伴。
- 星台更新跟随系统代理，网络超时自动重试。确认后只重启 Pulse，保留设置。

![黑曜石墨与液态水银背景下的工作区](docs/showcase/workspace.png)

*图中数据均为示例。*

### 启动与更新

插件版启动更快，点提问通知可回到当前窗口。
官方 Codex 更新后，Pulse 会尝试自动连接。需要重启时，保存工作后点「重启并恢复 Pulse」即可。
已开普通版时，可以在一个窗口完成重启。
悬停排版卡片的小窗图标，直接预览右栏和底栏。
星台每天检查一次新版。下载前可按 Esc 取消，新版连接失败时会尝试回退。

### 多任务进度

| 收起分组看光点 | 展开找运行中的对话 |
| :---: | :---: |
| ![收起分组看光点](docs/showcase/group.gif) | ![展开找运行中的对话](docs/showcase/ring.gif) |

任务球显示当前状态，执行轨列出步骤和用时。光点与圆环能调强弱，任务球可单独隐藏。

![任务球的六种状态](docs/showcase/phases.gif)

### 额度与趋势

点底栏看明细，按 `Alt + B` 切成悬浮条。

![底栏示例，距下次重置 3 小时，上下文已用 46%，额度剩余 82%](docs/showcase/usage-guide.png)

<details>
<summary>低额度提醒与全年回顾</summary>

| 提前提醒额度不足 | 回顾近一年活动 |
| :---: | :---: |
| ![提前提醒额度不足](docs/showcase/warning.png) | ![回顾近一年活动](docs/showcase/year.png) |

右栏和底栏可以分别排序、隐藏指标。社区重置预测默认关闭，开启后联网，仅供参考。

</details>

### 复用提示词，接续长对话

- `/g` 选追问方式，`Alt + J` 调出项目词库。
- `Alt + F` 搜旧对话。选中文字可引用或转到侧聊。
- `Alt + Enter` 暂存下一条任务。`Alt + P` 打开星台。

<details>
<summary>追问、词库与历史搜索</summary>

| 先问清需求 | 复用项目提示词 |
| :---: | :---: |
| ![先问清需求](docs/showcase/clarify.png) | ![复用项目提示词](docs/showcase/quick-prompts.png) |

| 搜索旧对话 | 查看上下文占用 |
| :---: | :---: |
| ![搜索旧对话](docs/showcase/history.png) | ![查看上下文占用](docs/showcase/liquid.gif) |

</details>

![换对话用一键交接复制摘要，留在原对话可填入 /compact 或按 Alt + K，检查后发送](docs/showcase/handover-guide.png)

### 查看改动，粘贴截图

点分支名查看增删，选单个文件交给 Codex 审阅。微信截图支持右键粘贴，图片可直接另存。

| ① 选文件 | ② 看差异，发起审阅 |
| :---: | :---: |
| ![① 选文件](docs/showcase/git-files.png) | ![② 看差异，发起审阅](docs/showcase/git-compare.png) |

### 主题、壁纸和像素伙伴

10 套配色、8 款动态场景、8 款静态微光，也能用自己的图片或视频。窗口完全遮挡时自动暂停。

| 黑曜石墨 × 液态水银 | 陶瓷暖纸 × 流彩珠母 |
| :---: | :---: |
| ![黑曜石墨 × 液态水银](docs/showcase/galaxy.png) | ![陶瓷暖纸 × 流彩珠母](docs/showcase/silk.png) |

从四只伙伴中挑一两只，换装、漫步，陪你专注 25 分钟。

![黑曜猫与小柴犬在输入框边漫步](docs/showcase/companions-walk.gif)

### 安装

Windows 10 / 11（x64） · Microsoft Store 版 Codex · [Node.js](https://nodejs.org/) 22 或以上

1. 完整解压 `Codex-Pulse-v1.0.0-win-x64.zip`，双击 `一键安装并启动.cmd`。
2. 进度到 100% 后，从桌面打开 **Codex (Pulse 插件版)**。

> **火绒等安全管家拦截快捷方式？** 核对来源和路径后，仅允许本次创建快捷方式。卡在 90% 时重新运行安装脚本。只缺图标时，右键托盘里的 Pulse，选「创建桌面快捷方式」。

更多操作见随包 README。社区独立开发，与 OpenAI 无隶属关系。
