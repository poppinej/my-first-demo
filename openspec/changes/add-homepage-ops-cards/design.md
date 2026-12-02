# Design

## Context

后端已有 `com.learn.app` 包（`controller` / `config` / `common`）、统一响应体 `ApiResponse<T>` 与 MockMvc 测试范式；前端已有 `HomeShell` 六插槽（`opsCards` 目前为空 → 骨架）、`lib/api.ts` 的统一请求封装与错误归一化、`hero.tsx` 中 `next/image fill + onError` 的图片兜底先例。本 change 是首页第一个「后端数据单元」，要为后续 `hot-posts` / `top-attractions` 定下取数与降级模板。

## Goals / Non-Goals

**Goals:**

- 用最小闭环打通 `GET /api/home/ops-cards` → server component 取数 → 首页插槽渲染。
- 固化空数据/请求失败的「区块级静默降级」模式，首页不白屏、不进错误页。
- 卡片图有兜底，卡片可键盘聚焦、外链新标签打开。
- 两端 TDD，门禁全绿。

**Non-Goals:**

- 不做运营后台、不做数据库、不做轮播/动画/打点。
- 不实现卡片落地页（`linkUrl` 指向的目标页面）。
- 不修改 `HomeShell` 插槽契约（`homepage-shell` 主规格不变）。

## Decisions

### D1 后端分层：Controller 薄、Catalog 负责过滤排序

- `controller/HomeController.java`：`@RestController @RequestMapping("/api/home")`，`GET /ops-cards` 直接返回 `ApiResponse.ok(catalog.list())`。
- `config/OpsCardCatalog.java`：`@Component`，构造时加载配置、过滤、排序、裁剪、转 DTO，对外只暴露 `List<OpsCardDTO> list()`。
- `config/OpsCardConfig.java`：内部配置记录 `id/title/imageUrl/linkUrl/status/sortOrder`。
- `controller/OpsCardDTO.java`：下发记录，仅四个业务字段。
- 拒绝：新建 `service` 包——项目约定只保留 `controller` / `config` / `common`，本单元逻辑不足以新开一层；拒绝：在 Controller 里做过滤排序——无法脱离 Web 层单测。

### D2 配置加载时机与失败策略

- 资源路径默认 `classpath:ops-cards.json`，可用 `app.ops-cards.location` 覆盖（测试注入 fixture）。
- 构造时一次性加载：文件缺失 → 空列表；JSON 解析失败 → 抛 `IllegalStateException` 让应用启动失败（fail fast，避免线上静默空运营位）。
- 拒绝：每次请求读文件——多一次 IO/解析，且“改文件即生效”的语义未定义；拒绝：容忍解析错误返回空列表——会把配置错误伪装成“今天没有运营位”。

### D3 过滤/排序/裁剪常量

- `status` 仅 `active` / `hidden` 两个字符串，过滤用 `equalsIgnoreCase`；排序 `Comparator.comparingInt(OpsCardConfig::sortOrder)`；上限 `MAX_CARDS = 3`。
- 全流程在 Catalog 内完成，DTO 转换即丢弃 `status` / `sortOrder`，从结构上保证内部字段不下发。

### D4 前端三段式：取数、展示、图片兜底分离

- `components/home/ops-cards.tsx`：async server component，`try { getOpsCards() } catch { return null }`，成功时渲染 `OpsCardsView`。
- `components/home/ops-cards-view.tsx`：纯展示组件，`cards` 可注入（供测试），空数组返回 `null`。
- `components/home/ops-card-image.tsx`：`'use client'`，`onError` → 占位色块（`data-testid="ops-card-image-fallback"`），承载 `next/image` 的失败状态。
- 拒绝：单组件内取数 + 渲染——测试无法注入卡片数据；拒绝：在 server component 里写 `onError`——事件处理必须在客户端组件。

### D5 挂载与空数据处理：不修改 HomeShell

- `app/page.tsx` 传 `opsCards={<OpsCards />}`；空数据时组件返回 `null`，`Slot` 只留下无可见内容的 `<section aria-label="运营卡片">`，不渲染骨架、不显示空态。
- 拒绝：给 `HomeShell` 增加“null 即隐藏插槽”语义——会改动 `homepage-shell` 已归档的行为契约，收益仅是去掉空 `section`，不值得扩大范围；风险记录在下方。

### D6 图片：本地静态资源 + `next/image fill`

- 卡片图放 `frontend/public/ops/`（`ops-card-spring.jpg` / `ops-card-summer.jpg` / `ops-card-autumn.jpg`），配置里写 `/ops/...` 静态路径；组件用 `fill` + `relative aspect-[16/9]` + `sizes`。
- 拒绝：远程 CDN 图片——需改 `next.config.ts` 的 `remotePatterns`，且本地开发/目检依赖外网；拒绝：原生 `<img>`——失去尺寸推导与优化，也与既有 HERO 用法不一致。

### D7 跳转语义：新标签页打开

- 卡片整体是 `<a>`，`target="_blank" rel="noopener noreferrer"`，`aria-label="${title}（在新标签页打开）"`，与 `platform-nav` 保持一致。
- 假设：运营卡片指向站外活动页；若后续确定为站内落地页，改为同标签跳转只需去掉 `target`，不影响 API 契约。

### D8 测试策略

- 后端 `OpsCardCatalogTest`（纯单测，`ByteArrayResource` 造 4 组配置）：顺序、裁剪、下架过滤、空配置返回空列表。
- 后端 `HomeControllerTest`（MockMvc）：200 + `code=0` + `data` 长度 3 + 字段集合不含 `status`/`sortOrder`。
- 前端 `ops-cards-view.test.tsx`：渲染 3 张卡（标题/链接/`target`/`rel`/可访问名称）、空数组渲染空、响应式类、图片 `error` 后出现兜底且标题链接仍在。
- 前端 `ops-cards.test.tsx`：`vi.mock('@/lib/api')`，成功渲染、空数组返回 `null`、reject 返回 `null`。
- 前端 `api.test.ts`：`getOpsCards` 解包 `data`，断言请求 URL 精确为 `${BACKEND_URL}/api/home/ops-cards`（负向断言不含 `city`/`topic`）。

## Risks / Trade-offs

- [静态配置改完必须重启后端] → 在 design 与后续 DB spec 中注明；本单元接受。
- [空数据时 DOM 仍有一个无可见内容的 `<section aria-label="运营卡片">`] → 视觉与验收按“无可见区块”判定；若后续要求语义树也消失，另立 change 修改 `homepage-shell` 插槽契约。
- [图片本地文件不存在时 build/运行报错] → 任务里显式创建三张图，`next build` 与目检双重校验。
- [新标签页打开可能被拦截] → 属用户点击行为，非 `window.open`，主流浏览器不拦截。
- [JSON 配置格式错误导致启动失败] → fail fast 的预期行为；错误信息带资源路径，便于定位。

## Migration Plan

- 上线：后端先发（端点可用），前端随后装配 `opsCards`；旧版本前端不受影响（不调用新端点）。
- 回滚：移除 `app/page.tsx` 中的 `opsCards` 传参即回到骨架占位；后端端点可保留（无消费者）。

## Compatibility

- 仅新增端点与插槽内容；不改 `/api/health`、`HomeShell` 结构、AI 助手入口与平台导航行为。
- API 契约新增 `GET /api/home/ops-cards`，无破坏性变更。

## Open Questions

无。跳转目标页与配置入库已明确不在本 change 范围。
