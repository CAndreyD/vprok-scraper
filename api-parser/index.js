// index.js
import fs from 'fs';
import puppeteer from 'puppeteer';
// Функция паузы, чтобы можно было дождаться отрисовки элементов
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const categoryUrl = process.argv[2];
  if (!categoryUrl) {
    console.error('Укажите ссылку на категорию');
    process.exit(1);
  }

  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();

  try {
    console.log('1. Загружаем страницу категории...');
    
    await page.goto(categoryUrl, { waitUntil: 'networkidle2' });
    await wait(5000);
    console.log('Страница категории загружена');

    console.log('2. Ждём появления <script id="__NEXT_DATA__">...');
    await page.waitForSelector('#__NEXT_DATA__', { timeout: 10000 });

    console.log('3. Извлекаем JSON...');
    const nextDataJson = await page.$eval('#__NEXT_DATA__', el => el.textContent);
    const nextData = JSON.parse(nextDataJson);

    console.log('__NEXT_DATA__ найден, продолжаем...');

    console.log('4. Получаем список товаров...');
    const products = nextData.props?.pageProps?.initialStore?.catalogPage?.products ||
      nextData.props?.pageProps?.catalog?.products ||
      [];

    if (!products.length) {
      console.warn('Список товаров пуст. Возможно, структура страницы изменилась.');
    } else {
      console.log(`Найдено товаров: ${products.length}`);
    }

    // Формируем содержимое для файла
    const fileContent = products.map(p =>
      `Название товара: ${p.name}
      Ссылка на страницу товара: https://www.vprok.ru${p.url}
      Рейтинг: ${p.rating ?? 'N/A'}
      Количество отзывов: ${p.reviews ?? 0}
      Цена: ${p.price ?? 'N/A'}
      Акционная цена: ${p.isSpecialPrice ? p.price : ''}
      Цена до акции: ${p.oldPrice ?? ''}
      Размер скидки: ${p.discount ?? ''}
      `
    ).join('\n----------------\n');

    fs.writeFileSync('resources/products-api.txt', fileContent);
    console.log('Данные успешно сохранены в products-api.txt');

  } catch (err) {
    console.error('Ошибка:', err.message);
  } finally {
    await browser.close();
    console.log('Браузер закрыт, работа завершена.');
  }
})();
