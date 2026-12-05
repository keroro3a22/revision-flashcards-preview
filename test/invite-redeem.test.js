const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function latestFunction(name) {
  const dir = path.join(root, 'supabase/migrations');
  const files = fs.readdirSync(dir).filter(function (file) {
    return file.endsWith('.sql');
  }).sort();
  const marker = 'create or replace function ' + name + '(';
  let found = '';
  files.forEach(function (file) {
    const sql = read(path.join('supabase/migrations', file));
    const lower = sql.toLowerCase();
    let from = 0;
    while (from < lower.length) {
      const at = lower.indexOf(marker, from);
      if (at < 0) break;
      const open = sql.indexOf('$$', at);
      const close = sql.indexOf('$$', open + 2);
      assert.ok(open > at && close > open, name + ' is missing its function body in ' + file);
      found = sql.slice(at, close + 2);
      from = close + 2;
    }
  });
  assert.ok(found, 'missing ' + name);
  return found;
}

test('entering a code gives the invite coupon to the owner only', () => {
  const redeem = latestFunction('public.practice_redeem');
  const grants = redeem.match(/invite_left = invite_left \+ 1/g) || [];
  assert.equal(grants.length, 1);
  assert.match(redeem, /set invite_left = invite_left \+ 1\s+where user_id = owner\s+and invite_left < 10/);
  assert.doesNotMatch(redeem, /set invite_left = invite_left \+ 1\s+where user_id = uid/);
  assert.doesNotMatch(redeem, /update private\.practice_wallet[\s\S]*where user_id = uid/);
  assert.doesNotMatch(redeem, /welcome_left/);
  assert.doesNotMatch(redeem, /gift_left/);
  assert.match(redeem, /你沒有得到邀請券/);
  assert.match(redeem, /測試碼沒有主人，所以沒有邀請券/);
  assert.doesNotMatch(redeem, /可以立即使用/);

  const own = redeem.indexOf('不能兌換自己的邀請碼');
  const duplicate = redeem.indexOf('這個邀請碼你已經兌換過');
  const cap = redeem.indexOf('對方的邀請券已經有 10 張，這次沒有兌換');
  const insert = redeem.indexOf('insert into private.practice_code_redeem');
  const grant = redeem.indexOf('invite_left = invite_left + 1');
  const ownerMessage = redeem.indexOf('你沒有得到邀請券');
  const sampleMessage = redeem.indexOf('測試碼沒有主人，所以沒有邀請券');
  assert.ok(own > 0 && own < insert);
  assert.ok(duplicate > 0 && duplicate < insert);
  assert.ok(cap > 0 && cap < insert);
  assert.ok(insert < grant && grant < ownerMessage && ownerMessage < sampleMessage);
  assert.match(redeem, /where user_id = owner\s+for update/);
  assert.doesNotMatch(redeem, /where user_id = uid[\s\S]{0,80}invite_left/);
});

test('a friend code on a payment cannot add an invite coupon', () => {
  const settle = latestFunction('public.practice_settle');
  assert.equal((settle.match(/invite_left = invite_left \+ 1/g) || []).length, 0);
  assert.doesNotMatch(settle, /inviter/);
  assert.match(settle, /must not add an invite coupon/);
  assert.match(settle, /set invite_left = invite_left - 1\s+where user_id = payer/);
  assert.match(settle, /set welcome_left = welcome_left - 1\s+where user_id = payer/);
  const checkout = read('supabase/functions/practice-checkout/index.ts');
  assert.doesNotMatch(checkout, /invite_left/);
});

test('the pages no longer say the person who enters a code gets a coupon', () => {
  const pay = read('pay/index.html');
  const page = read('assets/pay-page.js');
  const profile = read('profile/index.html');
  const terms = read('terms/index.html');

  assert.match(pay, /兌換朋友的邀請碼，會給對方一張 HK\$15 邀請券，不會給你/);
  assert.match(pay, /對方的邀請券最多 10 張，已經滿了就不會兌換/);
  assert.match(pay, /測試用邀請碼。這些碼沒有主人，兌換後也不會給你邀請券/);
  assert.match(pay, />SAMP01</);
  assert.match(pay, />SAMP15</);
  assert.match(pay, /pay-page\.js\?v=27/);
  assert.doesNotMatch(pay, /可以馬上勾選使用/);
  assert.doesNotMatch(pay, /立刻多一張/);

  assert.match(profile, /兌換別人的邀請碼，會給對方一張邀請券，不會給你/);
  assert.match(profile, /對方最多 10 張，已經滿了就不會兌換/);
  assert.doesNotMatch(profile, /兌換後可以在付款頁使用/);

  assert.match(terms, /只有邀請碼的主人多一張 HK\$15 邀請券/);
  assert.match(terms, /兌換的人不會得到邀請券/);
  assert.match(terms, /主人已經有 10 張時，這次兌換不會完成/);
  assert.match(terms, /The account that redeems the code does not receive a coupon/);
  assert.match(terms, /If the owner already holds 10, the redemption is not completed/);
  assert.match(terms, /2026年12月5日生效/);
  assert.match(terms, /每個帳號開始時有一張迎新優惠券/);
  assert.match(terms, /Each account starts with one welcome coupon/);
  assert.doesNotMatch(terms, /各多一張/);
  assert.doesNotMatch(terms, /可以立即使用/);
  assert.doesNotMatch(terms, /used straight away/);
  assert.doesNotMatch(terms, /redeems it and one/);

  const redeemAt = page.indexOf("rpc('practice_redeem'");
  assert.ok(redeemAt > 0);
  const handler = page.slice(redeemAt, page.indexOf('function startPay', redeemAt));
  assert.match(handler, /data\.message/);
  assert.doesNotMatch(handler, /checked = true/);
  assert.match(page, /\$\('pay-use'\)\.checked = true/);
});
