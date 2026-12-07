import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:6060';

const categoryTree = [
  {
    id: 1, parentId: 0, name: '餐饮', type: 1, budgetType: 'DAILY', children: [
      { id: 11, parentId: 1, name: '外卖', type: 1, budgetType: 'DAILY', children: [] },
      { id: 12, parentId: 1, name: '堂食', type: 1, budgetType: 'DAILY', children: [] }
    ]
  }
];
const accounts = [{ id: 2, name: '储蓄卡', type: 1, balance: 10000, isActive: true }];

const ok = (data) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ code: 0, message: 'ok', data })
});

async function setup(page) {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.addInitScript(() => {
    localStorage.setItem('token', 'e2e-token');
    localStorage.removeItem('readonly');
  });
  // 兜底：未单独 mock 的接口返回空数据，避免真实后端 401 把登录态清掉
  await page.route('**/api/v1/**', r => r.fulfill(ok(null)));
  await page.route('**/api/v1/auth/info', r => r.fulfill(ok({
    id: 1, username: 'e2e', nickname: '测试用户', role: 'USER'
  })));
  await page.route('**/api/v1/accounts*', r => r.fulfill(ok(accounts)));
  await page.route('**/api/v1/categories/tree*', r => r.fulfill(ok(categoryTree)));
  await page.route('**/api/v1/system/alerts', r => r.fulfill(ok([])));
  await page.route('**/api/v1/system/currencies', r => r.fulfill(ok(['CNY'])));
  await page.route('**/api/v1/prepaid-cards/summary', r => r.fulfill(ok({ expiringSoonCount: 0 })));
  await page.route('**/api/v1/transactions/summary*', r => r.fulfill(ok({
    count: 0, expense: 0, expenseCount: 0, refund: 0, refundCount: 0,
    income: 0, incomeCount: 0, transfer: 0, transferCount: 0,
    netExpense: 0, net: 0
  })));
  await page.route('**/api/v1/transactions/tags*', r => r.fulfill(ok([])));
  await page.route('**/api/v1/transactions?*', r => r.fulfill(ok({ items: [], total: 0 })));
  await page.route('**/api/v1/merchants?*', r => r.fulfill(ok([])));
  await page.route('**/api/v1/merchants/page*', r => r.fulfill(ok({ items: [], total: 0 })));
  await page.route('**/api/v1/recurring-rules*', r => r.fulfill(ok([])));
  await page.route('**/api/v1/alert-rules', r => r.fulfill(ok([])));
}

test.describe('手机端动作对齐', () => {
  test('“更多功能”菜单可以进入商户/周期/预警/设置', async ({ page }) => {
    await setup(page);
    await page.goto(BASE + '/dashboard');
    await expect(page.locator('.mobile-header')).toBeVisible();
    await page.getByRole('button', { name: '更多功能' }).click();
    await expect(page.getByText('商户管理')).toBeVisible();
    await expect(page.getByText('周期交易')).toBeVisible();
    await expect(page.getByText('预警规则')).toBeVisible();
    await expect(page.getByText('系统设置')).toBeVisible();

    await page.getByText('商户管理').click();
    await expect(page).toHaveURL(/\/merchants/);
  });

  test('手机端可以一键合并重复商户', async ({ page }) => {
    await setup(page);
    let consolidateCalls = 0;
    await page.route('**/api/v1/merchants/consolidate', r => {
      consolidateCalls += 1;
      return r.fulfill(ok({ groups: 1, mergedGroups: 1, deleted: 0 }));
    });

    await page.goto(BASE + '/merchants');
    await expect(page.getByRole('button', { name: '合并重复商户' })).toBeVisible();
    await page.getByRole('button', { name: '合并重复商户' }).click();
    await expect(page.getByText('合并重复商户').first()).toBeVisible();
    await page.locator('.n-dialog').getByRole('button', { name: '开始合并' }).click();
    await page.waitForTimeout(500);

    expect(consolidateCalls).toBe(1);
  });

  test('手机端可以合并分类', async ({ page }) => {
    await setup(page);
    let mergeUrl = null;
    await page.route('**/api/v1/categories/*/merge/*', r => {
      mergeUrl = r.request().url();
      return r.fulfill(ok(true));
    });

    await page.goto(BASE + '/categories');
    await expect(page.getByRole('button', { name: '合并分类' })).toBeVisible();
    await page.getByRole('button', { name: '合并分类' }).click();
    await expect(page.getByText('源分类（合并后停用）')).toBeVisible();

    const sourceItem = page.locator('.n-form-item').filter({ hasText: '源分类' }).first();
    const targetItem = page.locator('.n-form-item').filter({ hasText: '目标分类' }).first();
    await sourceItem.locator('.n-base-selection').click();
    await sourceItem.locator('input').fill('外卖');
    await page.keyboard.press('Enter');
    await targetItem.locator('.n-base-selection').click();
    await targetItem.locator('input').fill('堂食');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: '合并', exact: true }).click();
    await page.waitForTimeout(500);

    expect(mergeUrl).not.toBeNull();
  });

  test('手机端预警规则支持卡券到期提醒', async ({ page }) => {
    await setup(page);
    let payload = null;
    await page.route('**/api/v1/alert-rules', async r => {
      if (r.request().method() === 'POST') {
        payload = r.request().postDataJSON();
        return r.fulfill(ok(true));
      }
      return r.fulfill(ok([]));
    });

    await page.goto(BASE + '/alert-rules');
    await expect(page.getByRole('button', { name: '新增规则' })).toBeVisible();
    await page.getByRole('button', { name: '新增规则' }).click();

    await page.getByPlaceholder('请输入规则名称').fill('卡券到期');
    const typeItem = page.locator('.n-form-item').filter({ hasText: '规则类型' }).first();
    await typeItem.locator('.n-base-selection').click();
    await page.getByText('卡券到期提醒', { exact: true }).click();
    await expect(page.getByPlaceholder('到期前多少天先提醒一次')).toBeVisible();

    const advance = page.locator('.n-form-item').filter({ hasText: '提前天数' }).first();
    await advance.locator('input').fill('7');
    await page.getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(500);

    expect(payload).not.toBeNull();
    expect(payload.type).toBe(10);
    expect(JSON.parse(payload.config).advance_days).toBe(7);
  });

  test('手机端周期交易的分类选择保留层级', async ({ page }) => {
    await setup(page);
    await page.goto(BASE + '/recurring');
    await expect(page.getByRole('button', { name: '新增规则' })).toBeVisible();
    await page.getByRole('button', { name: '新增规则' }).click();

    const categoryItem = page.locator('.n-form-item').filter({ hasText: '分类' }).first();
    await categoryItem.locator('.n-base-selection').click();
    await expect(page.getByText('外卖', { exact: true })).toBeVisible();
    await expect(page.getByText('堂食', { exact: true })).toBeVisible();
  });
});