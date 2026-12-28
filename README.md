# Codex Pulse V1

**看任务进度，查剩余额度，接着上次的对话做。**

[下载 Windows x64 安装包](https://github.com/3ALLBUY14/Codex-Pulse/releases/download/v1.0.2/Codex-Pulse-v1.0.2-win-x64.zip) · [下载交互图文指南](https://github.com/3ALLBUY14/Codex-Pulse/releases/download/v1.0.2/Codex-Pulse-V1-guide.html) · [安装](#安装) · [进度](#任务进度) · [额度](#用量与额度) · [提示词](#追问与提示词) · [交接](#搜索与交接) · [文件](#消息与文件) · [外观](#主题与伙伴) · [备份](#备份与隐私)

![黑曜石墨与液态水银背景下的工作区、任务进度和输入框](docs/showcase/workspace.png)

*图中的项目、对话和用量均为示例。*

**V1.0.2 · 12 月 28 日更新**　壁纸暗房新增三套外观预设，可分区恢复默认。主对话和侧边聊天都可以同时使用深度追问和引用。发出后，两枚胶囊可分别展开。打开项目新对话时，上一条会话的用量和上下文提醒会清空。

## 安装

Windows 10 / 11（x64） · Microsoft Store 版 Codex · [Node.js](https://nodejs.org/) 22 或以上

1. 将安装包 `Codex-Pulse-v1.0.2-win-x64.zip` 完整解压到固定文件夹。正式版本可从[发布页](https://github.com/3ALLBUY14/Codex-Pulse/releases/latest)下载。
2. 双击 `一键安装并启动.cmd`，等到 100%。
3. 从桌面打开 **Codex (Pulse 插件版)**，按 `Alt + P` 进入星台。

**检查更新**　按 `Alt + P` 打开星台，在「概览 → 实时与体检」点击「检查更新」。发现新版后可一键升级。

<details>
<summary>更新时会关闭 Codex 吗？</summary>

星台升级只重启 Pulse，保留 Codex 窗口和个人设置。下载前可以点「稍后再说」或按 Esc 取消。新版连接失败时会尝试恢复上一版。

![更新前的确认窗口](docs/showcase/update-confirm.png)

</details>

> **火绒等安全管家拦截快捷方式？** 核对来源和路径后，仅放行本次创建桌面快捷方式的操作。无需关闭防护。

<details>
<summary>安装卡在 90% 或桌面图标丢失</summary>

**卡在 90%**　处理拦截提示后，重新运行安装脚本。

**只缺图标**　右键托盘里的 Pulse，选「创建桌面快捷方式」。

![安装中断与补建桌面快捷方式的操作位置](docs/showcase/help-guide.png)

找不到星台时，先保存工作，双击桌面上的插件版图标，按提示重启并挂载。

</details>

<details>
<summary>试用与卸载</summary>

![安装、单次试用和卸载对应的三个文件](docs/showcase/install-guide.png)

</details>

### 启动与更新

**启动更快**　双击桌面的「Codex (Pulse 插件版)」，打开窗口后，Pulse 会自动接入。

**官方 Codex 更新后**　Pulse 会先尝试自动连接。若看到「重启并恢复 Pulse」，请先保存草稿、等任务结束，再点一次按钮。取消后仍可用插件版快捷方式恢复。

已打开普通版 Codex？保存工作后点「重启并挂载」。约 4 秒仍未退出，可在同一窗口取消或强制结束。强制结束可能丢失未保存的内容。

**星台有圆点**　打开「概览 → 实时与体检」查看新版说明，点「一键升级」并确认。升级只重启 Pulse，保留设置和 Codex 窗口。

默认每天向 GitHub 检查一次，可在该页的更新卡片中关闭或手动检查。更新请求不含对话、设置或账户信息。

检查更新和下载安装包会跟随 Windows 系统代理。遇到短暂超时会自动重试。如果网络一直不通，恢复后可点「检查更新」立即再试。

旧版没有更新入口？请将新版解压到新文件夹，运行安装脚本一次。若要恢复上一版，在原目录运行同一个安装脚本。自动升级会在 `%LOCALAPPDATA%\CodexPulse\switch.json` 的 `previous` 中记录上一版目录。

## 任务进度

**收起看光点，展开找圆环。** 任务球显示当前步骤，出现「等待操作确认」时回到对话处理。

会话标题太长时，末尾会自动省略，给时间和状态图标各自留出空间。侧栏的冰蓝点表示有未读回复，绿勾只在任务完成后的 10 秒内显示。需要确认时显示琥珀色菱形，需要处理的异常显示红色感叹号。

| 分组内有任务运行 | 正在运行的对话 |
| :---: | :---: |
| ![分组内有任务运行](docs/showcase/group.gif) | ![正在运行的对话](docs/showcase/ring.gif) |

![思考、执行、生成回复、等待确认、完成和待命](docs/showcase/phases.gif)

<details>
<summary>查看步骤、用时和其他助手的进度</summary>

收起右栏，输入框上方仍显示当前任务的执行轨。展开后可以查看每步操作和用时。「工作台 → 工具调用统计」按操作分类展示次数、占比和平均耗时，最近操作则显示单次耗时。多助手任务可在「概览 → 实时与体检 → 子代理编队监控」查看。

![收起右栏后的执行轨](docs/showcase/rail.png)

| 当前任务与用时 | 多个助手的进度和用量 |
| :---: | :---: |
| ![当前任务与用时](docs/showcase/task.png) | ![多个助手的进度和用量](docs/showcase/agents.png) |

</details>

<details>
<summary>调整侧栏排序、动画和任务球</summary>

右键分组标题可排序或筛选。在「定制 → 排版浮窗」可隐藏任务球，或分别调整光点和圆环的强度。

| 分组排序与筛选 | 隐藏任务球后的文字布局 |
| :---: | :---: |
| ![分组排序与筛选](docs/showcase/project-menu.gif) | ![隐藏任务球后的文字布局](docs/showcase/orb-toggle.gif) |

| 任务球与抽屉舒适模式 | 光点和圆环的开关与强度 |
| :---: | :---: |
| ![任务球与抽屉舒适模式](docs/showcase/layout.png) | ![光点和圆环的开关与强度](docs/showcase/animations.png) |

</details>

## 用量与额度

打开项目新对话时，上下文、用量和费用从零开始。速度和缓存命中率在有数据前显示「—」。项目 Git 改动和账号周额度仍可查看，切回旧对话后恢复该对话的指标。

点底栏数字查看明细。**上下文显示已用，额度显示剩余。**

![底栏示例，距下次重置 3 小时，上下文已用 46%，额度剩余 82%](docs/showcase/usage-guide.png)

<details>
<summary>查看额度预警和社区预测</summary>

在「概览 → 实时与体检」设置低额度提醒。预计用完时间随用量变化。

| 短时与每周额度 | 周额度偏低提醒 |
| :---: | :---: |
| ![短时与每周额度](docs/showcase/quota.png) | ![周额度偏低提醒](docs/showcase/warning.png) |

个人倒计时以账户为准。社区预测估算全体重置概率，默认关闭，开启后才联网，仅供参考。

![社区重置预测的概率和置信区间](docs/showcase/forecast.png)

</details>

<details>
<summary>排序、隐藏指标或切成悬浮条</summary>

在「定制 → 排版浮窗」里，可分别调整右栏和底栏的指标顺序与显示。每组可整体隐藏，显示时至少保留两项。按 `Alt + B` 切换可拖动的悬浮条。

![可拖动的悬浮状态栏](docs/showcase/floating.png)

| 右栏和底栏分开排序 | 点额度查看各时段余额 |
| :---: | :---: |
| ![右栏和底栏分开排序](docs/showcase/sorting.png) | ![点额度查看各时段余额](docs/showcase/pool.png) |

</details>

<details>
<summary>查速度、费用和工具调用</summary>

点击生成速度看趋势。费用为估算值，以实际账单为准。

| 近期速度与缓存 | 本轮用量与预估费用 |
| :---: | :---: |
| ![近期速度与缓存](docs/showcase/speed.png) | ![本轮用量与预估费用](docs/showcase/overview.png) |

| 概览 → 实时与体检 | 工作台 → 会话与工具 |
| :---: | :---: |
| ![概览 → 实时与体检](docs/showcase/health.png) | ![工作台 → 会话与工具](docs/showcase/ledger.png) |

</details>

<details>
<summary>回顾全年活动，导出简报</summary>

「概览 → 时段与项目」里点选日期看当天用量。左右键换周，上下键换天。

| 年度热力图与活跃时段 | 对比项目与模型，导出简报 |
| :---: | :---: |
| ![年度热力图与活跃时段](docs/showcase/year.png) | ![对比项目与模型，导出简报](docs/showcase/projects.png) |

</details>

## 追问与提示词

在主对话或侧边聊天的首行输入 `/g`，稍停或按 `Tab` 开启深度追问。点胶囊可以切换追问方式。已有正文时，也可以右键选择「需求追问」。

| 快速确认、深度追问或方案评审 | 从输入框右键菜单进入 |
| :---: | :---: |
| ![快速确认、深度追问或方案评审](docs/showcase/clarify.png) | ![从输入框右键菜单进入](docs/showcase/input-menu.png) |

<details>
<summary>保存常用提示词，按项目调用</summary>

在「工作台 → 动作与词库」新建提示词。按 `Alt + J` 或输入 `;;` 调出，默认填入后再发送。

| 搜索当前项目的提示词 | 设置项目和主聊直发 |
| :---: | :---: |
| ![搜索当前项目的提示词](docs/showcase/quick-prompts.png) | ![设置项目和主聊直发](docs/showcase/library.png) |

误删后 8 秒内可撤销。开启直发后，主聊可用 `Shift + Enter` 发送，侧聊和需求追问仍需手动发送。

![新对话首页的近期项目与常用提示词](docs/showcase/home.png)

</details>

## 搜索与交接

按 `Alt + F` 搜关键词，回车把旧片段带回输入框。

| 搜索历史对话 | 展开并修改引用 |
| :---: | :---: |
| ![搜索历史对话](docs/showcase/history.png) | ![展开并修改引用](docs/showcase/quote.png) |

**对话快满了，在哪儿继续？**

![换对话用一键交接复制摘要，留在原对话可填入 /compact 或按 Alt + K，检查后发送](docs/showcase/handover-guide.png)

<details>
<summary>看剩余空间，手动交接或导出</summary>

点上下文百分比看占用。没有提示条时，按 `Alt + J` 搜「交接」或「导出」。

![上下文占用与预计剩余轮数](docs/showcase/liquid.gif)

| 复制交接摘要 | 导出带书签的 Markdown |
| :---: | :---: |
| ![复制交接摘要](docs/showcase/summary.png) | ![导出带书签的 Markdown](docs/showcase/export.png) |

</details>

<details>
<summary>引用、侧聊与书签</summary>

选中文字后，点「引用追问」直接加入草稿，或点「复制引用」再粘贴。每段引用在附件下方单独显示，点开可检查原文。发送前可逐条移除。

发送时保留完整说明和引文。在本机重开对话，点「深度追问」或引用胶囊可以分别展开、收起。主对话与侧边聊天各自管理草稿。普通 Markdown 引用保持原样。

| 引用选中文字 | 在侧边单独讨论 |
| :---: | :---: |
| ![引用选中文字](docs/showcase/selection.png) | ![在侧边单独讨论](docs/showcase/side-chat.png) |

按 `Alt + ↑` 或 `Alt + ↓` 跳转轮次，右键导轨圆点加书签。

| 书签与当前轮次 | 定制 → 护航系统 → 上下文提醒 |
| :---: | :---: |
| ![书签与当前轮次](docs/showcase/bookmark.png) | ![定制 → 护航系统 → 上下文提醒](docs/showcase/guard.png) |

</details>

## 消息与文件

按 `Alt + Enter` 把任务存进待发队列，稍后逐条发送或移除。

![查看和发送排队中的任务](docs/showcase/drafts.png)

<details>
<summary>编辑消息、粘贴截图与预览附件</summary>

在主对话和侧边聊天里，都可以右键粘贴文字和截图。也可以按 `Ctrl + V`。按住 `Shift` 再右键可打开原生菜单。

| 浅色消息编辑 | 深色消息编辑 |
| :---: | :---: |
| ![浅色消息编辑](docs/showcase/edit-light.png) | ![深色消息编辑](docs/showcase/edit-dark.png) |

| 复制或另存图片 | 打开附件或复制文件名 |
| :---: | :---: |
| ![复制或另存图片](docs/showcase/image-menu.png) | ![打开附件或复制文件名](docs/showcase/file-menu.png) |

| 暖纸下的图片预览 | 石墨下的图片预览 |
| :---: | :---: |
| ![暖纸下的图片预览](docs/showcase/gallery-light.png) | ![石墨下的图片预览](docs/showcase/gallery-dark.png) |

</details>

<details>
<summary>添加素材与选择模型</summary>

![点击输入框左侧的加号添加文件或文件夹](docs/showcase/add-menu.png)

| 调整推理强度 | 点击模型名切换模型 |
| :---: | :---: |
| ![调整推理强度](docs/showcase/model.png) | ![点击模型名切换模型](docs/showcase/model-list.png) |

</details>

<details>
<summary>检查分支改动，单独审阅一个文件</summary>

点输入框上方的分支名，选中文件，点「精准审阅此文件」。

| ① 选择改动文件 | ② 对照增删并发起审阅 |
| :---: | :---: |
| ![① 选择改动文件](docs/showcase/git-files.png) | ![② 对照增删并发起审阅](docs/showcase/git-compare.png) |

![长代码可折叠、换行或直接追问](docs/showcase/code-fold.png)

</details>

## 主题与伙伴

在「定制 → 主题配色 → 主题色板」中，「切换主题时同步更换背景」默认关闭。换色板、套用场景预设时，当前壁纸和轮播都会保留。打开开关后，可用壁纸卡片上的「暗」「亮」分别绑定深浅主题。

**设置壁纸轮播**

1. 进入「定制 → 壁纸暗房 → 本地暗房」。点击空位或拖入图片、视频，每个文件最多 40 MiB。初始显示 6 个位置，放满后自动增加一个空位，最多 21 个。
2. 勾选至少两张卡片。长按缩略图拖动排序，选择「顺序循环」或「随机播放」，再点「开始轮播」。
3. 图片默认停留 30 秒，时间可调。视频播放一遍后切换。随机模式每轮播完所有已选壁纸，再重新打乱。手动切换和轮播都会等下一张图片或视频首帧就绪后再叠化。开启系统「减少动态效果」后仍保留较短的叠化。

| 黑曜石墨 × 液态水银 | 陶瓷暖纸 × 流彩珠母 |
| :---: | :---: |
| ![黑曜石墨 × 液态水银](docs/showcase/galaxy.png) | ![陶瓷暖纸 × 流彩珠母](docs/showcase/silk.png) |

<details>
<summary>换色板、调流光与设置本地壁纸</summary>

| 5 套深色、5 套浅色或跟随原生 | 点缀色、鼠标光与输入框流光 |
| :---: | :---: |
| ![5 套深色、5 套浅色或跟随原生](docs/showcase/themes.png) | ![点缀色、鼠标光与输入框流光](docs/showcase/glow.png) |

| 8 款动态场景 | 已勾选 4 张壁纸随机播放，第 7 个位置可继续添加 |
| :---: | :---: |
| ![8 款动态场景](docs/showcase/scenes.png) | ![本地暗房的播放模式、停留时间和多选卡片](docs/showcase/wallpaper.png) |

在「定制 → 壁纸暗房 → 显示与透明调节」选择外观预设。「均衡舒适」跟随主题，「通透玻璃」让壁纸更清晰，「专注阅读」柔化背景、提高文字对比度。切换预设会保留壁纸的显示方式。

本地图片和视频共用显示方式、模糊、压暗和整窗遮罩。默认铺满，模糊与压暗为 0，遮罩为 20%。想看到完整画面可选「完整显示」。顶栏、左栏和聊天区共用一层遮罩。主对话和侧边聊天的输入框两侧及底边使用相同的柔和渐变。正文和执行步骤接近输入框时逐行淡出。不同画幅的视频轮播时，上一段会逐渐淡出。

点开「恢复默认」，选择「恢复当前分区」只重置正在调整的区域，例如输入框。选择「恢复全部外观设置」会重置七个分区，恢复柔和圆角和壁纸铺满。两种操作都会保留主题、壁纸、轮播列表、顺序和勾选状态。

| 三套外观预设 | 恢复当前分区或全部外观 |
| :---: | :---: |
| ![浅色模式下的三套外观预设](docs/showcase/wall-fit.png) | ![深色模式下的恢复默认菜单](docs/showcase/wall-glass.png) |

</details>

<details>
<summary>专注模式、完工提醒与后台节能</summary>

按 `Alt + Z` 进入或退出专注模式。窗口部分可见时默认继续播放，完全遮挡或最小化时暂停。

| 8 款静态微光 | 完工提醒与后台帧率 |
| :---: | :---: |
| ![8 款静态微光](docs/showcase/static-wall.png) | ![完工提醒与后台帧率](docs/showcase/performance.png) |

![专注模式下的阅读空间](docs/showcase/concentrate.png)

</details>

**像素伙伴**　最多同时选两只，拖动换位，双击互动。按 `Alt + M` 显示或隐藏。

![黑曜猫与小柴犬在输入框边漫步](docs/showcase/companions-walk.gif)

<details>
<summary>给伙伴换装、解锁称号或开始番茄钟</summary>

在「伙伴 → 形态与专注」启动番茄钟，专注 25 分钟，休息 5 分钟。

| 选择伙伴与番茄钟 | 高定衣橱 |
| :---: | :---: |
| ![选择伙伴与番茄钟](docs/showcase/companions.png) | ![高定衣橱](docs/showcase/wardrobe.png) |

| 眼色跟随主题 | 工坊荣誉与称号 |
| :---: | :---: |
| ![眼色跟随主题](docs/showcase/eyes.png) | ![工坊荣誉与称号](docs/showcase/honors.png) |

</details>

## 备份与隐私

Pulse 只在本机保存用于匹配已发引用的定位信息，不另存引用原文。换设备、清除本机记录或无法匹配时，引用会显示全文。

在「定制 → 护航系统 → 自检与备份」导出配置。**分享前请检查提示词和对话内容。**

<details>
<summary>快捷键、托盘菜单与本地数据</summary>

| 快捷键与配置备份 | 托盘常用操作 |
| :---: | :---: |
| ![快捷键与配置备份](docs/showcase/backup.png) | ![托盘常用操作](docs/showcase/tray-help.png) |

设置、提示词、书签和统计保存在本机。统计缓存不含对话正文，包含会话标题前 60 字、会话编号、文件路径与修改时间、工作目录（`cwd`）、模型名、子代理名称或路径。

社区预测默认关闭。纯本地模式下，Pulse 不向第三方请求预测数据。

</details>

---

社区独立开发，与 OpenAI 无隶属关系。 [GPL-3.0](LICENSE)
