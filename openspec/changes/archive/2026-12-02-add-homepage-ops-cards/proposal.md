# Proposal

## Why

首页运营卡片插槽目前仍渲染骨架占位，运营位缺失；更重要的是，首页还没有打通「后端端点 → 前端 server component 取数 → 空数据/失败降级」的最小闭环。推迟的代价：后续热门帖子、热门景点两个数据单元要各自摸索 controller 结构、统一响应体、取数与降级方式，重复决策，且更容易在数据模型上卡住。

## What Changes

- 新增后端端点 `GET /api/home/ops-cards`：读取静态配置文件 `backend/src/main/resources/ops-cards.json`，过滤 `status=hidden` 的卡片，按 `sortOrder` 升序，最多返回 3 条；响应沿用统一响应体 `{code, message, data}`，`data` 为 `OpsCardDTO` 数组（仅 `id` / `title` / `imageUrl` / `linkUrl`，下架状态与排序字段不下发）。
- 新增前端运营卡片区块：`ops-cards.tsx`（server component 取数）+ `ops-cards-view.tsx`（纯展示）+ 卡片图片客户端兜底组件；在 `frontend/app/page.tsx` 挂到 `HomeShell` 的 `opsCards` 插槽。
- 空数据与请求失败时区块不渲染（无骨架、无空态文案），首页其余区块不受影响；图片加载失败渲染占位色块，标题与跳转链接仍可用。
- 新增 3 张卡片图静态资源（`frontend/public/ops/`），卡片使用 shadcn/ui `Card` 与 `next/image`（`fill` + 固定比例容器）。
- 新增两端测试：`OpsCardCatalogTest` / `HomeControllerTest`（MockMvc）与 `ops-cards-view.test.tsx` / 取数降级用例，先失败后实现。

**Out of Scope**

- 运营后台（卡片增删改查界面）。
- 配置数据入库（本单元为静态 JSON 文件；接数据库时另立 spec，不改变本单元 API 契约）。
- 卡片轮播、动画、曝光/点击打点。
- 与 `city` / `topic` 筛选联动（已锁定：运营卡片不随筛选变化）。
- 卡片跳转的目标页面（`/search` 等）实现。

## Capabilities

### New Capabilities

- `homepage-ops-cards`: 首页运营卡片的完整行为契约——后端端点过滤/排序/裁剪与统一响应体，前端卡片渲染、外链跳转、空数据静默、失败降级与图片兜底。

### Modified Capabilities

无。现有 `homepage-shell` 的插槽契约不变：空数据时组件返回 `null`，插槽容器无可见内容，不渲染骨架。

## Impact

- 后端：新增 `controller/HomeController.java`、`controller/OpsCardDTO.java`、`config/OpsCardCatalog.java`、`config/OpsCardConfig.java`，新增资源 `resources/ops-cards.json`；测试新增 `OpsCardCatalogTest`、`HomeControllerTest`。
- 前端：新增 `components/home/ops-cards.tsx`、`ops-cards-view.tsx`、`ops-card-image.tsx` 及对应测试；修改 `app/page.tsx` 装配；新增 `public/ops/*.jpg`；`lib/api.ts` 增加 `getOpsCards()`。
- 依赖：无新增依赖；复用 Spring Boot Jackson、shadcn/ui `Card`、`next/image`、`lucide-react`。
- 数据：无数据库改动；静态 JSON 配置文件，改配置需重启后端（接 DB 时另立 spec）。
- 兼容性：仅新增端点与插槽内容，不改既有 `/api/health`、首页其他插槽与 AI 助手入口行为。
