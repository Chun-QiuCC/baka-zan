import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import qrcode from 'qrcode-terminal';

const ROOT_DIR = process.cwd()
const COOKIE_FILE = path.join(ROOT_DIR, '.bili-cookie');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function biliGet(urlPath) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      `https://passport.bilibili.com${urlPath}`,
      { headers: { 'User-Agent': UA } },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve({ body: JSON.parse(data), cookies: res.headers['set-cookie'] || [] });
          } catch {
            resolve({ body: data, cookies: res.headers['set-cookie'] || [] });
          }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function main() {
  console.log('正在获取登录二维码...\n');

  // Step 1: 生成二维码
  const gen = await biliGet('/x/passport-login/web/qrcode/generate?' + Date.now());

  if (gen.body.code !== 0) {
    console.error('生成二维码失败:', gen.body.message);
    process.exit(1);
  }

  const { url, qrcode_key } = gen.body.data;

  // Step 2: 终端显示二维码
  qrcode.generate(url, { small: true });
  console.log('\n请使用 Bilibili 客户端扫描上方二维码\n');

  // Step 3: 轮询登录状态
  let scanNotified = false;

  while (true) {
    await new Promise((r) => setTimeout(r, 2000));

    const poll = await biliGet(
      `/x/passport-login/web/qrcode/poll?qrcode_key=${qrcode_key}&source=main-fe-header&${Date.now()}`
    );

    // 轮询接口的返回结构是 { code: 0, data: { code: <真实状态码>, ... } }
    const statusCode = poll.body?.data?.code;

    if (statusCode === 0) {
      // 登录成功
      if (poll.cookies.length === 0) {
        console.error('登录成功但未收到 Cookie，请重试。');
        process.exit(1);
      }

      const cookieStr = poll.cookies
        .map((c) => c.split(';')[0].trim())
        .filter(Boolean)
        .join('; ');

      fs.writeFileSync(COOKIE_FILE, cookieStr);
      console.log('✓ 登录成功！Cookie 已保存至 .bili-cookie');
      return;
    }

    switch (statusCode) {
      case 86101:
        // 未扫码，静默等待
        break;
      case 86090:
        if (!scanNotified) {
          console.log('✓ 已扫描，请在手机上确认登录...');
          scanNotified = true;
        }
        break;
      case 86038:
        console.error('二维码已过期，请重新运行 node login.mjs');
        process.exit(1);
      default:
        if (statusCode !== undefined) {
          console.error('未知状态码:', statusCode, JSON.stringify(poll.body));
        }
    }
  }
}

main().catch((err) => {
  console.error('登录失败:', err);
  process.exit(1);
});
