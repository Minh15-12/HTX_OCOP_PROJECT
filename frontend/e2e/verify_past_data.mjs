import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const SCREENSHOTS_DIR = 'C:/Users/Maxsys/.gemini/antigravity/brain/9a7461f5-87ee-4dfa-858a-54def6f9b492/screenshots';
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  console.log('--- 0. Logging in ---');
  await page.goto('http://localhost:3001/#/auth/login', { waitUntil: 'networkidle' });
  await page.locator('input').first().fill('admin_htx');
  await page.locator('input[type="password"]').fill('password123');
  await page.click('button:has-text("Đăng nhập ngay")');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  console.log('Login successful!');

  console.log('--- 1. Testing Finance Cashbook ---');
  await page.goto('http://localhost:3001/finance', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '17_finance_cashbook_all.png'), fullPage: true });

  // Click Năm 2025 (Quá khứ)
  const btn2025 = page.locator('button:has-text("Năm 2025")').first();
  if (await btn2025.isVisible()) {
    console.log('Clicking Năm 2025...');
    await btn2025.click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '18_finance_cashbook_2025.png'), fullPage: true });
  }

  // Click Năm 2024 (Quá khứ)
  const btn2024 = page.locator('button:has-text("Năm 2024")').first();
  if (await btn2024.isVisible()) {
    console.log('Clicking Năm 2024...');
    await btn2024.click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '19_finance_cashbook_2024.png'), fullPage: true });
  }

  console.log('--- 2. Testing Profit Distribution ---');
  await page.goto('http://localhost:3001/profit', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '20_profit_page_2025.png'), fullPage: true });

  // Switch to 2024 in Profit
  const profitBtn2024 = page.locator('button:has-text("Năm 2024")').first();
  if (await profitBtn2024.isVisible()) {
    console.log('Clicking Profit Năm 2024...');
    await profitBtn2024.click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '21_profit_page_2024_executed.png'), fullPage: true });
  }

  console.log('Verification completed successfully!');
  await browser.close();
}

run().catch((err) => {
  console.error('Error during verification:', err);
  process.exit(1);
});
