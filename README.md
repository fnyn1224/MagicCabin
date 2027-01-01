# <img src="public/logo.svg" width="28" alt=""> MagicCabin

在手机和电脑之间传文字、链接和代码。两端打开同一个网址，输入共享暗号，一端发送，另一端就能复制。无需安装客户端。

- **直接复制**　消息默认封印，复制时无需展开，保留原文的缩进和换行。
- **查找片段**　按标签筛选，或搜索正文和昵称。代码支持语法高亮。
- **未读提醒**　手机和电脑各自记录未读。个人设备刷新后保留进度，临时模式刷新即重置。

> **隐私提示**　知道暗号的人都能查看、删除和清空消息。封印只遮挡屏幕上的正文，消息没有端到端加密。

## 本地运行

推荐 Node.js 24。在项目根目录的 `.dev.vars` 中设置 `CHAT_PASSWORD`，仅使用本地测试暗号。

```sh
npm ci
npm run dev
```

用两个浏览器打开终端显示的本地地址，登录后试发一段代码。运行 `npm run check` 可在本地构建并测试。

## 部署到 Cloudflare

MagicCabin 可自托管在 Cloudflare Workers 上，使用 SQLite Durable Objects 存储消息。首次部署自动创建存储，无需另建数据库。

| 环境 | Worker | 发布命令 |
| --- | --- | --- |
| 测试 | `magiccabin-test` | `npm run deploy:test` |
| 正式 | `magiccabin-prod` | `npm run deploy:prod` |

**发布命令只选环境，不切换账号。** 两个账号共用 GitHub 时，分别使用各自的 Cloudflare 凭据。消息、登录会话和暗号相互独立。

<details>
<summary>首次部署、更新与回退</summary>

在项目根目录运行 `npm ci` 和 `npm run check:prod`，完成测试和发布预演。以下用 Bash 部署正式站。

```bash
npx wrangler login
read -r -p 'Cloudflare Account ID: ' CLOUDFLARE_ACCOUNT_ID
export CLOUDFLARE_ACCOUNT_ID
npx wrangler whoami --account "${CLOUDFLARE_ACCOUNT_ID:?未指定账号}"
```

对照控制台核实账号和 Worker 名称，确认不会覆盖其他服务后再执行。

```sh
npm run deploy:prod
npx wrangler secret put CHAT_PASSWORD --env production
```

首次部署才需设置暗号。设置前 API 返回 503。测试站改用表中的测试命令和 `npx wrangler secret put CHAT_PASSWORD --env=""`。不要把暗号提交到 Git。

更新时无需重设暗号。上线前记录当前 Worker 版本，更新后检查 `/api/session` 的 `stage` 是否为预期的 `test` 或 `production`。如需回退，在 Deployments 中选择兼容版本。代码回退不会恢复已删除的消息。

</details>

<details>
<summary>可选 · 用 GitHub 分开发布测试站和正式站</summary>

在各自账号的 Worker → Settings → Build 中确认仓库可见。关闭其他分支的预览构建，每个 Worker 只监听自己的分支。

| Worker | 监听分支 | 构建命令 | 部署命令 |
| --- | --- | --- | --- |
| `magiccabin-test` | `magiccabin-v2-rc1` | `npm run check` | `npm run deploy:test` |
| `magiccabin-prod` | `release/v2.0.0` | `npm run check:prod` | `npm run deploy:prod` |

正式站只选已验收的发布分支。`CHAT_PASSWORD` 放在对应 Worker 的运行时 Secret 中。若另一账号无法访问仓库，保留现有 GitHub 授权，改用上面的 Wrangler 命令发布。

</details>

## 工作原理

[Worker](index.js) 提供网页和 API。每个站点只有一个房间，由 [Cabin](src/cabin.js) 管理会话，消息存入 [SQLite](src/store.js)。WebSocket 只推送版本号，[浏览器](public/app.js) 发现版本变化后再拉取消息。

单条正文上限 **32 KiB**，默认保留最近 **100 条**。可在 [wrangler.toml](wrangler.toml) 中调整对应环境的 `MAX_MESSAGES`（1–500）。超出上限时会删除最早的消息。

[旧版 KV 迁移指南](https://github.com/fnyn1224/MagicCabin/blob/e3150037430940879ffcd80ef05ef924278deb96/README.md#从旧版-kv-迁移可选仅同账号) · [MIT 许可证](LICENSE)
