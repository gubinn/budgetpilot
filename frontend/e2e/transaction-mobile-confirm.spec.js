import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:6060';

const categoryTree = [
  { id: 10, parentId: 0, name: '餐饮', type: 1, budgetType: 'DAILY', children: [] }
];
const accounts = [{ id: 2, name: '储蓄卡', type: 1, balance: 10000, isActive: true }];

const pending = {
  id: 1,
  type: 1,
  amount: 88,
  currency: 'CNY',
  accountId: 2,
  categoryId: 10,
  categoryName: '餐饮',
  accountName: '储蓄卡',
  merchantId: 1,
  merchantName: '示例商户',
  transactionDate: '2026-12-07',
  transactionTime: '12:00:00',
  note: '',
  tags: [],
  isConfirmed: false,
  reviewStatus: 'REVIEWED',
  reconciled: false
};

const ok = (data) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ code: 0, message: 'ok', data })
});

test('手机端待入账记录可以直接确认入账', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.addInitScript(() => {
    localStorage.setItem('token', 'e2e-token');
    localStorage.removeItem('readonly');
  });

  await page.route('**/api/v1/auth/info', r => r.fulfill(ok({
    id: 1, username: 'e2e', nickname: '测试用户', role: 'USER'
  })));
  await page.route('**/api/v1/accounts*', r => r.fulfill(ok(accounts)));
  await page.route('**/api/v1/categories/tree*', r => r.fulfill(ok(categoryTree)));
  await page.route('**/api/v1/transactions?*', r => r.fulfill(ok({ items: [pending], total: 1 })));
  await page.route('**/api/v1/transactions/summary*', r => r.fulfill(ok({
    count: 1, expense: 88, expenseCount: 1, refund: 0, refundCount: 0,
    income: 0, incomeCount: 0, transfer: 0, transferCount: 0,
    netExpense: 88, net: -88
  })));
  await page.route('**/api/v1/transactions/tags*', r => r.fulfill(ok([])));
  await page.route('**/api/v1/system/alerts', r => r.fulfill(ok([])));
  await page.route('**/api/v1/prepaid-cards/summary', r => r.fulfill(ok({ expiringSoonCount: 0 })));

  let confirmCalls = 0;
  await page.route('**/api/v1/transactions/1/confirm', r => {
    if (r.request().method() === 'POST') confirmCalls += 1;
    return r.fulfill(ok(true));
  });

  await page.goto(BASE + '/transactions');
  await page.waitForTimeout(900);

  const row = page.locator('.tx-row').first();
  await expect(row).toBeVisible();
  await expect(row.getByText('待入账')).toBeVisible();

  const confirmBtn = row.getByRole('button', { name: '确认入账' });
  await expect(confirmBtn).toBeVisible();
  await confirmBtn.click();
  await page.waitForTimeout(400);

  expect(confirmCalls).toBe(1);
  // 点确认不应该顺带打开编辑抽屉
  await expect(page.getByText('编辑交易')).toHaveCount(0);
});

test('手机端待入账记录可以删除', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.addInitScript(() => {
    localStorage.setItem('token', 'e2e-token');
    localStorage.removeItem('readonly');
  });

  await page.route('**/api/v1/auth/info', r => r.fulfill(ok({
    id: 1, username: 'e2e', nickname: '测试用户', role: 'USER'
  })));
  await page.route('**/api/v1/accounts*', r => r.fulfill(ok(accounts)));
  await page.route('**/api/v1/categories/tree*', r => r.fulfill(ok(categoryTree)));
  await page.route('**/api/v1/transactions?*', r => r.fulfill(ok({ items: [pending], total: 1 })));
  await page.route('**/api/v1/transactions/summary*', r => r.fulfill(ok({
    count: 1, expense: 88, expenseCount: 1, refund: 0, refundCount: 0,
    income: 0, incomeCount: 0, transfer: 0, transferCount: 0,
    netExpense: 88, net: -88
  })));
  await page.route('**/api/v1/transactions/tags*', r => r.fulfill(ok([])));
  await page.route('**/api/v1/system/alerts', r => r.fulfill(ok([])));
  await page.route('**/api/v1/prepaid-cards/summary', r => r.fulfill(ok({ expiringSoonCount: 0 })));

  let deleteCalls = 0;
  await page.route('**/api/v1/transactions/1', r => {
    if (r.request().method() === 'DELETE') deleteCalls += 1;
    return r.fulfill(ok(true));
  });

  await page.goto(BASE + '/transactions');
  await page.waitForTimeout(900);

  const row = page.locator('.tx-row').first();
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: '删除' }).click();
  await expect(page.getByText('删除交易')).toBeVisible();
  await page.locator('.n-dialog').getByRole('button', { name: '删除' }).click();
  await page.waitForTimeout(400);

  expect(deleteCalls).toBe(1);
});