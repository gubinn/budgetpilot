import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:6060';

const categoryTree = [
  { id: 10, parentId: 0, name: '餐饮', type: 1, budgetType: 'DAILY', children: [] }
];
const accounts = [{ id: 2, name: '储蓄卡', type: 1, balance: 10000, isActive: true }];

const transaction = {
  id: 1,
  type: 1,
  amount: 88,
  currency: 'CNY',
  accountId: 2,
  categoryId: 10,
  categoryName: '餐饮',
  accountName: '储蓄卡',
  merchantId: 1,
  merchantName: '旧商户',
  transactionDate: '2026-12-01',
  transactionTime: '12:00:00',
  note: '',
  tags: [],
  isConfirmed: true,
  reviewStatus: 'REVIEWED',
  reconciled: false
};

const ok = (data) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ code: 0, message: 'ok', data })
});

async function setup(page, searchResults) {
  await page.addInitScript(() => {
    localStorage.setItem('token', 'e2e-token');
    localStorage.removeItem('readonly');
  });
  await page.route('**/api/v1/auth/info', r => r.fulfill(ok({ id: 1, username: 'e2e', nickname: '测试用户', role: 'USER' })));
  await page.route('**/api/v1/accounts*', r => r.fulfill(ok(accounts)));
  await page.route('**/api/v1/categories/tree*', r => r.fulfill(ok(categoryTree)));
  await page.route('**/api/v1/transactions/summary*', r => r.fulfill(ok({
    count: 1, expense: 88, expenseCount: 1, refund: 0, refundCount: 0,
    income: 0, incomeCount: 0, transfer: 0, transferCount: 0, netExpense: 88, net: -88
  })));
  await page.route('**/api/v1/transactions/tags*', r => r.fulfill(ok([])));
  await page.route('**/api/v1/transactions/ext-keys*', r => r.fulfill(ok([])));
  await page.route('**/api/v1/transactions?*', r => r.fulfill(ok({ items: [transaction], total: 1 })));
  await page.route('**/api/v1/system/alerts', r => r.fulfill(ok([])));
  await page.route('**/api/v1/prepaid-cards/summary', r => r.fulfill(ok({ expiringSoonCount: 0 })));
  await page.route('**/api/v1/merchants/search*', r => r.fulfill(ok(searchResults)));

  let detailCalls = 0;
  await page.route('**/api/v1/transactions/1', async r => {
    if (r.request().method() === 'PUT') {
      return r.fulfill(ok({ ...transaction, ...r.request().postDataJSON() }));
    }
    detailCalls += 1;
    return r.fulfill(ok(transaction));
  });
  return () => detailCalls;
}

async function openEdit(page) {
  await page.goto(BASE + '/transactions');
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: '编辑' }).first().click();
  await expect(page.getByText('编辑交易')).toBeVisible();
  await page.waitForTimeout(500);
}

function merchantItem(page) {
  return page.locator('.n-form-item').filter({ hasText: '商户' }).first();
}

test.describe('交易编辑商户', () => {
  test('选择已有商户后 PUT 提交 merchantId', async ({ page }) => {
    await setup(page, [{ id: 2, name: '新商户', categoryId: 10, categoryName: '餐饮' }]);
    let payload = null;
    await page.unroute('**/api/v1/transactions/1');
    await page.route('**/api/v1/transactions/1', async r => {
      if (r.request().method() === 'PUT') {
        payload = r.request().postDataJSON();
        return r.fulfill(ok(transaction));
      }
      return r.fulfill(ok(transaction));
    });

    await openEdit(page);
    await merchantItem(page).locator('.n-base-selection').click();
    await merchantItem(page).locator('input').fill('新商户');
    await page.waitForTimeout(700);
    await page.getByText('新商户 (餐饮)', { exact: true }).click();
    await page.getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(800);

    expect(payload).not.toBeNull();
    expect(payload.merchantId).toBe(2);
  });

  test('手机端选择已有商户后 PUT 提交 merchantId', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await setup(page, [{ id: 2, name: '新商户', categoryId: 10, categoryName: '餐饮' }]);
    let payload = null;
    await page.unroute('**/api/v1/transactions/1');
    await page.route('**/api/v1/transactions/1', async r => {
      if (r.request().method() === 'PUT') {
        payload = r.request().postDataJSON();
        return r.fulfill(ok(transaction));
      }
      return r.fulfill(ok(transaction));
    });

    await page.goto(BASE + '/transactions');
    await page.waitForTimeout(800);
    await page.locator('.tx-row').first().click();
    await expect(page.getByText('编辑交易')).toBeVisible();
    await page.waitForTimeout(500);

    await merchantItem(page).locator('.n-base-selection').click();
    await merchantItem(page).locator('input').fill('新商户');
    await page.waitForTimeout(700);
    await page.getByText('新商户 (餐饮)', { exact: true }).click();
    await page.getByRole('button', { name: '保存修改' }).click();
    await page.waitForTimeout(800);

    expect(payload).not.toBeNull();
    expect(payload.merchantId).toBe(2);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  test('搜索无结果时创建新商户，PUT 提交 merchantName', async ({ page }) => {
    await setup(page, []);
    let payload = null;
    await page.unroute('**/api/v1/transactions/1');
    await page.route('**/api/v1/transactions/1', async r => {
      if (r.request().method() === 'PUT') {
        payload = r.request().postDataJSON();
        return r.fulfill(ok(transaction));
      }
      return r.fulfill(ok(transaction));
    });

    await openEdit(page);
    await merchantItem(page).locator('.n-base-selection').click();
    await merchantItem(page).locator('input').fill('全新商户');
    await page.waitForTimeout(700);
    await page.getByText('创建新商户 "全新商户"', { exact: true }).click();
    await page.getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(800);

    expect(payload).not.toBeNull();
    expect(payload.merchantId).toBeNull();
    expect(payload.merchantName).toBe('全新商户');
    expect(payload.autoCreateMerchant).toBe(true);
    expect(payload.merchantExact).toBe(true);
  });

  test('只在输入框输入商户名、不点选，保存也按名称创建', async ({ page }) => {
    await setup(page, []);
    let payload = null;
    await page.unroute('**/api/v1/transactions/1');
    await page.route('**/api/v1/transactions/1', async r => {
      if (r.request().method() === 'PUT') {
        payload = r.request().postDataJSON();
        return r.fulfill(ok(transaction));
      }
      return r.fulfill(ok(transaction));
    });

    await openEdit(page);
    await merchantItem(page).locator('.n-base-selection').click();
    await merchantItem(page).locator('input').fill('手动输入商户');
    await page.waitForTimeout(700);
    // 不点任何选项，直接保存
    await page.getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(800);

    expect(payload).not.toBeNull();
    expect(payload.merchantId).toBeNull();
    expect(payload.merchantName).toBe('手动输入商户');
    expect(payload.autoCreateMerchant).toBe(true);
    expect(payload.merchantExact).toBe(true);
  });

  test('输入商户名后不等搜索返回、立即保存也生效', async ({ page }) => {
    await setup(page, []);
    let payload = null;
    await page.unroute('**/api/v1/transactions/1');
    await page.route('**/api/v1/transactions/1', async r => {
      if (r.request().method() === 'PUT') {
        payload = r.request().postDataJSON();
        return r.fulfill(ok(transaction));
      }
      return r.fulfill(ok(transaction));
    });

    await openEdit(page);
    await merchantItem(page).locator('.n-base-selection').click();
    await merchantItem(page).locator('input').fill('快速输入商户');
    // 不等待 300ms 防抖，直接保存
    await page.getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(800);

    expect(payload).not.toBeNull();
    expect(payload.merchantName).toBe('快速输入商户');
    expect(payload.merchantExact).toBe(true);
  });

  test('清空商户后保存提交 clearMerchant', async ({ page }) => {
    await setup(page, []);
    let payload = null;
    await page.unroute('**/api/v1/transactions/1');
    await page.route('**/api/v1/transactions/1', async r => {
      if (r.request().method() === 'PUT') {
        payload = r.request().postDataJSON();
        return r.fulfill(ok(transaction));
      }
      return r.fulfill(ok(transaction));
    });

    await openEdit(page);
    await merchantItem(page).hover();
    await merchantItem(page).locator('.n-base-clear').click();
    await page.getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(800);

    expect(payload).not.toBeNull();
    expect(payload.clearMerchant).toBe(true);
    expect(payload.merchantId).toBeNull();
  });
});