# Puppeteer Парсеры для vprok.ru

## Описание
В репозитории находятся два парсера, использующих **Puppeteer** для сбора данных с сайта [vprok.ru](https://www.vprok.ru).

---

## 📁 Структура проекта
```
vprok-scraper/
├── README.md
|── resources/
│   ├── products-api.txt    # Результат работы API-парсера
|   ├── product.txt         # Результат работы парсера (цена, рейтинг, количество отзывов)
|   └── screenshot.jpg      # Скриншот полной страницы товара
├── api-parser/
│   ├── index.js                # Парсер категории, получает товары из __NEXT_DATA__ и сохраняет в products-api.txt
│   └── package.json
│
└── puppeteer-parser/
    ├── index.js                # Парсер страницы товара: делает скриншот, парсит цену, рейтинг, отзывы
    └── package.json 
```

---

## Установка
1. Убедитесь, что у вас установлен **Node.js** версии ≥ 20.
2. Установите зависимости для обоих парсеров (в корне репозитория):
   ```bash
   npm install
   ```

---

## Использование

### 1. Парсер отдельного товара (`puppeteer-scraper.js`)
Извлекает цену, старую цену, рейтинг, количество отзывов и делает скриншот страницы.

```bash
node puppeteer-parser/index.js <URL_товара> <РЕГИОН>
```

**Пример:**
```bash
node puppeteer-parser/index.js "https://www.vprok.ru/product/domik-v-derevne-dom-v-der-moloko-ster-3-2-950g--309202" "Санкт-Петербург и область"
```

**Результат:**
- Сохраняет скриншот в `resources/screenshot.jpg`
- Сохраняет данные о товаре в `resources/product.txt`

---

### 2. Парсер категории (`index.js`)
Получает список товаров с использованием `__NEXT_DATA__` (Next.js store) и формирует текстовый файл со всей информацией.

```bash
node api-parser/index.js <URL_категории>
```

**Пример:**
```bash
node api-parser/index.js "https://www.vprok.ru/catalog/7382/pomidory-i-ovoschnye-nabory"
```

**Результат:**
- Файл `resources/products-api.txt` со всеми товарами категории, включая:
  - Название
  - Ссылку
  - Цену / скидку
  - Количество отзывов
  - Рейтинг

---

