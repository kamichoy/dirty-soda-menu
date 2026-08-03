# Dirty Soda Bar

一个点单 + 做法卡片 + 吧台看板的小站点。

**线上地址**

| | |
| --- | --- |
| 点单页 | <https://dirty-soda-menu.pages.dev/> |
| 吧台看板 | <https://dirty-soda-menu.pages.dev/board.html> |
| 夏日版直达 | <https://dirty-soda-menu.pages.dev/?menu=summer> |

托管在 Cloudflare Pages，推到 GitHub `main` 分支就会自动重新部署。

## 文件结构

```
index.html              点单页（只有结构，没有内容和样式）
board.html              吧台看板（密码进入）
assets/
  styles.css            全部 UI 样式（两个页面共用）
  app.js                全部交互逻辑
menus/
  index.json            菜单清单 —— 决定顶部切换器有哪几套
  classic.json          经典版菜单
  summer.json           夏日限定菜单
functions/api/
  orders.js             POST 下单 / GET 订单列表
  orders/[id].js        PATCH 改状态 / DELETE 删除
```

**改菜单只动 `menus/` 里的 JSON，不用碰 html/css/js。**

---

## 怎么加一套新菜单

1. 复制 `menus/classic.json` → `menus/christmas.json`，改里面的内容。
2. 在 `menus/index.json` 的 `menus` 数组里加一行：

```json
{ "id": "christmas", "name": "圣诞版", "nameEn": "Holiday", "file": "christmas.json" }
```

3. 想让哪套默认打开，就把 `"default"` 改成对应 id。
4. 推到 GitHub，Cloudflare 自动部署，一两分钟后生效。

旧菜单不用删 —— 留在数组里，顶部切换器随时能切回去。也可以直接发链接给不同场合：
<https://dirty-soda-menu.pages.dev/?menu=christmas>

### 菜单 JSON 字段说明

| 字段 | 说明 |
| --- | --- |
| `hero.title` / `titleAccent` | 首屏大标题两行，第二行是粉色 |
| `hero.note` | 标题下的一句话 |
| `rules.maxPumps` | 糖浆总泵数上限 |
| `rules.maxFresh` | 鲜果最多选几种 |
| `rules.maxJuice` | 单个「果汁类」最多几份 |
| `sections` | 两个板块的标题 / 英文标签 / 说明文字 |
| `steps` | 四个步骤的序号、中英标题、默认提示文字 |
| `bases` / `syrups` / `fresh` / `tops` | 各类配料，字段见下 |
| `signatures` | 招牌特调，引用上面配料的 `k` |

配料字段：`k`（唯一 id）、`zh`、`en`、`note`、`c`（**必须是 6 位十六进制色**，用于杯子分层）。
糖浆可加 `"free": true` 表示不计入泵数上限（比如果汁），`"unit"` 改计量单位，`"pill"` 加小标签。

---

## Cloudflare 设置

站点已经部署好了。但订单功能是这次新加的，需要在 Cloudflare 后台补两个绑定，**否则看板和下单会报错**。

打开 Cloudflare Dashboard → **Workers & Pages** → **dirty-soda-menu**。

### 1. 建 KV 存订单

左侧 **Storage & Databases → KV → Create namespace**，名字随便填（例如 `dirty-soda-orders`）。

回到 `dirty-soda-menu` 项目 → **Settings → Bindings → Add → KV namespace**：

- Variable name：**`ORDERS`**（必须叫这个，代码里写死的）
- KV namespace：选刚建的那个
- Production 和 Preview 两个环境都加一遍

### 2. 设看板密码

**Settings → Variables and Secrets → Add → 类型选 Secret**：

- Name：**`BOARD_KEY`**
- Value：你自己定的密码

同样 Production / Preview 都设。

### 3. 重新部署

绑定不会对已有部署生效，要去 **Deployments → 最新一条 → 右侧 ⋯ → Retry deployment**。

弄完打开 <https://dirty-soda-menu.pages.dev/board.html>，输入 `BOARD_KEY` 就能看到订单了（浏览器会记住，不用每次输）。

### 检查有没有配好

浏览器打开 <https://dirty-soda-menu.pages.dev/api/orders>：

- 看到 `{"error":"密码不对"}` → **配好了**（没带密码被挡住是对的）
- 看到 `{"error":"KV 未绑定（ORDERS）"}` → KV 那步没成，或者没 Retry deployment
- 404 → `functions/` 还没推上去

> Pages 项目如果当初设了 Build output directory，确认它是 `/`（根目录）。设成别的目录会导致 `functions/` 不被识别。

---

## 看板怎么用

三列：**新单 → 制作中 → 完成**。每张卡片上点按钮流转，不用拖拽（手机上更好按）。

- 「看做法」展开完整步骤，照着做
- 每 8 秒自动刷新，新单会有提示音和横幅
- 「清掉已完成」批量删除已完成的单
- 订单在 KV 里保存 30 天后自动过期（改 `functions/api/orders.js` 里的 `KEEP_DAYS`）

---

## 分享按钮

做法卡片上的绿色按钮：

- 手机（iOS / Android）走系统分享面板 —— 微信、短信、WhatsApp 随便选
- 电脑上浏览器不支持系统分享，按钮自动变成「复制配方」，复制成纯文本

---

## 本地预览

页面用 `fetch` 读 JSON，**不能直接双击 index.html**（会报 CORS）。起个本地服务器：

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080
```

这样只能测点单和分享，「下单」会报错 —— 因为本地没跑 Functions，属正常。想连后端一起测：

```bash
npx wrangler pages dev . --kv ORDERS --binding BOARD_KEY=test123
```

然后开 <http://localhost:8788> 和 <http://localhost:8788/board.html>（密码 `test123`）。这套用的是本地临时 KV，跟线上订单互不影响。
