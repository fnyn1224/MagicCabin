# <img src="public/logo.svg" alt="" width="28"> MagicCabin · 2.0.0

一个独立的单房间 Web 文本传输工具。打开地址，输入共享暗号，在另一台设备点击「复制」。沿用魔法小屋的消息卡片、标签、封印和底部输入区。无需账号系统、客户端、外部 CDN 或第三方接口。

**使用边界**　适合本人多设备或相互信任的小组。知道暗号的人都能读取、改标签、删除和清空。封印只防旁观，已登录的浏览器和服务端均能读取正文，没有端到端加密。不要传输私钥、助记词等高敏感内容。临时设备退出无法清理操作系统剪贴板、浏览器扩展或截屏。测试站只用模拟数据。

## 使用

- 新消息默认封印，点「轻点解封」或闭眼图标查看正文，点睁眼图标重新封印。标签使用原色底纹。复制按钮直接复制完整正文，不包含昵称、时间、标签，不改变显示状态。浏览器拒绝写剪贴板时，先点眼睛再手动选取。长文本折叠不影响复制。
- 仅通过标签按钮或点击现有标签设置发送标签。输入区的长标签会省略显示，点开可查看完整内容。正文开头的 #、首尾空格、缩进和换行均保留，浏览器文本框会规范化行结束符。UTF-8 正文最多 32 KiB，昵称、标签最多 20 个字符，空白正文和超长内容直接拒绝。
- 直接粘贴代码即可。展开后自动识别常见 JavaScript、TypeScript、JSON、YAML、Python、Shell、HTML、CSS、SQL 等片段，支持整条消息用三反引号或三波浪号包围并标注语言。保留原文及围栏，默认横向滚动，可点「自动换行」。点消息「更多操作」切换代码或普通文本，仅本次本机页面有效。复制始终取完整原文。
- 桌面 Enter 发送，Shift+Enter 换行。触屏主指针默认回车换行，点纸飞机发送。双箭头可展开或收起输入框，横屏时高度随可用空间调整。输入法选词时不发送。搜索在当前窗口内按昵称、正文或标签匹配，已封印的内容需要展开后才能看到正文高亮。
- 点「发送标签」、消息操作菜单或设置窗口外的空白处即可关闭。发送标签只有点「确定」或回车才生效，点外取消保留原标签和正文草稿。设置中的显示方式即时生效。编辑已有消息的标签、删除、清空和迁移确认窗口需要明确关闭。
- 设置可选择始终封印、新消息预览 5 秒或持续展示新消息。展开长消息不取消预览计时。预览到期时若正在选取文字，取消选区后再封印。历史消息初次载入和切到后台都会封印。可一键全封印。
- 默认临时会话 30 分钟，个人设备 30 天。刷新时先检查会话，登录仍有效就直接进入小屋。网络异常时可重试，无需重新输入暗号。个人模式在本机记住昵称、标签、显示偏好和未读进度。消息与草稿不写入网页持久缓存。退出会撤销该会话，个人偏好和未读进度保留。公用电脑使用临时模式且不要让浏览器保存暗号。
- 发送失败先核对列表，再点「重试原消息」复用请求编号。网络故障时保留草稿和待重试信息，刷新、退出或会话到期会丢失未发送内容。关闭重试提示后重新发送会生成新编号。

### 新消息和未读

- 收到新消息时，时间旁显示红色 **NEW**。消息在列表中至少露出一半，累计有效浏览 30 秒后，NEW 换成头像右上角的蓝紫色未读点。超长卡片按列表可视高度的一半计算。正文预览仍是 5 秒。
- 页面连续 30 秒没有操作后暂停计时，移动鼠标、滚轮、按键或触屏操作可继续。窗口失焦、切到后台或打开弹窗也会暂停。挂着页面时新到的消息会保留 NEW，自动同步不会延长活跃时间。滚出可视区或被筛选隐藏后重新计时。刷新保留个人模式下的 NEW 状态，倒计时重新开始。
- 主动解封、复制成功或在「更多操作」里点「标为已读」才会消除未读。自动预览、持续展示、切回页面或复制失败都保留未读。「设置 → 全部标为已读」包括搜索和标签筛选隐藏的消息。删除、清空和超出保留条数的消息随下次同步移除提醒。
- 浏览器标签页标题显示未读总数，支持动态 SVG 图标的浏览器还显示红点。标题不包含消息正文、昵称或标签。无提示音或系统推送，关闭页面后不会在后台提醒。
- 个人设备首次使用时以现有列表为起点。刷新或重新登录后保留未读，并补记离线期间收到且仍在列表里的新消息。同一浏览器配置下同源的个人标签页共享进度，各设备独立。清除站点数据会重置进度。临时模式仅在当前页面记录未读，刷新后重新开始，不读写个人未读记录。

## 在另一个 Cloudflare 账号发布

**一个 GitHub，两个 Cloudflare 账号。** 保留现有关联。测试账号从开发分支 `magiccabin-v2-rc1` 验证，正式账号只从已验收的封版提交发布。对偶尔更新的备用站，推荐先用 Wrangler 按需上线，后续可选择在正式账号启用 Workers Builds。仓库不保存账号 ID、域名或真实凭据。首次上线创建新的空房间，不会带入测试站的消息、登录或个人未读进度。

| 用途 | Wrangler 配置 | Worker | 运行时 STAGE | 发布命令 |
| --- | --- | --- | --- | --- |
| 本机 | 本地模拟 | 仅本机 | test | `npm run dev` |
| 测试账号 | 顶层，显式空环境 | magiccabin-test | test | `npm run deploy:test` |
| 正式账号 | production | magiccabin-prod | production | `npm run deploy:prod` |

**环境名不会切换账号。** 账号由登录凭据和 `CLOUDFLARE_ACCOUNT_ID` 选择。两个 Worker 各自绑定本服务的 `ROOM → Cabin`，使用独立的 SQLite Durable Object 命名空间、运行时 Secret 和 Host-only Cookie。房间名均为 `single-room-v1`，各自默认保留 100 条。保持独立主机名，不复用其他产品的 Worker、路由、跨脚本绑定、域名或暗号。

### 1. 选择版本并做本地检查

在 GitHub 选择 `release/v2.0.0`，核对完整提交 SHA，使用该提交的干净工作目录。封版分支用作定位，精确复现以提交 SHA 为准。推荐 Node.js 24 和仓库锁定的 Wrangler。用支持 Workers、SQLite Durable Objects 和 workers.dev 的账号即可，无需单独创建 D1、KV、R2 或 DO 命名空间。

```sh
git rev-parse HEAD
git status --short
npm ci
npm run check:prod
npm audit
```

工作区应无待提交修改。`check:prod` 先执行测试环境构建和本地测试，再预演正式构建，全程不发布。核对最后一组绑定为 `STAGE=production`、`MAX_MESSAGES=100` 和 `ROOM (Cabin)`。预演不验证远端账号权限、Worker 名称占用或线上 Secret。

### 2. 选定正式账号

在独立终端进入项目根目录。检查没有遗留测试账号的令牌、全局 API Key、环境变量或本地环境文件。以下示例使用 Bash 和交互登录。若使用仅限正式账号的部署令牌，由安全的凭据管理工具注入 `CLOUDFLARE_API_TOKEN` 并跳过 login。账号 ID 在目标账号的 Workers & Pages 概览中获取。

```sh
npx wrangler login
read -r -p '正式 Cloudflare Account ID: ' CLOUDFLARE_ACCOUNT_ID
export CLOUDFLARE_ACCOUNT_ID
npx wrangler whoami --account "${CLOUDFLARE_ACCOUNT_ID:?未指定账号}"
```

逐项对照控制台中的账号名称和 ID，确认已启用 workers.dev。首次部署前确认 `magiccabin-prod` 尚未被占用。若同名服务已存在，先确认归属、当前版本和 DO 绑定，避免覆盖。任何检查失败都应先停止。切回测试工作时换用测试账号凭据并重新核对账号。

### 3. 首次上线

以下两条命令会写入正式账号。仅在决定上线后执行。第一条创建 Worker，应用 `mc-v1` 迁移并绑定 Cabin。第二条按终端提示设置独立的强暗号。两条命令之间页面可加载，API 会返回 503，设置成功后恢复。

```sh
npm run deploy:prod
npx wrangler secret put CHAT_PASSWORD --env production
```

不把暗号写入 `wrangler.toml`、构建变量、命令参数、Git 或日志。常规更新无需重设暗号。轮换会使旧会话失效。只用测试账号配置测试站暗号，命令为 `npx wrangler secret put CHAT_PASSWORD --env=""`。

### 4. 验收、更新与回退

1. 使用部署输出的正式 URL，在无登录状态下访问 `/api/session`，确认 HTTP 200、`stage` 为 `production`、`remaining` 为 0。页面不应显示「测试」。控制台核对 Worker 名、域名、Secret 名、ROOM 绑定和部署版本。未授权访问 `/api/messages` 应返回 401。
2. 用两个独立浏览器登录新站，发送无敏感信息的样本，验证同步、复制、NEW 计时和未读隔离。新房间不应出现测试数据。可按需为该 Worker 配置专属域名，切换主机名后须重新登录，本机偏好和未读状态按来源隔离。
3. 后续更新先保留当前 Git SHA 和 Cloudflare 版本 ID，再用新提交重复步骤 1、2 及 `npm run deploy:prod`。保持 Worker 名、类名、房间名、绑定和既有迁移记录不变。不要在正式站演练清空或重复导入。
4. 若要回退，先暂停自动部署。确认版本间未发生不兼容的存储迁移、绑定或密钥变更，在正式 Worker 的 Deployments 中选上一个可用版本，或执行 `npx wrangler rollback <VERSION_ID> --env production`（替换占位符）。复查绑定、暗号和登录，再让客户端刷新。**代码回退不会恢复 SQLite 消息**。涉及迁移、已删除资源或密钥轮换时先评估兼容性和恢复点。

### 两个账号共用 GitHub 时如何隔离发布

GitHub 登录、GitHub App 仓库授权、单个 Worker 的构建触发器是三件事。一个 GitHub 账号已关联两个 Cloudflare 账号，不能证明两边都能访问 MagicCabin，也不代表推送代码就会同时部署。[Cloudflare 官方建议](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/)一个 GitHub 账号只指向一个 Cloudflare 账号。保留已有连接，分别检查每个 Worker 的 Settings → Build，核对仓库、分支、部署命令和最近构建的提交 SHA。

| 账号 | 推荐入口 | 如果使用 Workers Builds | 禁止触发 |
| --- | --- | --- | --- |
| 测试 | 测试账号凭据按需部署 | 只选 `magiccabin-v2-rc1`，构建 `npm run check`，部署 `npm run deploy:test` | 封版分支和预览分支 |
| 正式 | 正式账号凭据发布已验收 SHA | 仅在能独立访问本仓库时，按下表连接封版分支 | 开发分支和预览分支 |

若正式账号无法列出仓库、授权冲突或出现名称不匹配，使用上述 Wrangler 流程即可。不要卸载共享 GitHub App、转移其他项目的授权或把正式凭据交给测试账号。两个账号即使都能列出仓库，也不需要同时开启自动发布。

#### 可选的正式账号 Workers Builds 配置

在正式账号完成首次手动验收，打开已有的 `magiccabin-prod` → Settings → Build，连接 Git 仓库。如需新增授权，只添加本仓库，保留已有项目权限。连接或启用自动构建可能立即触发部署，保存前核对以下配置。

| Workers Builds 设置 | 值 |
| --- | --- |
| 仓库根目录 | 仓库根，含 package.json 和 wrangler.toml |
| 生产分支 | `release/v2.0.0`，后续仅切换至已验收的封版分支 |
| 非生产分支和预览构建 | 关闭 |
| 构建命令 | `npm run check:prod`，保留开发依赖 |
| 部署命令 | `npm run deploy:prod`，显式选择 production |
| 运行时 Secret | 沿用正式 Worker 的 CHAT_PASSWORD |
| 构建凭据 | 仅限正式账号，不传入测试账号的令牌或账号 ID |

顶层配置名为 `magiccabin-test`。禁止用默认的 `npx wrangler deploy` 发布正式站。若控制台提示名称不匹配，停止集成并复核 [环境部署配置](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) 和 [名称校验](https://developers.cloudflare.com/workers/ci-cd/builds/troubleshoot/)，不要通过重命名测试 Worker 或修改 DO 绑定解决。每个 Worker 只保留一个常规发布入口。首次构建后核对部署 URL、提交 SHA 和运行时 STAGE，并确认另一个账号的部署版本未变。

参考 [Wrangler 身份与账号选择](https://developers.cloudflare.com/workers/wrangler/profiles/) · [配置环境](https://developers.cloudflare.com/workers/wrangler/environments/) · [版本回退限制](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)。

## 本地开发与测试

在本仓库根目录运行。仅本地调试需要私有的 .dev.vars，在本机编辑器中添加 CHAT_PASSWORD，禁止提交。不要复用线上暗号。

```sh
npm ci
npm run check
npm audit
npm run dev
```

check 先检查浏览器脚本，再运行 Wrangler dry-run 和 Node 测试。测试使用独立的内存 SQLite、Miniflare/workerd、模拟 KV 与随机测试 Secret，不调用远程房间。dev 使用本地 Wrangler 存储。在 localhost 打开终端给出的地址，局域网普通 HTTP 不适合验证 Secure Cookie 和剪贴板。

可选的浏览器回归覆盖鼠标和触屏、嵌套确认、预览回封、同步重连、横竖屏切换、长标签、代码换行、未读计时、跨标签页已读、离线补收和双端隔离。先运行 `npm run check` 生成最新构建，准备 `playwright-core`（验证版本 1.62.1）及对应浏览器。默认使用 Chromium，可将 `CHROME_PATH` 指向本机可执行文件。以下为 POSIX 终端示例。

```sh
node --test tests/browser.cjs
MC_BROWSER=firefox node --test tests/browser.cjs
MC_BROWSER=webkit node --test tests/browser.cjs
```

浏览器测试在本地 HTTPS Miniflare 上使用随机暗号，只在隔离测试上下文中允许本机自签名证书。无需线上账号，不在默认部署流程内。视口和触控模拟覆盖页面布局，真机软键盘、系统剪贴板及安全区仍需设备验收。

## 从旧版 KV 迁移（可选，仅同账号）

新安装直接跳过。默认不读取任何旧库。旧版为 CHAT_KV 的 msgs 数组，不兼容早期试验包的 DO 表。

1. 在旧服务停写后做私有备份，等 KV 缓存收敛，独立核对记录数量、ID、时间和顺序。先在隔离环境用脱敏数据演练。新房间必须从未写入，哪怕清空过也不允许重新导入。旧库为空则跳过迁移。
2. 仅在私有部署配置副本为相应环境临时添加 KV 绑定 LEGACY 指向旧命名空间，例如正式环境的 `[[env.production.kv_namespaces]]` 下设置 `binding = "LEGACY"` 与旧库 id。给目标 Worker 设置独立随机 Secret `MIGRATION_SECRET`。用临时配置部署，避免自动构建覆盖绑定。绑定存在、尚未导入时禁止正常写入。
3. 登录目标房间，在设置中选择「导入旧 KV 记录」，输入一次性迁移密钥。服务端只读 msgs，在事务中按原顺序写入，逐字段比对 ID、昵称、正文、标签和时间。重复 ID、空记录、超限或校验失败均回滚，不截断。核对备份、导入条数和样本后移除 LEGACY 和 MIGRATION_SECRET，恢复常规配置。若旧版密码曾写入公开仓库，必须轮换。
4. 保留旧服务只读及其私有备份直至验收。导入校验只能证明读到的快照一致，无法识别尚未传播的旧写入。跨账号不能直接绑定旧 KV，本项目没有自动跨账号搬运数据的功能。新环境接收写入后禁止直接切回旧 KV，先停写并核对新增数据。

## 架构与同步协议

```mermaid
flowchart LR
    A[浏览器] -->|同源 HTTP| B[Worker]
    B -->|会话和消息请求| C[Cabin DO]
    C -->|同步事务| D[(内置 SQLite)]
    C -->|可休眠 WebSocket 版本通知| A
    C -. 一次性只读 .-> E[可选 LEGACY KV]
```

- index.js 提供静态内容、安全响应头、方法和同源检查。build.js 将 public 中的页面、星轨 M 图标、微尘封印背景、样式和脚本编译进同一个 Worker 模块，不需要额外静态站点或 ASSETS 绑定。src/assets.generated.js 和 dist 都是构建产物。
- src/cabin.js 处理鉴权、短期会话和可休眠连接。使用随机 256 位 Cookie，Secure、HttpOnly、SameSite=Strict，服务端存放与环境和当前暗号关联的摘要。每个来源地址摘要在 5 分钟窗口内连续失败 8 次后限流。会话过期后无法再读写，推送只包含版本号，旧连接可能在下次通知或重连前保持打开。客户端发送 ping，DO 自动响应，无常驻服务端心跳定时器。
- src/store.js 管理消息、房间版本、迁移标记和重试凭据。消息按插入序号排序，默认保留最近 100 条，可通过对应环境 MAX_MESSAGES 设置 1–500。降低上限会在后续发送时删除更早记录，变更前先备份。清空只移除消息，不回退版本和去重记录。去重凭据不含正文，有效 24 小时，后续发送时清理。登录时清理到期会话与限流计数。
- public/code.js 在浏览器端识别代码并做基础着色。识别采用启发式规则，短片段可能误判。只创建文本节点和样式标记，不运行代码、不渲染用户 HTML、不加载远端高亮服务。单条最多着色 1600 个片段、标记 1000 处搜索命中，剩余文本完整保留。
- public/unread.js 根据服务端有序快照和发送回执在本机计算未读。个人模式的 localStorage 键 `mc-unread-v1` 仅保存同步位置（版本、首条 ID 和时间、同毫秒的其他 ID）及两种未读状态的 ID。可用时使用 Web Locks 协调同源页面写入，借助 storage 事件更新其他页面。存储不可用时降级到页面内存。未读信息不上传，不产生已读回执。
- public/app.js 按消息 ID 更新节点。初次连接、重连、恢复前台、手动刷新和收到新版通知都会校验版本。版本未变时仅返回版本号，有变化时取有限快照。断线按指数退避重连，连续失败 3 次后前台约每 20 秒兜底。后台不启动定时拉取。写入成功表示服务端已接收，不代表另一设备已读。

|API|方法|契约|
|---|---|---|
|/api/login、/api/logout|POST|password、personal，退出传空对象|
|/api/session|GET|会话剩余毫秒、环境、设备模式|
|/api/messages?since=版本|GET|rev 及可选 messages，最新在前|
|/api/stream|WebSocket|连接时和变更时发送 rev，支持 ping/pong|
|/api/send|POST|clientMessageId、nick、text、tag。相同编号仅用于相同操作重试|
|/api/update-tag|POST|id、previous、tag。旧标签冲突返回 409|
|/api/delete、/api/clear|POST|分别传 id、确认时的 rev。清空冲突返回 409|
|/api/migrate|POST|需有效登录、临时绑定和独立 secret|

POST 使用同源 JSON，登录态由 Cookie 提供。失败会返回 error。旧版 Authorization 直传暗号的调用需同步升级。

## 测试站验收

1. 手机和电脑分别登录测试站，双向发送带缩进、空行和特殊字符的样本。锁定时直接复制并粘贴比对，测试拒绝剪贴板权限、中文输入法、切后台封印和长消息折叠。
2. 断网再恢复，验证改标签、单删、重试和多端同步。只在没有其他用户数据的测试房间验证清空冲突。退出或改密后旧会话应无法读取正文。
3. 上线前核对 Worker 名、账号、域名、绑定和迁移标签 mc-v1。保留上一个已验证提交。普通代码回退用相同 Worker、相同类名与绑定重新部署兼容提交，涉及 DO 迁移或数据结构变更需另行核对数据恢复点。不要删除 DO 类、重置迁移或用旧 KV 直接覆盖新库。

许可证见 [LICENSE](LICENSE)。
