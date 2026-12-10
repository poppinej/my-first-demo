# homepage-city-topic-filter Specification

## Purpose

为首页提供城市与主题两个维度的筛选入口：用户选择后以 URL 查询参数作为唯一状态源，仅联动热门帖子与热门景点两个区块重新取数，其余区块保持未筛选内容，非法参数值视为未筛选。

## Requirements

### Requirement: 选项来源与全量渲染

筛选器 SHALL 从服务端城市真源（`GET /api/cities` 下发的数据）全量渲染城市组选项，从内置主题清单全量渲染主题组选项，每组独立提供「全部」态表示该维度未筛选；主题清单可由调用方覆盖。城市真源不可用时，筛选器 SHALL 隐藏城市组，仅渲染主题组与重置操作。

#### Scenario: 渲染全部选项

- **WHEN** 首页以无筛选参数的状态渲染，且城市真源返回北京、上海、成都、西安、杭州五个城市
- **THEN** 城市组显示真源的全部五个城市选项与「全部」，主题组显示内置的全部主题选项与「全部」
- **AND** 两组均无具体选项处于选中态

#### Scenario: 城市真源新增城市可见

- **WHEN** 城市真源返回含杭州的城市清单
- **THEN** 城市组渲染「杭州」选项，选中后 URL 写入 `city=hangzhou`

#### Scenario: 城市真源不可用时隐藏城市组

- **WHEN** 城市真源请求失败或返回不可用数据
- **THEN** 城市组不渲染，主题组与重置操作正常可用
- **AND** URL 中的 `city` 参数不透传给热门帖子与热门景点请求

### Requirement: 选择写入 URL 查询参数

用户选择城市或主题时，筛选器 SHALL 将对应值以 kebab-case 写入 URL 查询参数 `city` / `topic`，保留 URL 中其他查询参数；两个维度 MUST 可同时存在；选择「全部」SHALL 移除该维度对应的参数。

#### Scenario: 选择城市

- **WHEN** 用户在无筛选参数的首页选中城市「北京」
- **THEN** URL 变为含 `?city=beijing`
- **AND** 热门帖子与热门景点两个区块以 `city=beijing` 重新取数并刷新

#### Scenario: 选择主题

- **WHEN** 用户在无筛选参数的首页选中主题「美食」
- **THEN** URL 变为含 `?topic=food`
- **AND** 热门帖子与热门景点两个区块以 `topic=food` 重新取数并刷新

#### Scenario: 双维度并存

- **WHEN** 当前 URL 为 `?city=beijing`，用户再选中主题「美食」
- **THEN** URL 变为 `?city=beijing&topic=food`
- **AND** 两个联动区块携带两个参数重新取数

#### Scenario: 保留其余查询参数

- **WHEN** 当前 URL 为 `?from=nav`，用户选中城市「北京」
- **THEN** URL 变为 `?from=nav&city=beijing`
- **AND** `from` 参数未被丢弃

#### Scenario: 选择全部清除该维度

- **WHEN** 当前 URL 为 `?city=beijing&topic=food`，用户把城市切回「全部」
- **THEN** URL 变为 `?topic=food`
- **AND** 两个联动区块按仅 `topic=food` 重新取数

### Requirement: 重置清除筛选参数

筛选器 SHALL 提供重置操作，一键移除 `city` 与 `topic` 两个参数并恢复未筛选取数；两个维度都未选中时，重置操作 MUST NOT 可触发。

#### Scenario: 重置恢复未筛选

- **WHEN** 当前 URL 为 `?city=beijing&topic=food`，用户触发重置
- **THEN** URL 中不再包含 `city` 与 `topic`
- **AND** 两个联动区块恢复默认取数

#### Scenario: 无筛选时重置不可用

- **WHEN** URL 中不含 `city` 与 `topic`
- **THEN** 重置操作处于不可用状态
- **AND** 键盘聚焦无法触发重置

### Requirement: 联动范围锁定

筛选参数变化时，仅热门帖子与热门景点两个区块 SHALL 带参重新取数；运营卡片、AI 入口、平台导航等其余区块 MUST NOT 携带筛选参数，内容保持不变。

#### Scenario: 运营卡片不联动

- **WHEN** 首页 URL 含 `city=beijing`
- **THEN** 运营卡片请求不包含 `city` 与 `topic`
- **AND** 运营卡片内容与未筛选时一致

#### Scenario: 其余区块不联动

- **WHEN** 首页 URL 含 `topic=food`
- **THEN** 平台导航与 AI 入口的内容保持不变

### Requirement: 非法参数值按未筛选处理

URL 中 `city` / `topic` 的值不在选项清单内时，筛选器 SHALL 将该维度视为未筛选，页面 MUST NOT 把该值拼入热门帖子或热门景点的请求。

#### Scenario: 非法城市不选中

- **WHEN** 用户访问 `/?city=atlantis`
- **THEN** 城市组处于「全部」态，没有任何具体城市被选中

#### Scenario: 非法值不进入请求

- **WHEN** 用户访问 `/?city=atlantis`
- **THEN** 热门帖子与热门景点的请求均不包含 `city` 参数
- **AND** 两个区块按未筛选状态展示内容

#### Scenario: 合法与非法并存

- **WHEN** 用户访问 `/?city=beijing&topic=not-a-topic`
- **THEN** 城市组选中「北京」，主题组处于「全部」态
- **AND** 两个联动请求仅携带 `city=beijing`

### Requirement: 首页装配位置

首页 SHALL 在骨架中「运营卡片之后、热门帖子之前」的筛选器位置渲染城市/主题筛选器，该位置 MUST NOT 再渲染骨架占位。

#### Scenario: 首页渲染筛选器

- **WHEN** 首页加载完成
- **THEN** 城市与主题筛选器出现在运营卡片与热门帖子之间
- **AND** 该位置不出现骨架占位块

### Requirement: 移动端布局与可访问性

筛选器 SHALL 采用 mobile-first 布局：视口宽度小于 768px 时两组筛选纵向堆叠并各自全宽，无横向溢出；每个筛选控件 MUST 带可读标签且可键盘操作。

#### Scenario: 移动端纵向堆叠

- **WHEN** 视口宽度小于 768px
- **THEN** 城市与主题两组筛选纵向堆叠，各自占满可用宽度
- **AND** 页面无横向滚动

#### Scenario: 键盘可操作

- **WHEN** 用户使用键盘聚焦筛选控件
- **THEN** 控件可获得焦点，并可通过键盘打开选项列表完成选择
