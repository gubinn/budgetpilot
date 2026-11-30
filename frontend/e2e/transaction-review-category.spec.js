import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:6060';

// 收入复核时分类树必须能被选中并回填；覆盖 PC 与手机两条路径。
const categoryTree = [
  { id: 1324, parentId: 0, name: '房租收入', type: 2, budgetType: 'NONE', children: [] },
  {
    id: 1200, parentId: 0, name: '工资收入', type: 2, budgetType: 'NONE', children: [
      { id: 1201, parentId: 1200, name: '工资', type: 2, budgetType: 'NONE', children: [] },
      { id: 1202, parentId: 1200, name: '奖金', type: 2, budgetType: 'NONE', children: [] }
    ]
  },
  { id: 1241, parentId: 0, name: '往来款', type: 1, budgetType: 'NONE', children: [
    { id: 1242, parentId: 1241, name: '借出款', type: 1, budgetType: 'NONE', children: [] },
    { id: 1315, parentId: 1241, name: '收回借出款', type: 2, budgetType: 'NONE', children: [] }
  ] }
];

const accounts = [
  { id: 2, name: '储蓄卡', type: 1, balance: 20000, isActive: true }
];

const pendingIncome = {
  id: 1967,
  type: 2,
  amount: 3200,
  currency: 'CNY',
  accountId: 2,
  categoryId: 1324,
  categoryName: '房租收入',
  accountName: '储蓄卡',
  merchantId: 1,
  merchantName: '转入-示例对手方',
  transactionDate: '2026-11-30',
  transactionTime: '09:00:00',
  note: '示例转入 3200.00',
  tags: [],
  isConfirmed: true,
  reviewStatus: 'PENDING'
};

async function mockCommon(page) {
  await page.addInitScript(() => {
    localStorage.setItem('token', 'e2e-token');
    localStorage.removeItem('readonly');
  });
  await page.route('**/api/v1/auth/info', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 0, message: 'ok', data: { id: 1, username: 'e2e', nickname: '测试用户', role: 'USER' } })
  }));
  await page.route('**/api/v1/categories/tree*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 0, message: 'ok', data: categoryTree })
  }));
  await page.route('**/api/v1/accounts*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 0, message: 'ok', data: accounts })
  }));
  await page.route('**/api/v1/transactions?*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 0, message: 'ok', data: { items: [pendingIncome], total: 1 } })
  }));
  await page.route('**/api/v1/transactions/summary*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      code: 0,
      message: 'ok',
      data: { count: 1, netExpense: 0, expense: 0, refund: 0, income: 3200, incomeCount: 1, net: 3200, transfer: 0 }
    })
  }));
  await page.route('**/api/v1/transactions/tags*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 0, message: 'ok', data: [] })
  }));
  await page.route('**/api/v1/system/alerts', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 0, message: 'ok', data: [] })
  }));
  await page.route('**/api/v1/prepaid-cards/summary', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 0, message: 'ok', data: { expiringSoonCount: 0 } })
  }));

  let payload = null;
  await page.route('**/api/v1/transactions/1967', async route => {
    if (route.request().method() === 'PUT') {
      payload = route.request().postDataJSON();
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ code: 0, message: 'ok', data: {} })
    });
  });
  return () => payload;
}

test.describe('收入复核分类选择', () => {
  test('PC：选择实际收入后自动带出原分类并保存', async ({ page }) => {
    const getPayload = await mockCommon(page);
    await page.goto(BASE + '/transactions');
    await page.waitForTimeout(900);

    await page.getByRole('button', { name: '复核' }).click();
    await expect(page.getByText('复核交易')).toBeVisible();

    await page.getByText('实际收入（选择收入分类）').click();
    // 交易本身已带“房租收入”，应自动回填
    await expect(page.locator('.n-base-selection-label').last()).toHaveText('房租收入');

    await page.getByRole('button', { name: '保存复核' }).click();
    await page.waitForTimeout(400);

    const payload = getPayload();
    expect(payload).not.toBeNull();
    expect(payload.categoryId).toBe(1324);
    expect(payload.reviewStatus).toBe('REVIEWED');
  });

  test('PC：展开下拉后可以改选其他收入分类', async ({ page }) => {
    const getPayload = await mockCommon(page);
    await page.goto(BASE + '/transactions');
    await page.waitForTimeout(900);

    await page.getByRole('button', { name: '复核' }).click();
    await page.getByText('实际收入（选择收入分类）').click();

    // 打开分类树：下拉挂到 body，需要点选择框；default-expand-all 已展开，直接点叶子
    await page.locator('.n-base-selection').last().click();
    await page.locator('.n-tree-select-menu').getByText('奖金', { exact: true }).click();

    await page.getByRole('button', { name: '保存复核' }).click();
    await page.waitForTimeout(400);

    const payload = getPayload();
    expect(payload.categoryId).toBe(1202);
  });

  test('手机：抽屉内可以选择分类并保存', async ({ page }) => {
    const getPayload = await mockCommon(page);
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(BASE + '/transactions');
    await page.waitForTimeout(900);

    await page.locator('.review-link').first().click();
    await expect(page.getByText('复核交易')).toBeVisible();
    await page.getByText('实际收入（选择收入分类）').click();

    await expect(page.locator('.n-base-selection-label').last()).toHaveText('房租收入');
    await page.locator('.n-base-selection').last().click();
    await page.locator('.n-tree-select-menu').getByText('奖金', { exact: true }).click();

    await page.getByRole('button', { name: '保存复核' }).click();
    await page.waitForTimeout(400);

    const payload = getPayload();
    expect(payload.categoryId).toBe(1202);
    expect(payload.reviewStatus).toBe('REVIEWED');
  });
});