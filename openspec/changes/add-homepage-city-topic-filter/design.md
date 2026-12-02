# Design

## Context

- 首页 `frontend/app/page.tsx` 是 async server component，已从 `searchParams` 取 `city` / `topic` 并传给 `HotPosts`、`TopAttractions`；`HomeShell` 已有 `cityTopicFilter` 插槽，空插槽渲染 `Skeleton`（见 `frontend/components/home/home-shell.tsx`）。
- `frontend/components/ui/select.tsx` 是 Radix Select 封装（受控 `value` / `onValueChange`），Trigger 默认 `w-fit`，需要外部类名改为全宽；`button.tsx` 提供 `outline` / `sm` 等变体。
- 单元测试为 Vitest + Testing Library，无 `@testing-library/user-event`；`vitest.setup.ts` 目前只做 cleanup。`hero.test.tsx` 已确立 `vi.hoisted` + `vi.mock('next/navigation')` 的导航断言范式，`hot-posts.test.tsx` 确立「`await` 调用 server component 后 render」的范式。
- 后端 `/api/home/hot-posts` 与 `/api/home/attractions` 已支持 `city` / `topic`，非 kebab-case 值会返回 400（见已有 `homepage-hot-posts` / `homepage-top-attractions` 规格）。
- 需求见 `specs/homepage-city-topic-filter/spec.md`，动机与边界见 `proposal.md`。

## Goals / Non-Goals

**Goals:**

- URL 查询参数是筛选状态的唯一真源，服务端组件无需客户端状态即可重取数。
- 选项常量与「值是否合法」的判定只写一处，服务端页面与客户端筛选器共用。
- 非法参数值不触达后端：既不被筛选器选中，也不拼入两个联动区块的请求。
- 全部行为可在 jsdom 中离线测试，不依赖真实导航与网络。

**Non-Goals:**

- 不做筛选触发的 loading / 过渡反馈（Next 路由 pending 态留待后续单元）。
- 不做 URL 规范化重定向（非法值保留在地址栏，只按未筛选处理）。
- 不改 `select.tsx` 的 `from 'cn'` 引用与 `lib/utils.ts` 现状（`cn` 是 npm 包重新导出，合法）。
- 不做选项清单 API 化、其余区块联动、SEO 元数据改写（见 proposal 的 Out of Scope）。

## Decisions

### D1：客户端组件 + `useRouter().push` 写 URL

`city-topic-filter.tsx` 标记 `'use client'`，用 `useRouter()` + `usePathname()` + `useSearchParams()` 构造新 URL：先复制当前 `URLSearchParams`，再 `set` / `delete` `city`、`topic`，最后 `router.push(pathname + '?' + params)`。

- 否决本地 `useState` 驱动：两个联动区块是 server component，状态在客户端会导致需要客户端取数或 context，破坏现有「URL → 服务端取数」模式。
- 否决 `router.replace`：筛选应当可用浏览器后退撤销，`push` 保留历史；docs 允许二者。
- 否决用 `<Link>` 包裹选项：Radix Select 需要受控值与可选项语义，套锚点会产生无效的嵌套交互语义。

### D2：`filter-options.ts` 作为常量与校验的单一来源

同目录新增 `filter-options.ts`，纯数据模块（不加 `'use client'`，server / client 均可导入）：

- `FilterOption { value: string; label: string }`
- `CITIES`：`beijing` 北京、`shanghai` 上海、`chengdu` 成都、`xian` 西安
- `TOPICS`：`food` 美食、`history` 历史、`nature` 自然、`city-walk` 城市漫步
- `ALL_VALUE = 'all'`：Select 的「全部」哨兵值（Radix 不允许空字符串 value）
- `isKnownValue(value: string | undefined, options: FilterOption[]): value is string`

页面与服务端校验、客户端选中态共用同一份清单，避免两处漂移。

### D3：`page.tsx` 负责拦截非法值

`page.tsx` 在 `pickParam` 之后用 `isKnownValue` 校验：非法值置为 `undefined`，再同时传给 `CityTopicFilter` 的 `selectedCity` / `selectedTopic` 与两个内容区块。

- 否决在 `HotPosts` / `TopAttractions` 内部校验：两个区块各自重复，筛选器选中态仍要单独处理，同一规则出现三处。
- 否决服务端重定向清理非法参数：多一次导航，且违反「非法值按未筛选处理、不改写 URL」的最小行为。
- 已知影响：此前非法值会传给后端并触发 400 → 空态降级；现在不再发请求，直接按未筛选展示。

### D4：受控 Select + 哨兵值表达「全部」

两组 Select 均为受控：`value={selectedCity ?? ALL_VALUE}`；`onValueChange` 收到 `ALL_VALUE` 时 `delete('city')`，否则 `set('city', value)`。选中态直接由 props 决定，不在组件内另存副本。

### D5：重置按钮在无筛选时禁用

重置使用 `ui/button.tsx`（`variant="outline"`、`size="sm"`），`disabled={!selectedCity && !selectedTopic}`；点击时 `delete` 两个参数并 `push`。禁用态即规格中「无筛选时重置不可用」的可观察证据。

### D6：中文标签、kebab-case 值

`label` 用中文（与全站中文 UI 一致），`value` 保持 kebab-case 并与后端演示数据取值一致（`beijing`、`food` 等）。docs 中的英文 label 按占位示意处理，这是口径假设，记录在此而不改动 docs。

### D7：Radix Select 的 jsdom 支撑

Radix Select 在 jsdom 中打开菜单需要 `Element.prototype.hasPointerCapture` / `releasePointerCapture` / `scrollIntoView`。统一在 `vitest.setup.ts` 注入最小桩，测试内用 `fireEvent.click` 打开 Trigger、`fireEvent.click` 选择 `role="option"`。

- 否决新增 `@testing-library/user-event`：只为本次交互引入依赖，`fireEvent` 已能覆盖。
- 否决用原生 `<select>`：docs 明确要求 shadcn/ui Select。

### D8：URL 构造函数保证断言稳定

组件内统一用 `new URLSearchParams(currentQuery)` 复制后增删，再 `params.toString()` 生成查询串；测试断言 `pushMock` 收到的完整字符串（如 `/?from=nav&city=beijing`、`/?city=beijing&topic=food`）。保留参数在前、新增参数在后，删除不重排。

### D9：页面级测试用桩替换内容区块

新增 `frontend/app/page.test.tsx`：`vi.mock` 五个与筛选无关的区块（Hero、PlatformNav、OpsCards、HotPosts、TopAttractions、AiEntry 中的必要项）为输出 props 的轻量桩，保留真实 `CityTopicFilter` 与 `HomeShell`，`await HomePage({ searchParams })` 后断言：

- 筛选器出现在「运营卡片」与「热门帖子」之间，插槽不再渲染骨架；
- 合法值原样透传给两个内容区块；
- 非法值被替换为 `undefined`（不透传）。

各区块自身行为仍由既有测试覆盖，页面测试只验证装配与参数边界。

## Risks / Trade-offs

- Radix Select 在 jsdom 缺少指针 API 会导致菜单打不开 → 在 `vitest.setup.ts` 统一注入三个桩，并在 RED 阶段先验证测试能真实打开菜单。
- 静默忽略非法值，用户可能误以为 URL 生效 → 筛选控件回落「全部」即是可见反馈；不做重定向，接受该取舍。
- `push` 触发 RSC 重取数，慢网络下页面无 loading 提示 → 本次不做 pending UI，记录为后续单元候选。
- 页面级测试用桩替换区块，与真实集成存在偏差 → 完成前补浏览器目检（桌面 + 移动视口，含非法参数与重置路径）。
- 哨兵值 `all` 未来若与真实城市值冲突 → 哨兵只在 `filter-options.ts` 定义且校验函数不含它，冲突时单点改值。
- 常量只含 4 城 4 主题，后端演示数据中其他城市不出现在选项里 → 符合当前产品占位的定位，记录假设，不扩表。

## Migration Plan

- 无数据库与后端变更，无 API 契约变更；前端一次性发布。
- 回滚：还原 `app/page.tsx`（移除 `cityTopicFilter` 与校验）并删除 `city-topic-filter.tsx`、`filter-options.ts` 及其测试、`vitest.setup.ts` 的 polyfill；`HomeShell` 的筛选插槽回到骨架占位，URL 契约不变，旧链接仍可访问。
- 兼容性：合法参数行为与现状一致；非法参数由「后端 400 → 空态」变为「前端忽略 → 未筛选内容」，属于行为收紧但不破坏既有 URL。

## Open Questions

无。选项清单的最终定稿属产品后续决定，只替换常量内容，不改变本次结构与契约。
