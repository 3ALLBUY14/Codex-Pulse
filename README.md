<h1 align="center"><img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/host/CodexPulse.ico" alt="" width="38" align="center"> Codex Pulse</h1>

<p align="center">Codex 桌面插件 · 任务进度、额度提醒与引用追问</p>

<p align="center">
  <strong><a href="https://github.com/3ALLBUY14/Codex-Pulse/releases/download/v1.0.5/Codex-Pulse-v1.0.5-win-x64.zip">下载 Windows x64 安装包 · V1.0.5</a></strong><br>
  <a href="https://github.com/3ALLBUY14/Codex-Pulse/releases/download/v1.0.5/Codex-Pulse-V1-guide.html">图文指南</a>
  &nbsp; · &nbsp; <a href="https://github.com/3ALLBUY14/Codex-Pulse/releases/latest">版本更新</a>
  &nbsp; · &nbsp; <a href="https://github.com/3ALLBUY14/Codex-Pulse/issues/new/choose">反馈问题</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/galaxy.png">
    <img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/silk.png" alt="Codex Pulse 工作区示例，中央是项目概览与快捷提示词，右侧显示任务进度和额度" width="100%">
  </picture>
</p>

<p align="center"><sub>工作区示例 · 截图中的项目、对话和用量均为演示数据</sub></p>

### 使用目录

[安&NoBreak;装](#安装)&ensp; [任&NoBreak;务&NoBreak;进&NoBreak;度](#任务进度)<sup>&nbsp;新</sup>&ensp; [用&NoBreak;量&NoBreak;与&NoBreak;额&NoBreak;度](#用量与额度)&ensp; [追&NoBreak;问&NoBreak;与&NoBreak;提&NoBreak;示&NoBreak;词](#追问与提示词)<sup>&nbsp;新</sup>&ensp; [搜&NoBreak;索&NoBreak;与&NoBreak;交&NoBreak;接](#搜索与交接)<sup>&nbsp;新</sup>&ensp; [消&NoBreak;息&NoBreak;与&NoBreak;文&NoBreak;件](#消息与文件)&ensp; [主&NoBreak;题&NoBreak;与&NoBreak;伙&NoBreak;伴](#主题与伙伴)<sup>&nbsp;新</sup>&ensp; [备&NoBreak;份&NoBreak;与&NoBreak;隐&NoBreak;私](#备份与隐私)

## 安装

**从插件版启动 Codex。** 解压后双击 `一键安装并启动.cmd`，启动后按 `Alt + P` 打开星台。

> [!IMPORTANT]
> **安装或更新时，请留意杀毒软件弹窗。** 如果创建或修改桌面快捷方式被拦截，安装可能失败，升级可能回退。请核对安装包来源和桌面上的 `Codex (Pulse 插件版).lnk` 路径，确认是本次操作后仅允许一次。若已失败，处理后再重试，无需关闭防护。

<details>
<summary>安装条件、升级与常见问题</summary>

#### 首次安装

- 需要 Windows 10 或 11（x64）、已注册的 Codex 桌面版（Microsoft Store 或官方离线 MSIX） 和 [Node.js](https://nodejs.org/) 22 或以上。
- 将 `Codex-Pulse-v1.0.5-win-x64.zip` 完整解压到固定文件夹。运行[安装脚本](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/install-guide.png)，等进度到 100%。以后从桌面的 **Codex (Pulse 插件版)** 启动。
- 只想试用时，双击 `启动 Codex 美化插件.cmd`。卸载前可先[导出配置](#备份与隐私)，再双击 `卸载 Codex Pulse.cmd`。

#### 快捷方式与挂载

- **进度停在 90%**　检查是否有等待处理的安全提示，以及桌面快捷方式是否被占用或设为只读。
- **缺少桌面图标**　右键托盘中的 Pulse，选「[创建桌面快捷方式](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/help-guide.png)」。
- **找不到星台**　保存工作，从插件版快捷方式启动。普通版已打开时，按提示「重启并挂载」。约 4 秒后仍未退出，可以取消或强制结束。强制结束可能丢失未保存的内容。
- **官方 Codex 刚更新**　Pulse 会先自动重连。若看到「重启并恢复 Pulse」，保存草稿并等任务结束后再点击。取消后也可以用插件版快捷方式恢复。

#### 检查更新与回退

星台出现圆点时，在「概览 → 实时与体检」查看更新说明，点击[一键升级](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/update-confirm.png)。下载前可按 `Esc` 或点「稍后再说」。升级只重启 Pulse，保留 Codex 窗口和个人设置。连接失败会尝试恢复上一版。桌面快捷方式被临时占用时，Pulse 会自动重试。若仍无法升级，请确认快捷方式可写后重试。

默认每天向 GitHub 检查一次，可在更新卡片中关闭或手动检查。请求不含对话、设置或账户信息。检查和下载沿用 Windows 系统代理，短暂超时会自动重试。网络恢复后也可点「检查更新」。

旧版没有更新入口时，把新版解压到新文件夹，运行安装脚本。需要回退时，在原目录运行同一脚本。自动升级会把上一版目录记在 `%LOCALAPPDATA%\CodexPulse\switch.json` 的 `previous` 中。

</details>

## 任务进度

**找出哪一步最耗时。** 展开输入框上方的步骤卡，查看每一步的用时。右侧浮窗同步显示进度。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/steps-dark.png">
    <img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/steps-light.png" width="636" alt="执行步骤卡列出已完成、正在执行和待处理的步骤">
  </picture>
</p>

<details>
<summary>会话状态、工具耗时与侧栏设置</summary>

#### 读懂任务状态

收起分组看[光点](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/group.gif)，展开后看[运行圆环](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/ring.gif)。浮窗里的[任务球](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/phases.gif)显示当前步骤。出现「等待操作确认」时，回到对话处理。

侧栏会省略过长的标题，为时间和状态图标分别留出位置。

- **冰蓝点**　有未读回复。
- **绿勾**　任务已完成，显示 10 秒。
- **琥珀色菱形**　需要你确认。
- **红色感叹号**　有异常待处理。

#### 查看耗时与多助手进度

打开[右侧浮窗](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/task.png)查看本次工具调用和总耗时。在「工作台 → 工具调用统计」按类别看次数、占比和平均耗时，最近操作里可查单次耗时。

多助手并行时，打开「概览 → 实时与体检 → [子代理编队监控](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/agents.png)」查看各自的进度和用量。

[完整工作区](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/workspace.png) · [任务进度全图（浅色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/pulse-tasks-light.png) · [任务进度全图（深色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/pulse-tasks-dark.png)

#### 调整侧栏

右键分组标题可[排序或筛选](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/project-menu.gif)。在「定制 → [排版浮窗](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/layout.png)」中可以[隐藏任务球](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/orb-toggle.gif)，或分别调节[光点与圆环的强度](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/animations.png)。

</details>

## 用量与额度

**上下文看已用，额度看剩余。** 点击输入框底栏的数字，查看各项明细。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/usage-dark.png">
    <img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/usage-light.png" width="636" alt="项目新对话的输入框底栏保留账户额度，暂无速度数据">
  </picture>
</p>

<details>
<summary>新对话指标、额度提醒与用量报表</summary>

#### 新对话从零开始

打开项目新对话时，上下文、用量和费用归零。没有数据时，速度和缓存命中率显示「—」。项目的 Git 改动和账号周额度继续显示。切回旧对话后，恢复那次对话的[用量指标](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/usage-guide.png)。

Pulse 优先使用桌面版自带的程序查询额度。首次启动被拒会自动重试一次。程序缺失或仍被拒时，会尝试使用默认安装位置或 PATH 中带 OpenAI 有效签名的独立 Codex CLI。只安装 CLI 无法显示桌面插件。

如果仍无法查询，「会话记录」会随本机对话更新，「上次数据」仅供参考。检查运行权限后，点「刷新」即可重试。

#### 额度何时重置

点额度查看[各时段余额](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/pool.png)和[短时与每周额度](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/quota.png)。在「概览 → [实时与体检](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/health.png)」设置[低额度提醒](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/warning.png)，预计用完的时间会随用量变化。

个人倒计时以账户为准。[社区预测](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/forecast.png)估算全体重置概率，仅供参考。默认关闭，开启后才会联网获取预测数据。

#### 调整显示

在「定制 → 排版浮窗」里分别调整[右栏和底栏顺序](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/sorting.png)。每组可以整体隐藏，显示时至少保留两项。按 `Alt + B` 切换到可拖动的[悬浮条](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/floating.png)。

#### 查费用与导出简报

- 点生成速度看[速度与缓存趋势](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/speed.png)。查看[本轮用量与费用](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/overview.png)，或在「工作台 → [会话与工具](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/ledger.png)」核对调用记录。费用为估算值，以账单为准。
- 在「概览 → 时段与项目」选日期看当天用量，左右键换周，上下键换天。还可以查看[年度活动热力图](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/year.png)，或[对比项目和模型，导出简报](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/projects.png)。

</details>

## 追问与提示词

**追问和引文可分别展开。** 选中文字点「引用追问」，再在首行输入 `/g` 并按 `Tab` 开启深度追问。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/pulse-quotes-dark.gif">
    <img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/pulse-quotes-light.gif" width="636" alt="深度追问和引用两枚胶囊分别展开、收起的操作演示">
  </picture>
</p>

<details>
<summary>切换追问方式与调用常用提示词</summary>

#### 选择追问方式

输入 `/g` 后稍停也能开启深度追问。点胶囊切换[快速确认、深度追问或方案评审](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/clarify.png)。已经写好正文时，右键输入框，选[需求追问](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/input-menu.png)。

主对话和侧边聊天各自保留草稿。在本机重开对话后，点「深度追问」看完整说明，点引用胶囊看原文。两枚胶囊独立开合。

#### 使用项目提示词

1. 在「工作台 → 动作与词库」[新建提示词并设置适用项目](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/library.png)。误删后 8 秒内可以撤销。
2. 按 `Alt + J` 或输入 `;;` [搜索项目提示词](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/quick-prompts.png)，也可以从[工作区概览](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/home.png)选择。
3. 默认先填入，检查后再发送。开启直发后，主对话可用 `Shift + Enter` 发送。侧边聊天和需求追问仍需手动发送。

</details>

## 搜索与交接

**接着上次的话题聊。** 按 `Alt + F` 搜索历史，回车带回片段。拖选回复中的文字，可直接引用或转到侧聊。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/select-dark.png">
    <img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/select-light.png" width="636" alt="选中文字后，添加到对话、在侧边聊天中提问、引用追问和复制引用在同一排">
  </picture>
</p>

<details>
<summary>引用、侧聊、书签与长对话交接</summary>

#### 选中文字后怎么用

- **添加到对话**　把选中的文字带回当前输入框。
- **在侧边聊天中提问**　单独讨论一段内容，主对话继续进行。右键菜单也有[侧聊入口](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/side-chat.png)。
- **引用追问**　直接把选中的内容加入草稿。
- **复制引用**　复制后，在需要的输入框粘贴。

每段引用在附件与正文之间显示为一枚胶囊。点开可看原文，发送前可逐条移除。发送时按添加顺序保留完整引文和追问说明。普通 Markdown 引用仍按原文显示。

[搜索历史](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/history.png) · [展开并修改引用](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/quote.png) · [选区操作全图（浅色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/pulse-write-light.png) · [选区操作全图（深色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/pulse-write-dark.png)

#### 书签与轮次

按 `Alt + ↑` 或 `Alt + ↓` 跳转轮次，右键导轨上的圆点[添加书签](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/bookmark.png)。

#### 对话太长时

点[上下文百分比](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/liquid.gif)查看占用和预计剩余轮次。在「定制 → 护航系统 → [上下文提醒](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/guard.png)」调整提醒。出现交接提醒时，按需要选择下一步。

- **新开对话**　点「[一键交接](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/handover-guide.png)」复制[交接摘要](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/summary.png)，带到下一次对话。
- **继续当前对话**　点「一键压缩」保留草稿。也可以按 `Alt + K` 填入 `/compact`，检查后发送。
- **没有提示条**　按 `Alt + J` 搜「交接」或「导出」，也可以[导出带书签的 Markdown](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/export.png)。

</details>

## 消息与文件

**发送前核对附件。** 把鼠标停在附件上，查看文件名、类型和大小。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/attachment-dark.png">
    <img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/attachment-light.png" width="636" alt="指向 PDF 附件时，浮层显示文件名、类型和大小">
  </picture>
</p>

<details>
<summary>消息编辑、附件预览与文件审阅</summary>

#### 管理消息

- 按 `Alt + Enter` 暂存任务，在[待发队列](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/drafts.png)中逐条发送或移除任务。编辑旧消息前，先检查提示中会受影响的后续消息。[编辑消息（浅色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/edit-light.png) · [编辑消息（深色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/edit-dark.png)
- 主对话和侧边聊天都可以右键粘贴文字和截图，也可按 `Ctrl + V`。按住 `Shift` 再右键打开原生菜单。

#### 添加文件与选择模型

点输入框左侧的加号[添加文件或文件夹](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/add-menu.png)。右键可[复制或另存图片](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/image-menu.png)、[打开附件或复制文件名](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/file-menu.png)。

[图片预览（浅色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/gallery-light.png) · [图片预览（深色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/gallery-dark.png)

点击模型名[切换模型](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/model-list.png)，按任务需要[调整推理强度](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/model.png)。

#### 单独审阅文件

点输入框上方的分支名，[选择改动文件](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/git-files.png)。对照增删内容后，点「[精准审阅此文件](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/git-compare.png)」。遇到长代码，可[折叠、换行或直接追问](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/code-fold.png)。

</details>

## 主题与伙伴

**调节壁纸和文字的对比度。** 在「定制 → 壁纸暗房 → 显示与透明调节」选一套预设。点「恢复默认」可以只还原当前分区。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/look-dark.png">
    <img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/look-light.png" width="636" alt="显示与透明调节中的三套预设、恢复默认入口及分区滑块">
  </picture>
</p>

<details>
<summary>外观预设、壁纸轮播与像素伙伴</summary>

#### 选择预设与恢复默认

- **均衡舒适**　跟随主题，兼顾文字和背景。
- **通透玻璃**　保留更多壁纸细节。
- **专注阅读**　柔化背景，突出文字。

切换预设保留壁纸显示方式。在「恢复默认」里选「恢复当前分区」，只还原正在调整的区域。例如恢复输入框时，左栏和右浮窗保持原样。

选「恢复全部外观设置」会重置七个分区，恢复柔和圆角和壁纸铺满。两种恢复方式都保留主题、壁纸、轮播列表、排序和勾选状态。

[外观设置全图（浅色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/pulse-look-light.png) · [外观设置全图（深色）](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/pulse-look-dark.png)

#### 配色与背景

「定制 → 主题配色 → [主题色板](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/themes.png)」提供 5 套深色和 5 套浅色配色，也可以跟随原生主题。[点缀色、鼠标光与输入框流光](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/glow.png)可单独调整。

「切换主题时同步更换背景」默认关闭。换色板、套用场景预设时会保留壁纸和轮播。开启后，用壁纸卡片的「暗」「亮」分别绑定不同主题。

内置 8 款[动态场景](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/scenes.png)和 8 款静态微光。静态背景随明暗主题调整。

[黑曜石墨 × 液态水银](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/galaxy.png) · [陶瓷暖纸 × 流彩珠母](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/silk.png)

#### 设置本地轮播

1. 进入「定制 → 壁纸暗房 → [本地暗房](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/wallpaper.png)」。点空位或拖入图片、视频，每个文件最多 40 MiB。初始有 6 个位置，放满后逐个增加，最多 21 个。
2. 勾选至少两张卡片，长按缩略图拖动排序。选「顺序循环」或「随机播放」，点「开始轮播」。
3. 图片默认停留 30 秒，可调时长。视频播完一遍后切换。随机模式每轮播完所有已选壁纸再打乱顺序。

手动切换和轮播都会等下一张图片或视频首帧就绪再叠化。不同画幅的视频切换时，上一段逐渐淡出。开启「减少动态效果」后仍保留短叠化。

本地图片和视频共用显示设置。默认铺满，模糊和压暗均为 0，整窗遮罩为 20%。要保留画面边缘，可选「完整显示」。

顶栏、左栏和聊天区共用一层遮罩。主对话和侧边聊天的输入框两侧与底边都有柔和渐变，正文和执行步骤接近输入框时逐行淡出。

#### 专注与伙伴

- 按 `Alt + Z` 切换[专注模式](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/concentrate.png)。窗口部分可见时默认继续播放，完全遮挡或最小化时暂停。[完工提醒和后台帧率](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/performance.png)可单独设置。
- 按 `Alt + M` 显示或隐藏[像素伙伴](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/companions-walk.gif)。最多同时选两只，拖动换位，双击互动。可以[换装](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/wardrobe.png)、让[眼色跟随主题](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/eyes.png)或[解锁称号](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/honors.png)。
- 在「伙伴 → [形态与专注](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/companions.png)」启动番茄钟，专注 25 分钟，休息 5 分钟。

</details>

## 备份与隐私

**把配置备份到本机。** 在「定制 → 护航系统 → 自检与备份」导出。分享前请检查提示词和对话内容。

<details>
<summary>备份入口与本机数据范围</summary>

#### 快捷入口

[快捷键与配置备份](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/backup.png) · [托盘常用操作](https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/tray-help.png)

#### 本机保存了什么

- **个人配置**　设置、提示词、书签和统计保存在本机。
- **统计缓存**　包含会话标题前 60 字、会话编号、文件路径与修改时间、工作目录（`cwd`）、模型名、子代理名称或路径。缓存不含对话正文。
- **引用胶囊**　Pulse 在本机只保存匹配已发引用所需的定位信息，不另存引文。换设备、清除本机记录或无法匹配时，会显示完整引用。
- **社区预测**　默认关闭。纯本地模式下，Pulse 不向第三方请求预测数据。

</details>

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/docs/showcase/companions-walk.gif">
    <img src="https://raw.githubusercontent.com/3ALLBUY14/Codex-Pulse/release-media/v1.0.2/readme/companions-walk-light.gif" width="100%" alt="像素伙伴黑曜猫和小柴犬在输入框上沿漫步，碰面时冒出爱心">
  </picture>
</p>

<p align="center">社区独立开发，与 OpenAI 无隶属关系。 &nbsp; <a href="https://github.com/3ALLBUY14/Codex-Pulse/blob/main/LICENSE">GPL-3.0</a> &nbsp; · &nbsp; <a href="https://github.com/3ALLBUY14/Codex-Pulse/blob/main/CHANGELOG.md">更新记录</a></p>
