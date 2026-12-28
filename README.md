# Paperless Study Hub · 无纸化学习空间

**100% 本地运行 / Zero Telemetry / 零云端上传**

把课件、笔记、复习卡和每日计划放进同一个浏览器工作区。无需账户或后端，可通过 GitHub Pages 部署，完成首次缓存后可离线使用。

Paperless Study Hub is a local-first, bilingual study PWA. Read PDFs alongside Markdown notes, turn selections into flashcards, review with spaced repetition and plan your day. No account, cloud sync or telemetry is required.

![学习概览，展示今日进度、本周打卡和待复习卡片](docs/screenshots/home.png)

## 从一份课件开始

1. 在 **学习工作台** 新建学科和笔记，导入本机 PDF 或图片。选择同一筛选范围内的笔记和资料，点击「分屏学习」。平板横屏可在阅读时同步记录。
2. 在笔记中选择文字，点击「选词制卡」。笔记标题会成为问题，选中文字会成为答案。也可以在 **记忆卡** 新建挖空卡，例如 `地球绕{{c1::太阳}}公转。`。
3. 从笔记或卡片安排复习任务。在 **学习计划** 设定用时、优先级、截止时间和关联应用。任务旁的图标可以返回笔记、学科复习队列或工具。
4. 在 **学习应用** 选择「打开并专注」。计时长度取自应用的每日建议分钟数。开启打卡关联后，结束时可以逐项完成关联待办。
5. 到 **设置 → 备份与恢复** 导出完整 ZIP，确认文件已保存，再清理浏览器或迁移设备。

## 功能与截图

| 模块 | 主要能力 |
| --- | --- |
| 首页 | 完成率、预计用时、待复习数量、本周打卡、连续学习、反拖延预警和备份提示 |
| [学习工作台](docs/screenshots/workspace.png) | 学科与文件夹、标签搜索、Markdown 双栏预览、自动保存、单篇导出、PDF 分页缩放、图片与笔记分屏 |
| 记忆卡 | 基础问答和 Cloze、四档简化 SM-2、7 天与 30 天记录、来源笔记与关联计划 |
| 学习计划 | 今日、未来、日历、顺延历史、暂缓池。支持完成回退、明日或自定义顺延、批量撤销。累计顺延 3 次可拆分、暂缓或归档 |
| [学习应用](docs/screenshots/apps.png) | 五类筛选、上下排序、分栏预览、新窗口打开、专注计时、打卡和工具包分享 |
| [设置](docs/screenshots/settings.png) | 纸感米白与深色、简体中文与英文、目标时长、自动或手动顺延、提醒授权、导入导出与数据清理 |

<details>
<summary>截图位与更新约定</summary>

仓库中的截图使用演示数据。更新界面时可按原文件名替换 `docs/screenshots/` 下的图片。后续可在此补充平板横屏分屏和手机复习截图，避免在公开示例中使用个人资料。

</details>

## 快捷键

| 按键 | 使用位置与效果 |
| --- | --- |
| Ctrl + K / ⌘ + K | 打开快捷命令。按名称或内容模糊查找笔记、任务、记忆卡和应用，切换主题或语言，快速新建任务 |
| ↑ / ↓、Enter、Esc | 在命令面板内选择、执行、关闭 |
| Space | 在复习页显示或收起答案 |
| 1 / 2 / 3 / 4 | 展开答案后，依次评为忘记、模糊、熟悉、掌握 |

部分浏览器会保留系统快捷键。也可以点右上角的搜索图标。

## 本地开发

建议使用 Node.js 24 和 npm。在仓库根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开终端显示的地址。本地开发服务器不注册生产 Service Worker。以下命令按发布顺序检查项目并预览生产构建。

```sh
npx tsc --noEmit
npx vitest run
npm run build
npm run preview
```

在 localhost 预览页等待 Service Worker 激活，再模拟离线并刷新。也可以在 PowerShell 中执行 `$env:BASE_PATH = "/paperless-study-hub/"` 后重新构建与预览，验证子路径。测试完成后用 `Remove-Item Env:BASE_PATH` 恢复根路径。

## 免费部署到 GitHub Pages

GitHub Free 可使用公开仓库部署 Pages。参考 [GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) 和 [发布源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

1. 在 GitHub 新建空的 **Public** 仓库，例如 `paperless-study-hub`。本项目已经包含 README 和 MIT 许可证，无需在远端再生成。
2. 解压源码，在含 `package.json` 的目录执行下列命令。把 `YOUR_NAME` 和仓库名换为自己的值。已有 Git 仓库可跳过初始化，已设置 `origin` 时先核对地址。

```sh
git init -b main
git add .
git commit -m "Publish Paperless Study Hub"
git remote add origin https://github.com/YOUR_NAME/paperless-study-hub.git
git push -u origin main
```

3. 进入仓库 **Settings → Pages → Build and deployment**，将 **Source** 选为 **GitHub Actions**。若第一次推送早于启用 Pages，请在 **Actions → GitHub Pages → Run workflow** 选择 `main` 手动运行一次。
4. 工作流执行 `npm ci`、类型检查、单测和生产构建，成功后上传 `dist/`。打开部署任务输出的地址，通常为 `https://YOUR_NAME.github.io/paperless-study-hub/`。
5. 后续提交只要 `git push origin main` 即可再次发布。无需提交 `dist/`、浏览器数据库或备份文件。

工作流通过 `configure-pages` 获取 `base_path`。静态资源、manifest 的启动地址、Service Worker 作用域和 PDF 本地资源使用同一子路径。若部署在其他静态平台，构建前设置相应的 `BASE_PATH`，并使用 HTTPS。

## 隐私、数据与恢复

学习数据、附件和日志存于 IndexedDB，偏好与提醒去重记录存于 localStorage。计时和待写入草稿使用当前标签页的 sessionStorage。项目没有统计 SDK、外部字体或云端上传接口。首次访问和更新需要向静态托管站点请求应用文件。主动打开或预览第三方网站时，浏览器会与该网站通信，第三方服务有自己的隐私政策。

| 文件 | 用途 |
| --- | --- |
| 轻量 JSON | 学科、文件夹、笔记、卡片、复习日志、任务、顺延记录、应用和设置，不含附件 |
| 完整 ZIP | `data.json` 和 `attachments/` 中的 PDF、图片原始字节。跨设备迁移推荐此格式 |
| 应用清单 JSON | 只包含应用配置，按清单顺序导入，跳过重复地址。请在分享前检查地址中是否含有私人参数 |

- 导入时按内容识别格式，先校验版本、字段、引用和附件，再通过数据库事务写入。ZIP 会检查目录、大小、可读性与 CRC。
- **合并**保留本机偏好和本机独有记录，遇到相同 ID 时使用备份版本。**覆盖**替换全部表和设置，用轻量 JSON 覆盖会删除本机已有附件。请先导出完整 ZIP，并关闭其他正在编辑的标签页。
- **清空示例数据**删除带示例标记的内容，包括已修改的示例；自建记录需要的学科会保留。**重置全部数据**清空学习库并恢复默认设置。两项操作都有二次确认，完成后不会重新注入演示内容。
- 导出后记录发起下载的时间。浏览器不提供文件最终落盘的保证，请自行确认下载已完成。首次使用或上次导出满 7 个本地日后，首页显示可当日关闭的提示。
- 备份未加密，请妥善保管。JSON 和 ZIP 内的数据清单上限为 32 MiB，ZIP 文件及解压内容上限各为 512 MiB，应用清单上限为 4 MiB。设备内存或站点配额不足时，实际可处理的文件可能更小。

## 浏览器边界

- 在支持 PWA 的浏览器使用 HTTPS 或 localhost。首次联网完成预缓存后可离线打开应用，外部学习网站仍需网络。安装入口、存储配额和持久化请求是否获准由浏览器决定。
- 浏览器站点数据按来源隔离。更换浏览器、设备或域名不会自动迁移数据。清理站点数据、无痕模式退出及存储回收可能丢失数据。同一来源下的多个部署路径可能共享学习库，勿将互不信任的网站部署到同一来源。
- 默认每日 09:00 和晚间 21:30 提醒，支持任务到期和专注间隔提醒。系统通知必须主动授权，提示音可能需要先与页面交互。**只有浏览器标签页或已安装 PWA 运行时才能提醒**，休眠和后台限流可能延迟提醒。关闭全部页面后没有后台守护进程。
- 部分网站禁止 iframe 嵌入或要求登录，可点「新窗口打开」。学习应用仅允许 https、http、obsidian 和 anki 协议，后两者需本机安装相应应用。HTTPS 页面可能拦截 HTTP 嵌入。
- 本地 PDF 阅读器不支持加密文件。Markdown 预览经过清理并阻止自动加载远程图片。日期按本地日历计算。周一为一周起点，当天完成任务或复习卡片计为打卡。

## 技术与协作

React、严格 TypeScript、Vite、Tailwind CSS、Lucide React、Dexie、PDF.js、react-markdown、remark-gfm、rehype-sanitize、JSZip、Zod、vite-plugin-pwa 和 Vitest。PDF worker、字符映射、解码器和字体均随应用构建。

欢迎阅读 [贡献指南](CONTRIBUTING.md) 与 [行为准则](CODE_OF_CONDUCT.md)。项目按 [MIT 许可证](LICENSE) 发布，第三方组件与字体遵循各自许可。
