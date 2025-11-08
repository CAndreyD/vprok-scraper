import puppeteer from "puppeteer";
import fs from "fs/promises";

// Функция паузы, чтобы можно было дождаться отрисовки элементов
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Преобразование строки с числом или ценой в Number
function toNumber(str) {
  if (!str) return null;
  const cleaned = String(str).replace(/\u00A0/g, " ").replace(/\s+/g, " ").trim();
  const m = cleaned.match(/-?\d[\d\s]*[.,]?\d*/);
  if (!m) return null;
  return parseFloat(m[0].replace(/\s+/g, "").replace(",", "."));
}

// Скриншот всей страницы товара
async function screenshotFullPage(page, outputPath) {
  // Ждем загрузки body
  await page.waitForSelector('body', { timeout: 15000 });

  // Ждем загрузки всех изображений на странице
  await page.evaluate(async () => {
    const imgs = Array.from(document.images);
    await Promise.all(imgs.map(img => img.complete ? null : new Promise(resolve => { img.onload = img.onerror = resolve; })));
  });

  // Скрываем всплывающие элементы: тултипы, cookie и sticky
  await page.waitForSelector('.Tooltip_root, .CookiesAlert_policy, .StickyPortal_root', { timeout: 5000 }).catch(() => { });
  await page.evaluate(() => {
    const hide = el => el.style.setProperty('display', 'none', 'important');

    // Скрываем все подходящие элементы
    document.querySelectorAll('[class*="Tooltip_root"]').forEach(hide);
    document.querySelectorAll('[class*="CookiesAlert_policy"]').forEach(hide);
    document.querySelectorAll('[class*="StickyPortal_root"]').forEach(hide);

    // Следим за новыми элементами, которые могут появиться динамически
    const observer = new MutationObserver(() => {
      document.querySelectorAll('[class*="Tooltip_root"], [class*="CookiesAlert_policy"], [class*="StickyPortal_root"]').forEach(hide);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });

  await page.evaluate(() => {
    const el = document.querySelector('[class*="UiHeaderHorizontalBase_firstRow"]');
    if (el) el.style.position = 'static';

    const observer = new MutationObserver(() => {
      const el = document.querySelector('[class*="UiHeaderHorizontalBase_firstRow"]');
      if (el) el.style.position = 'static';
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });

  // Дожидаемся footer и скроллим к нему, чтобы он точно был видим
  await page.waitForSelector('footer', { visible: true, timeout: 15000 });
  await page.evaluate(() => {
    const footer = document.querySelector('footer');
    if (footer) footer.scrollIntoView();
  });

  // Небольшая пауза, чтобы страница полностью стабилизировалась перед скриншотом
  await wait(2000);

  // Делаем скриншот всей страницы
  await page.screenshot({
    path: outputPath,
    fullPage: true,
    type: 'jpeg',
    quality: 85
  });

  console.log("Скриншот всей страницы сохранён:", outputPath);
}

// Функция выбора региона
async function clickRegion(page, regionName) {
  try {
    // Ждем кнопку региона
    await page.waitForSelector('span[class*="Region_text"]', { timeout: 10000 });
    const btnSpan = await page.$('span[class*="Region_text"]');
    const regionButtonHandle = await btnSpan.evaluateHandle(span => span.closest('button'));
    const regionButton = regionButtonHandle.asElement();
    if (!regionButton) return false;

    // Ждем пока кнопка активна и видима
    await page.waitForFunction(
      button => !button.disabled && button.offsetParent !== null,
      {},
      regionButton
    );

    await wait(5500);
    await regionButton.click();

    // Ждем появления меню выбора региона
    await page.waitForSelector('[class*="UiRegionListBase_root"]', { timeout: 5000 });
    console.log('Меню регионов появилось');

    // Выбираем нужный регион по тексту
    const clicked = await page.evaluate((regionName) => {
      const root = document.querySelector('[class*="UiRegionListBase_root"]');
      if (!root || root.offsetParent === null) return false;
      const btns = Array.from(root.querySelectorAll('button'));
      const target = btns.find(b => (b.textContent || "").trim() === regionName);
      if (target) {
        target.click();
        return true;
      }
      return false;
    }, regionName);

    if (clicked) {
      await wait(1500);
      console.log(`Регион выбран: "${regionName}"`);
    }
    return clicked;

  } catch (err) {
    console.warn("Не удалось сменить регион:", err.message);
    return false;
  }
}

// Основная функция скрапинга
async function scrape(url, regionName) {
  if (!url || !regionName) {
    console.error("Usage: node puppeteer-scraper.js <url> <region>");
    process.exit(1);
  }

  // Открываем видимый браузер с максимальным окном
  const browser = await puppeteer.launch({
    headless: true,
    defaultViewport: {
      width: 1920,
      height: 1080
    },
    args: ['--start-maximized']
  });
  const page = await browser.newPage();

  // Устанавливаем user-agent, чтобы сайт видел десктопную версию
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36'
  );

  // Переходим на страницу товара
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  // Смена региона
  const changed = await clickRegion(page, regionName);
  if (changed) {
    await wait(2500);
    try { await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 5000 }); } catch { }
  }

  await wait(1500);

  // Делаем скриншот всей страницы
  await screenshotFullPage(page, 'resources/screenshot.jpg');

  // Сбор данных о товаре
  const productData = await page.evaluate(() => {
    const toText = el => el ? el.textContent.trim() : null;

    let price = null, priceOld = null;
    const oldPriceEl = document.querySelector('[class*="PriceInfo_oldPrice"], [class*="Price_role_old"]');
    if (oldPriceEl) priceOld = toText(oldPriceEl);

    const priceEl = document.querySelector('span[class*="Price_role_discount"]');
    if (priceEl) {
      const whole = priceEl.childNodes[0]?.textContent?.trim() || '';
      const fractionEl = priceEl.querySelector('span[class*="Price_fraction"]');
      const fraction = fractionEl ? fractionEl.textContent.replace(/\D/g, '') : '00';
      price = `${whole}.${fraction}`;
    }

    let rating = null;
    const ratingA = document.querySelector('a[title^="Оценка:"]');
    if (ratingA) {
      const m = (ratingA.getAttribute("title") || "").match(/Оценка[:\s]*([\d.,]+)/);
      if (m) rating = m[1];
    }

    let reviewCount = null;
    const reviewsEl = document.querySelector('a[class*="ActionsRow_reviews"]');
    if (reviewsEl) {
      const m = reviewsEl.textContent.match(/(\d[\d\s]*)/);
      if (m) reviewCount = parseInt(m[1].replace(/\s+/g, ""), 10);
    }

    return { price, priceOld, rating, reviewCount };
  });

  // Преобразуем строки в числа
  const out = {
    price: toNumber(productData.price),
    priceOld: toNumber(productData.priceOld),
    rating: toNumber(productData.rating),
    reviewCount: productData.reviewCount || null
  };

  // Сохраняем данные в текстовый файл
  const lines = [];
  if (out.price !== null) lines.push(`price=${out.price}`);
  if (out.priceOld !== null) lines.push(`priceOld=${out.priceOld}`);
  if (out.rating !== null) lines.push(`rating=${out.rating}`);
  if (out.reviewCount !== null) lines.push(`reviewCount=${out.reviewCount}`);

  await fs.writeFile("resources/product.txt", lines.join("\n"), "utf8");

  await browser.close();
  console.log("Данные и скриншот сохранены в папке resources");
}


const [, , url, region] = process.argv;
scrape(url, region).catch(err => {
  console.error("Fatal:", err);
  process.exit(1);
});
