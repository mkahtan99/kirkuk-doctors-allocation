import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log('Navigating to http://localhost:3000 ...');
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);

  // Navigate to Doctor Portal
  console.log('Clicking Doctor Portal nav button...');
  const doctorNavBtn = page.locator('button:has-text("بوابة الطبيب")').first();
  await doctorNavBtn.click();
  await page.waitForTimeout(500);

  // Select doctor ژيار محسن جعفر محمد
  console.log('Searching and selecting doctor...');
  const doctorInput = page.locator('#doctor-selector');
  await doctorInput.fill('ژيار');
  await page.waitForTimeout(300);

  const option = page.locator('li[role="option"]').first();
  await option.click();
  await page.waitForTimeout(300);

  // Enter password
  console.log('Entering doctor password...');
  const pwdInput = page.locator('#doctor-password');
  await pwdInput.fill('KRK-MSAAAA');
  await page.waitForTimeout(300);

  // Click login button
  console.log('Submitting login...');
  const submitBtn = page.locator('button[type="submit"]:has-text("تسجيل الدخول لبوابة الرغبات")');
  await submitBtn.click();
  await page.waitForTimeout(1000);

  // Verify doctor identity header
  const header = page.locator('h1:has-text("ژيار محسن جعفر محمد")');
  if (!(await header.isVisible())) {
    throw new Error('Doctor header not visible after login');
  }
  console.log('✓ Doctor logged in successfully.');

  // Add 3 specialties from the available pool
  console.log('Adding 3 specialties...');
  const addButtons = page.locator('button[title^="إضافة"]');
  const addCount = await addButtons.count();
  if (addCount < 3) throw new Error('Not enough specialty add buttons found');

  await addButtons.nth(0).click();
  await page.waitForTimeout(300);
  await addButtons.nth(1).click();
  await page.waitForTimeout(300);
  await addButtons.nth(2).click();
  await page.waitForTimeout(500);

  // Check localStorage draft
  const draftInStorage = await page.evaluate(() => {
    return localStorage.getItem('draft_prefs_doc_001');
  });
  console.log('Local draft in storage:', draftInStorage);
  if (!draftInStorage || JSON.parse(draftInStorage).length !== 3) {
    throw new Error('Draft was not saved correctly to localStorage');
  }
  console.log('✓ Draft of 3 preferences auto-saved to localStorage.');

  // Check session in sessionStorage and localStorage
  const sessionInStorage = await page.evaluate(() => {
    return {
      session: sessionStorage.getItem('kirkuk_active_doctor_session_id'),
      local: localStorage.getItem('kirkuk_active_doctor_session_id'),
    };
  });
  console.log('Session in storage:', sessionInStorage);
  if (sessionInStorage.session !== 'doc_001' || sessionInStorage.local !== 'doc_001') {
    throw new Error('Doctor session ID not saved in storage');
  }
  console.log('✓ Doctor session saved in both sessionStorage and localStorage.');

  // Now reload page!
  console.log('Reloading page to test persistence...');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);

  // Verify that the doctor is STILL logged in without needing to log in again
  const headerAfterReload = page.locator('h1:has-text("ژيار محسن جعفر محمد")');
  if (!(await headerAfterReload.isVisible())) {
    throw new Error('Doctor session was lost upon page reload');
  }
  console.log('✓ Doctor session persisted across page reload!');

  // Verify that the 3 draft choices were restored
  const restoredNotice = page.locator('[data-testid="restored-draft-notice"]');
  if (!(await restoredNotice.isVisible())) {
    throw new Error('Restored draft notice banner not visible after reload');
  }
  const noticeText = await restoredNotice.textContent();
  console.log('Restored notice text:', noticeText?.trim());
  if (!noticeText?.includes('تم استرجاع مسودتك غير المحفوظة تلقائياً')) {
    throw new Error('Notice text mismatch');
  }
  console.log('✓ Restored draft banner rendered with exact expected message.');

  // Verify counter shows 3 choices
  const counter = page.locator('[data-testid="preferences-min-counter"]');
  const counterText = await counter.textContent();
  console.log('Counter text:', counterText?.trim());
  if (!counterText?.includes('3')) {
    throw new Error('Expected counter to reflect 3 choices');
  }
  console.log('✓ Counter accurately reflects restored draft choices.');

  // Test "استرجاع المحفوظ / تراجع" button
  console.log('Testing revert button...');
  const revertBtn = page.locator('button:has-text("استرجاع المحفوظ / تراجع")');
  await revertBtn.click();
  await page.waitForTimeout(500);

  // Check localStorage draft is now cleared
  const draftAfterRevert = await page.evaluate(() => {
    return localStorage.getItem('draft_prefs_doc_001');
  });
  console.log('Draft in localStorage after revert:', draftAfterRevert);
  if (draftAfterRevert !== null) {
    throw new Error('Expected draft to be cleared after revert');
  }
  console.log('✓ Revert button cleared local draft and restored initial preferences.');

  // Test logout
  const logoutBtn = page.locator('button:has-text("تسجيل الخروج")');
  await logoutBtn.click();
  await page.waitForTimeout(500);

  const sessionAfterLogout = await page.evaluate(() => {
    return {
      session: sessionStorage.getItem('kirkuk_active_doctor_session_id'),
      local: localStorage.getItem('kirkuk_active_doctor_session_id'),
    };
  });
  if (sessionAfterLogout.session !== null || sessionAfterLogout.local !== null) {
    throw new Error('Expected session to be cleared upon logout');
  }
  console.log('✓ Logout successfully cleared doctor session.');

  await browser.close();
  console.log('ALL BROWSER VERIFICATION CHECKS PASSED SUCCESSFULLY!');
}

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
