import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:6060';

// 这些是 UI 回归用例：统一 mock 接口、注入登录态，不依赖真实账号和真实数据，
// 也不会向线上账本写入测试交易。
const user = { id: 1, username: 'e2e', nickname: '测试用户', role: 'USER' };

const categoryTree = [
  { id: 10, parentId: 0, name: '餐饮', type: 1, budgetType: 'DAILY', children: [] },
  { id: 161, parentId: 0, name: '工资', type: 2, budgetType: 'NONE', children: [] }
];

const accounts = [
  { id: 2, name: '储蓄卡', type: 1, balance: 10000, isActive: true }
];

const transactions = [
  {
    id: 1937,
    type: 1,
    amount: 88,
    currency: 'CNY',
    accountId: 2,
    categoryId: 10,
    categoryName: '餐饮',
    accountName: '储蓄卡',
    merchantName: '茶餐厅',
    transactionDate: '2026-11-24',
    transactionTime: '12:00:00',
    note: '',
    tags: [],
    isConfirmed: true,
    reviewStatus: 'REVIEWED',
    reconciled: false
  }
];

const summary = {
  count: 1, expense: 88, expenseCount: 1, refund: 0, refundCount: 0,
  income: 0, incomeCount: 0, transfer: 0, transferCount: 0,
  netExpense: 88, net: -88
};

const monthlyData = {
  period: { label: '2026年11月', startDate: '2026-11-01', endDate: '2026-11-30', days: 30, partialMonth: true },
  kpis: { income: 0, expense: 88, expenseAll: 88, net: -88, savingsRate: 0, avgDaily: 2.93, transactionCount: 1 },
  scopes: [
    { scope: 'DAILY', amount: 88, share: 100, count: 1 },
    { scope: 'FIXED', amount: 0, share: 0, count: 0 },
    { scope: 'SPECIAL', amount: 0, share: 0, count: 0 }
  ],
  categories: [
    { categoryId: 10, name: '餐饮', color: '#f97316', scope: 'DAILY', amount: 88, share: 100, count: 1, children: [] }
  ],
  trend: [],
  daily: [],
  merchants: [],
  budget: { exists: false, items: [] },
  annualBudget: { items: [] },
  accounts: { netWorth: 0, assets: 0, liabilities: 0, groups: [], accounts: [], netWorthTrend: [] },
  dataStates: { budgetMissing: true, partialMonth: true, multiCurrency: false, noData: false },
  insights: []
};

const ok = (data) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ code: 0, message: 'ok', data })
});

async function preparePage(page) {
  await page.addInitScript(() => {
    localStorage.setItem('token', 'e2e-token');
    localStorage.removeItem('readonly');
  });

  // 兜底：未单独 mock 的 GET 返回空列表，页面不会打到真实后端
  await page.route('**/api/v1/**', route => {
    if (route.request().method() !== 'GET') return route.fulfill(ok(null));
    return route.fulfill(ok([]));
  });

  await page.route('**/api/v1/auth/info', route => route.fulfill(ok(user)));
  await page.route('**/api/v1/accounts*', route => route.fulfill(ok(accounts)));
  await page.route('**/api/v1/accounts/total-assets', route => route.fulfill(ok({
    totalAssets: 10000, totalLiabilities: 0, netWorth: 10000, groups: []
  })));
  await page.route('**/api/v1/categories/tree*', route => route.fulfill(ok(categoryTree)));
  await page.route('**/api/v1/categories*', route => route.fulfill(ok(categoryTree)));
  await page.route('**/api/v1/transactions/summary*', route => route.fulfill(ok(summary)));
  await page.route('**/api/v1/transactions/tags*', route => route.fulfill(ok([])));
  await page.route('**/api/v1/transactions/ext-keys*', route => route.fulfill(ok([])));
  await page.route('**/api/v1/transactions?*', route => route.fulfill(ok({
    items: transactions, total: transactions.length
  })));
  await page.route('**/api/v1/transactions', async route => {
    if (route.request().method() === 'POST') {
      return route.fulfill({ status: 201, contentType: 'application/json',
        body: JSON.stringify({ code: 0, message: 'ok', data: { id: 2001 } }) });
    }
    return route.fulfill(ok({ items: transactions, total: transactions.length }));
  });
  await page.route('**/api/v1/system/alerts', route => route.fulfill(ok([{ id: 1, message: '测试预警' }])));
  await page.route('**/api/v1/system/currencies', route => route.fulfill(ok(['CNY'])));
  await page.route('**/api/v1/system/config*', route => route.fulfill(ok({})));
  await page.route('**/api/v1/prepaid-cards/summary', route => route.fulfill(ok({ expiringSoonCount: 0 })));
  await page.route('**/api/v1/alert-rules', route => route.fulfill(ok([])));
  await page.route('**/api/v1/reports/overview*', route => route.fulfill(ok(monthlyData)));
  await page.route('**/api/v1/reports/monthly-summary*', route => route.fulfill(ok({
    month: '2026-11', totalIncome: 0, totalExpense: 88, balance: -88,
    categoryShares: [], categorySharesExcludingFixed: []
  })));
  await page.route('**/api/v1/reports/merchant-distribution*', route => route.fulfill(ok({
    merchantShares: [], merchantSharesExcludingFixed: []
  })));
  await page.route('**/api/v1/reports/trend*', route => route.fulfill(ok([])));
  await page.route('**/api/v1/budgets/*/progress', route => route.fulfill(ok(null)));
  await page.route('**/api/v1/budgets/fixed-summary*', route => route.fulfill(ok([])));
  await page.route('**/api/v1/annual-budgets/*/progress', route => route.fulfill(ok(null)));
  await page.route('**/api/v1/merchants*', route => route.fulfill(ok({ items: [], total: 0 })));
}

test.describe('BUGFIX 回归测试', () => {

  // ============ BUG-1: 日期快捷筛选 ============
  test('日期快捷筛选 - 选择本月后列表仍正常', async ({ page }) => {
    await preparePage(page);
    await page.goto(BASE + '/transactions');
    await page.waitForTimeout(800);

    await page.getByRole('button', { name: '本月', exact: true }).click();
    await page.waitForTimeout(400);

    await expect(page).toHaveURL(/\/transactions/);
    await expect(page.locator('.q-chip.active').first()).toContainText('本月');
    await expect(page.locator('.n-data-table').first()).toBeVisible();
  });

  // ============ BUG-2: 类型筛选 auto-apply ============
  test('类型快捷筛选 - 选择支出后 chip 高亮且列表保留', async ({ page }) => {
    await preparePage(page);
    await page.goto(BASE + '/transactions');
    await page.waitForTimeout(800);

    await page.getByRole('button', { name: '支出', exact: true }).click();
    await page.waitForTimeout(400);

    await expect(page).toHaveURL(/\/transactions/);
    await expect(page.locator('.q-chip.active').filter({ hasText: '支出' })).toBeVisible();
    await expect(page.locator('.n-data-table').first()).toBeVisible();
  });

  // ============ BUG-3: 报表页月份切换 ============
  test('报表页切换月份应自动刷新数据', async ({ page }) => {
    await preparePage(page);
    let overviewCalls = 0;
    await page.unroute('**/api/v1/reports/overview*');
    await page.route('**/api/v1/reports/overview*', route => {
      overviewCalls += 1;
      return route.fulfill(ok(monthlyData));
    });

    await page.goto(BASE + '/reports');
    await expect(page.locator('.rp-filter-month').first()).toBeVisible({ timeout: 8000 });
    await expect.poll(() => overviewCalls).toBeGreaterThanOrEqual(1);

    await page.locator('.rp-filter-month').first().click();
    await page.locator('.n-base-select-option').first().click();
    await page.waitForTimeout(800);

    await expect.poll(() => overviewCalls).toBeGreaterThanOrEqual(2);
    await expect(page).toHaveURL(/\/reports/);
  });

  // ============ BUG-5: 预警入口 ============
  test('顶部预警角标应存在', async ({ page }) => {
    await preparePage(page);
    await page.goto(BASE + '/dashboard');
    await page.waitForTimeout(800);

    await expect(page.locator('.n-badge').first()).toBeVisible({ timeout: 5000 });
  });

  // ============ CRITICAL: 布局页重复声明 ============
  test('桌面端布局页不应崩溃', async ({ page }) => {
    await preparePage(page);
    await page.goto(BASE + '/dashboard');
    await page.waitForTimeout(800);

    await expect(page.locator('.n-layout-sider').first()).toBeVisible({ timeout: 5000 });
    await expect(page.locator('.n-menu').first()).toBeVisible({ timeout: 3000 });
  });

  // ============ CRITICAL: 预警规则页 ============
  test('预警规则页面应正常加载', async ({ page }) => {
    await preparePage(page);
    await page.goto(BASE + '/alert-rules');
    await page.waitForTimeout(800);

    await expect(page.getByText('预警规则管理', { exact: true })).toBeVisible({ timeout: 5000 });
  });

  // ============ HIGH: 移动端预算页 ============
  test('移动端预算页应正常渲染', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await preparePage(page);
    await page.goto(BASE + '/budget');
    await page.waitForTimeout(800);

    await expect(page).toHaveURL(/\/budget/);
    await expect(page.getByText('月度', { exact: true })).toBeVisible({ timeout: 5000 });
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  // ============ HIGH: 移动端交易表单校验 ============
  test('移动端新增交易 - 空表单提交应被拦截', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await preparePage(page);
    await page.goto(BASE + '/transactions/add');
    await page.waitForTimeout(800);

    await page.getByRole('button', { name: '提交交易' }).click();
    await page.waitForTimeout(500);

    await expect(page).toHaveURL(/\/transactions\/add/);
    await expect(page.getByText('请输入金额', { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  // ============ 综合: 导航到所有页面 ============
  test('所有主页面应可正常导航', async ({ page }) => {
    await preparePage(page);

    const pages = [
      { url: '/dashboard' },
      { url: '/accounts' },
      { url: '/transactions' },
      { url: '/categories' },
      { url: '/merchants' },
      { url: '/budget' },
      { url: '/reports' },
      { url: '/settings' }
    ];

    for (const p of pages) {
      await page.goto(BASE + p.url);
      await page.waitForTimeout(300);
      await expect(page).toHaveURL(new RegExp(p.url.slice(1)));
    }
  });

  // ============ 综合: 完整交易流程（mock 写入） ============
  test('新增支出交易 - 提交请求包含金额/账户/分类', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await preparePage(page);

    let posted = null;
    await page.unroute('**/api/v1/transactions');
    await page.route('**/api/v1/transactions', async route => {
      if (route.request().method() === 'POST') {
        posted = route.request().postDataJSON();
        return route.fulfill({ status: 201, contentType: 'application/json',
          body: JSON.stringify({ code: 0, message: 'ok', data: { id: 2001 } }) });
      }
      return route.fulfill(ok({ items: transactions, total: transactions.length }));
    });

    await page.goto(BASE + '/transactions/add');
    await page.waitForTimeout(800);

    await page.locator('input[placeholder="0.00"]').fill('50');

    // 账户
    await page.locator('.n-form-item').filter({ hasText: '账户' }).first()
      .locator('.n-base-selection').click();
    await page.locator('.n-base-select-option').first().click();

    // 分类（级联选择器）
    await page.locator('.n-form-item').filter({ hasText: '分类' }).first()
      .locator('.n-base-selection').click();
    await page.getByText('餐饮', { exact: true }).last().click();

    await page.getByRole('button', { name: '提交交易' }).click();
    await expect.poll(() => posted).not.toBeNull();

    expect(posted.type).toBe(1);
    expect(Number(posted.amount)).toBe(50);
    expect(posted.accountId).toBe(2);
    expect(posted.categoryId).toBe(10);

    await expect(page).toHaveURL(/\/transactions$/);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  // ============ 综合: 报表筛选变化会重新拉取 ============
  test('报表页切换对比范围应重新拉取数据', async ({ page }) => {
    await preparePage(page);
    let calls = 0;
    await page.unroute('**/api/v1/reports/overview*');
    await page.route('**/api/v1/reports/overview*', route => {
      calls += 1;
      return route.fulfill(ok(monthlyData));
    });

    await page.goto(BASE + '/reports');
    await expect(page.locator('.rp-filter-compare').first()).toBeVisible({ timeout: 8000 });
    await expect.poll(() => calls).toBeGreaterThanOrEqual(1);

    await page.locator('.rp-filter-compare').first().click();
    await page.locator('.n-base-select-option').nth(1).click();
    await page.waitForTimeout(800);

    await expect.poll(() => calls).toBeGreaterThanOrEqual(2);
    await expect(page).toHaveURL(/compare=/, { timeout: 5000 });
  });
});