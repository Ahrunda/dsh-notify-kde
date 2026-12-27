# dsh-notify-kde

DSH 需要你的时候，弹一条 **KDE 桌面通知**，同时通过 **KDE Connect** 把同一条消息推到手机。
通知带 DSH 的应用名、图标和「打开会话」按钮：点一下就把 DSH 窗口抬到前台，并切到发通知的那个会话。

这是 [`pi-notify-kde`](https://github.com/Ahrunda/pi-notify-kde) 的 DSH 移植版：触发时机、文案、
节流和手机重试逻辑都沿用原版，只把 pi 的事件换成了 DSH 的会话事件。

## 什么时候提醒

| 时机 | 默认行为 |
|---|---|
| 一整轮真正跑完（含子代理树全部落定） | 弹「✅ 跑完了 · 4 分 12 秒」+ 最后回复摘要 |
| 出错 / 被阻塞 / 达到 token 上限 | 弹「⚠️ 出错了」或「⏸ 停下来了」，错误不受 30 秒阈值限制 |
| 模型提问（`ask_user_question`）或方案待确认（`exit_plan_mode`） | 等 8 秒还没答才提醒，避免你正在打字时被震 |
| 工具调用等你批准 | 立即提醒「⏳ 等你批准 · Bash — 原因」 |
| 你回来打字 | 把当前会话那条桌面通知撤回 |

子代理自己的会话不单独提醒：它的完成由父会话的「树落定」统一播报，避免一个任务响很多次。

桌面通知默认 **8 秒后自动消失**（`notify-send -t`），同一会话的新通知会替换旧的（`-r`）。
手机收到的是 `kdeconnect-cli --ping-msg`：一条通知 + 震动。KDE Connect 没有「推送任意通知」
的 DBus 接口，`ping` 就是它的等价物。

## 依赖

| 依赖 | 用途 |
|---|---|
| Linux + KDE Plasma（有会话 DBus） | 桌面通知 |
| `notify-send` / `gdbus`（libnotify） | 弹通知 / 撤回通知 |
| `kdeconnect-cli` + 手机端 KDE Connect | 推手机；手机需已配对且此刻可达 |
| `qdbus6` + KWin | 点击通知时激活 DSH 窗口（非 KDE 退回 `dsh://open`） |

没有 `kdeconnect-cli` 或手机不可达时，桌面通知照发，正文里会注明「手机未送达」。

## 安装

### 版本兼容

- 本版本（v0.3.0）面向 **DSH 0.4.0-alpha.1**（`engines.dsh: ^0.4.0-alpha.1`，安装与启动时会被校验）。
- 仍在用 DSH 0.2.x / 0.3.x 的话请停留 v0.2.6。

### 从 GitHub（无需 npm 账号）

```sh
dsh plugin --profile web add https://github.com/Ahrunda/dsh-notify-kde
```

桌面端：侧栏 **插件** → **安装**，输入：

```
https://github.com/Ahrunda/dsh-notify-kde
```

安装后**重启 DSH**，在任意会话里发：

```
/notify-kde test
```

桌面应弹出一条 8 秒通知，手机会同时震一下。`/notify-kde test` 的「打开会话」按钮会回到你执行命令时所在的会话（没有会话上下文时不显示按钮）。

### 从 npm（如果以后发布到 npm）

```sh
dsh plugin --profile web add dsh-notify-kde
```

桌面端在插件页输入包名 `dsh-notify-kde`。

### 从本地目录（开发/未发布）

1. 打开 DSH 侧栏 **插件** → **安装**。
2. 在安装输入框里填本目录的绝对路径（例如 `/path/to/DSHPlugin`）；
   如果输入框只收文件，就填打包生成的 `dsh-notify-kde-0.3.0.tgz`。
3. 安装后确认 `notify-kde` 是启用状态，然后**重启 DSH**。
4. 发 `/notify-kde test` 验证。

> 桌面 profile 由 Electron 应用独占管理，`dsh plugin --profile desktop add ...` 会被拒绝；
> 本地路径安装要通过插件页完成。

## 配置

配置分两层，后者覆盖前者：

1. `cordis.patch.yml` 里这一行的 `config`（部署默认值）；
2. `$DSH_HOME/notify-kde.json`（用户覆盖；`/notify-kde on|off` 只写 `enabled` 这一个键）。

常用键：

```json
{
  "enabled": true,
  "locale": "zh",
  "minDurationMs": 30000,
  "uiPromptDelayMs": 8000,
  "approvalDelayMs": 0,
  "desktopTimeoutMs": 8000,
  "kdeconnect": true,
  "kdeconnectDevices": [],
  "includeSnippet": true,
  "snippetChars": 140,
  "suppressWhenAborted": true,
  "suppressSubagentSessions": true,
  "suppressWhenFocused": true,
  "ignoreAgentPresets": [],
  "openAction": true
}
```

| 键 | 默认 | 说明 |
|---|---|---|
| `minDurationMs` | `30000` | 跑完提醒的最短回合时长；`0` = 每次完成都提醒 |
| `uiPromptDelayMs` | `8000` | 提问/方案确认等多久还没答才提醒；`0` = 立即 |
| `approvalDelayMs` | `0` | 审批等多久才提醒 |
| `desktopTimeoutMs` | `8000` | 桌面通知停留毫秒数；`0` = 交给通知服务器决定 |
| `urgency` | `normal` | `low` / `normal` / `critical`；**`critical` 不会自动消失** |
| `coalesce` | `true` | 同一会话用同一个通知 id 替换旧通知 |
| `dismissOnReturn` | `true` | 你发消息时撤回当前会话的通知 |
| `includeSnippet` | `true` | 通知正文带最后回复的首行摘要 |
| `kdeconnect` | `true` | 是否推手机 |
| `kdeconnectDevices` | `[]` | 设备 id 白名单；空 = 所有已配对且可达的设备 |
| `kdeconnectRefreshWhenOffline` | `true` | 没设备可达时让 kdeconnectd 重扫并轮询 |
| `annotatePhoneFailure` | `true` | 手机没送达时在桌面通知里注明 |
| `suppressWhenAborted` | `true` | 你按 Esc 中断的那一轮不提醒 |
| `suppressSubagentSessions` | `true` | 子代理会话不单独提醒 |
| `suppressWhenFocused` | `true` | 目标会话正好是当前聚焦会话时不提醒（后台会话、DSH 失焦时照常提醒） |
| `ignoreAgentPresets` | `[]` | 完全忽略这些 agent preset 的会话，例如 Aurabot 的 `aurabot-private` |
| `openAction` | `true` | 通知上带「打开会话」按钮；点击后抬窗并切到该会话 |
| `appName` | `DeepSeek Harness` | 通知里显示的应用名 |
| `icon` | 内置图标 | 通知图标路径或图标名；空 = 用插件自带的 `assets/icon.png` |
| `desktopEntry` | `deepseek-ai-dsh-desktop` | KDE 用来关联应用图标的 desktop entry；不用 KDE 可留空 |

`/notify-kde` 命令：

| 命令 | 作用 |
|---|---|
| `/notify-kde` 或 `/notify-kde status` | 当前配置、DBus、上次手机投递结果 |
| `/notify-kde test` | 立刻发一条桌面 + 手机测试 |
| `/notify-kde on` / `off` | 总开关（写 `notify-kde.json`，先备份 `.bak`） |

### 当前会话聚焦时不打扰

网页端会把「当前选中的会话 + 窗口是否聚焦」报给宿主。目标会话正好是你正在看的那个、且 DSH 窗口在前台时，这次提醒直接跳过（桌面和手机都不发）。后台会话完成、或 DSH 被其他窗口挡住/最小化时，仍然提醒。

- 每个渲染窗口上报时带一个 `client` id，宿主分开记录；只要**任一**窗口正聚焦且显示这个会话就抑制，第二个窗口的“未聚焦”不会把第一个窗口的“聚焦”覆盖掉。
- 上报每 2 秒一次，**8 秒**内有效；超过 8 秒视为过期（按“没聚焦”处理），避免渲染进程卡住时一直静默。
- `/notify-kde status` 最后几行会列出每个窗口的上报（会话、是否聚焦/可见、多久之前、是否已过期），可以直接判断“刚才为什么弹/为什么没弹”。
- `~/.dsh/notify-kde.log` 里 `focus:` 记录每次状态变化，`suppressed: session=xxxxxxxx` 和 `desktop: sent ... session=xxxxxxxx` 记录每次决策。

`/notify-kde test` 是显式测试，不受这条抑制影响。

资源纪律（2026-11-11 冻结故障的修复）：

- 心跳类路由（`/hello`、`/focus`、`/result`、`/consumed`）以及没有待处理会话时的 `/pending` 一律回 **204 无正文**，浏览器端根本不会分配响应缓冲；有 pending 时才回 JSON。
- 客户端对任何不读正文的响应仍会 `.then(discardResponse)` 显式 `body.cancel()`。不要删除这一步：Electron/Linux 下未读取的 `no-store` 响应会保留共享内存描述符，持续上报可能耗尽 renderer 的 1024 上限并导致界面冻结。
- 每个状态请求都带 5s 超时（`AbortSignal.timeout`）：宿主卡住时请求会中止，而不是在 renderer 里排队。
- 页面隐藏/最小化时暂停 pending 轮询，`visibilitychange` 变可见后立即恢复；心跳继续上报失焦状态，否则“聚焦不打扰”会失效。

### 让 Aurabot（QQ 大肥鱼）不提醒

Aurabot 每个 QQ 会话都跑在自己的 agent preset 上，一轮经常超过 30 秒，所以会被当成“跑完了”。
把这些 preset 加进忽略列表：

```
/notify-kde ignore aurabot-private aurabot-private-long aurabot-social
```

也可以直接跑一次性脚本（写 `~/.dsh/notify-kde.json`，重启 DSH 生效）：

```
node tools/ignore-aurabot.mjs
```

反过来取消：

```
/notify-kde unignore aurabot-private
```

### 点击通知回到会话

`openAction` 打开时，`notify-send` 会带一个 `default` 动作；点击通知正文或「打开会话」按钮后：

1. 宿主先把待打开的 session id 写到 `/api/dsh-notify-kde/pending`；
2. 用 KWin 脚本把 DSH 窗口激活到前台（非 KDE 才退回 `xdg-open dsh://open`）；
3. 网页端插件轮询到 pending id，调用 `uiWorkspace.openSession(sessionId)` 切过去，再 POST 消费掉。

网页端那一半在 `lib/client.js`，由 DSH 客户端加载。改完宿主和客户端代码都需要**重启 DSH**
（客户端 bundle 还会随页面刷新重新加载）。

如果点击后只抬窗、不切会话：先看 `~/.dsh/notify-kde.log` 里有没有 `open requested: ...`，
再看浏览器控制台有没有 `/api/dsh-notify-kde/pending` 的 404（说明宿主那一半没加载）或
`uiWorkspace` 不可用。

## 排查

日志在 `$DSH_HOME/notify-kde.log`，每次投递都有一行 `desktop: sent ...` 或失败原因。

不经过 DSH 也能单独验证两条链路：

```sh
node tools/smoke.mjs --no-phone     # 只测桌面
node tools/smoke.mjs --no-desktop   # 只测手机
node tools/smoke.mjs                # 两条都测
```

常见问题：

- **桌面没弹**：确认 `echo $DBUS_SESSION_BUS_ADDRESS` 非空；插件会尝试从
  `/run/user/<uid>/bus` 补上。`notify-send` 缺失时日志会写 `notify-send failed`。
- **手机没震**：先 `kdeconnect-cli -a --id-only` 看有没有可达设备。小米/HyperOS 等
  省电策略会在锁屏后杀 KDE Connect，手机根本不在网络上——这只能在手机端加白名单。
- **一直不提醒**：短于 30 秒的完成本来就不提醒；把 `minDurationMs` 设成 `0`，
  或看日志里有没有 `desktop: sent`。

## 已知限制

- 只支持 Linux/KDE；`notify-send` 和 `kdeconnect-cli` 是硬依赖。
- 点击通知会切 workspace 再开会话，并用 KWin 脚本激活 DSH 窗口；实测在 Chrome 前台时能把 DSH 抬回前台。没有 KWin 的桌面会退回 `dsh://open`。
- `ping` 是「通知 + 震动」，不是可交互通知；手机上不能直接批准或回答。
- `includeSnippet: true` 会把最后回复的首行送到手机锁屏；敏感场景请关掉。

## 从 pi-notify-kde 的映射

| pi 事件 | DSH 事件 |
|---|---|
| `agent_settled` | `turn/end` + 子代理树计数 |
| `ui_prompt_start` | `tool/call` 且工具名是 `ask_user_question` / `exit_plan_mode` |
| 审批 | `approval/asked` / `approval/decided` |
| 用户输入 | `user/message`（`source.kind === 'user'`） |

## License

MIT
