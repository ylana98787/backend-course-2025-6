// main.js
const { Command } = require('commander');
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const querystring = require('querystring');

const program = new Command();

program
  .name('backend-course-2025-6')
  .description('CLI for backend course 2025-6')
  .version('1.0.0');

program
  .requiredOption('-h, --host <host>', 'адреса сервера (обовʼязковий)')
  .requiredOption('-p, --port <port>', 'порт сервера (обовʼязковий)')
  .requiredOption('-c, --cache <path>', 'шлях до директорії кешу (обовʼязковий)');

program.parse(process.argv);

const options = program.opts();

// Модель даних для інвентаря
let inventory = [];
let nextId = 1;

// Функція для збереження даних
function saveInventory() {
  const dataPath = path.join(options.cache, 'inventory.json');
  fs.writeFileSync(dataPath, JSON.stringify(inventory, null, 2));
}

// Функція для завантаження даних
function loadInventory() {
  const dataPath = path.join(options.cache, 'inventory.json');
  if (fs.existsSync(dataPath)) {
    try {
      inventory = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
      nextId = Math.max(...inventory.map(item => item.id), 0) + 1;
      console.log(`✅ Завантажено ${inventory.length} записів інвентаря`);
    } catch (error) {
      console.log('❌ Помилка завантаження інвентаря, створюємо новий');
    }
  }
}

// Функція для створення директорії кешу
function ensureCacheDirectory(cachePath) {
  try {
    if (!fs.existsSync(cachePath)) {
      fs.mkdirSync(cachePath, { recursive: true });
      console.log(`✅ Створено директорію кешу: ${cachePath}`);
    }
    
    const photosDir = path.join(cachePath, 'photos');
    if (!fs.existsSync(photosDir)) {
      fs.mkdirSync(photosDir, { recursive: true });
      console.log(`✅ Створено директорію для фото: ${photosDir}`);
    }
    
    return true;
  } catch (error) {
    console.error(`❌ Помилка при створенні директорії кешу: ${error.message}`);
    return false;
  }
}

// Функція для парсингу multipart/form-data
function parseMultipartFormData(body, boundary) {
  const parts = body.split(`--${boundary}`);
  const result = {};
  
  for (const part of parts) {
    if (part.includes('Content-Disposition: form-data')) {
      const match = part.match(/name="([^"]+)"(?:\s*;\s*filename="([^"]+)")?/);
      if (match) {
        const name = match[1];
        const filename = match[2];
        
        const dataStart = part.indexOf('\r\n\r\n') + 4;
        const dataEnd = part.lastIndexOf('\r\n');
        
        if (dataStart < dataEnd) {
          const data = part.substring(dataStart, dataEnd);
          
          if (filename) {
            result[name] = {
              filename: filename,
              data: Buffer.from(data, 'binary'),
              mimetype: part.match(/Content-Type: ([^\r\n]+)/)?.[1] || 'application/octet-stream'
            };
          } else {
            result[name] = data;
          }
        }
      }
    }
  }
  
  return result;
}

// Функція для отримання тіла запиту
function getRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = [];
    req.on('data', chunk => {
      body.push(chunk);
    });
    req.on('end', () => {
      resolve(Buffer.concat(body));
    });
    req.on('error', reject);
  });
}

// Функція для відправки JSON відповіді
function sendJSONResponse(res, statusCode, data) {
  res.writeHead(statusCode, { 
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(data, null, 2));
}

// Функція для відправки HTML відповіді
function sendHTMLResponse(res, statusCode, html) {
  res.writeHead(statusCode, { 
    'Content-Type': 'text/html; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(html);
}

// Функція для відправки фото
function sendPhotoResponse(res, photoPath) {
  try {
    if (fs.existsSync(photoPath)) {
      const photoData = fs.readFileSync(photoPath);
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': photoData.length,
        'Access-Control-Allow-Origin': '*'
      });
      res.end(photoData);
    } else {
      sendError(res, 404, 'Фото не знайдено');
    }
  } catch (error) {
    sendError(res, 500, 'Помилка читання фото');
  }
}

// Функція для відправки помилки
function sendError(res, statusCode, message) {
  sendJSONResponse(res, statusCode, { error: message });
}

// HTML форми
const registerFormHTML = `
<html>
<head><title>Реєстрація пристрою</title><meta charset="utf-8"></head>
<body>
    <h1>Реєстрація нового пристрою</h1>
    <form action="/register" method="POST" enctype="multipart/form-data">
        <div>
            <label>Назва пристрою *</label><br>
            <input type="text" name="inventory_name" required>
        </div>
        <div>
            <label>Опис пристрою</label><br>
            <textarea name="description" rows="4" cols="50"></textarea>
        </div>
        <div>
            <label>Фото пристрою</label><br>
            <input type="file" name="photo" accept="image/*">
        </div>
        <br>
        <button type="submit">Зареєструвати</button>
    </form>
    <br>
    <a href="/">На головну</a>
</body>
</html>
`;

const searchFormHTML = `
<html>
<head><title>Пошук пристрою</title><meta charset="utf-8"></head>
<body>
    <h1>Пошук пристрою</h1>
    <form action="/search" method="POST">
        <div>
            <label>ID пристрою</label><br>
            <input type="number" name="id" required min="1">
        </div>
        <div>
            <input type="checkbox" name="has_photo" value="true">
            <label>Додати посилання на фото до опису</label>
        </div>
        <br>
        <button type="submit">Шукати</button>
    </form>
    <br>
    <a href="/">На головну</a>
</body>
</html>
`;

// Swagger документація
const swaggerHTML = `
<!DOCTYPE html>
<html>
<head>
    <title>Backend Course 2025-6 - API Documentation</title>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; max-width: 1200px; margin: 0 auto; padding: 20px; }
        .endpoint { background: #f5f5f5; padding: 15px; margin: 10px 0; border-radius: 5px; }
        .method { display: inline-block; padding: 5px 10px; border-radius: 3px; color: white; font-weight: bold; margin-right: 10px; }
        .get { background: #61affe; }
        .post { background: #49cc90; }
        .put { background: #fca130; }
        .delete { background: #f93e3e; }
        .url { font-family: monospace; background: #f0f0f0; padding: 2px 5px; }
        .param { background: #e0e0e0; padding: 2px 6px; border-radius: 3px; font-family: monospace; }
    </style>
</head>
<body>
    <h1>🚀 Backend Course 2025-6 API Documentation</h1>
    <p>Документація REST API для сервісу інвентаризації пристроїв</p>
    
    <div class="endpoint">
        <span class="method post">POST</span>
        <span class="url">/register</span>
        <h3>Реєстрація нового пристрою</h3>
        <p><strong>Content-Type:</strong> multipart/form-data</p>
        <p><strong>Обов'язкові поля:</strong> <span class="param">inventory_name</span></p>
        <p><strong>Опціональні поля:</strong> <span class="param">description</span>, <span class="param">photo</span></p>
        <p><strong>Відповідь:</strong> 201 Created (успіх) або 400 Bad Request (помилка)</p>
    </div>

    <div class="endpoint">
        <span class="method get">GET</span>
        <span class="url">/inventory</span>
        <h3>Отримання списку всіх пристроїв</h3>
        <p><strong>Відповідь:</strong> 200 OK (JSON масив)</p>
    </div>

    <div class="endpoint">
        <span class="method get">GET</span>
        <span class="url">/inventory/<span class="param">:id</span></span>
        <h3>Отримання інформації про конкретний пристрій</h3>
        <p><strong>Параметри:</strong> <span class="param">id</span> - ідентифікатор пристрою</p>
        <p><strong>Відповідь:</strong> 200 OK або 404 Not Found</p>
    </div>

    <div class="endpoint">
        <span class="method put">PUT</span>
        <span class="url">/inventory/<span class="param">:id</span></span>
        <h3>Оновлення інформації про пристрій</h3>
        <p><strong>Content-Type:</strong> application/json</p>
        <p><strong>Поля:</strong> <span class="param">inventory_name</span>, <span class="param">description</span></p>
        <p><strong>Відповідь:</strong> 200 OK або 404 Not Found</p>
    </div>

    <div class="endpoint">
        <span class="method delete">DELETE</span>
        <span class="url">/inventory/<span class="param">:id</span></span>
        <h3>Видалення пристрою</h3>
        <p><strong>Відповідь:</strong> 200 OK або 404 Not Found</p>
    </div>

    <div class="endpoint">
        <span class="method get">GET</span>
        <span class="url">/inventory/<span class="param">:id</span>/photo</span>
        <h3>Отримання фото пристрою</h3>
        <p><strong>Content-Type:</strong> image/jpeg</p>
        <p><strong>Відповідь:</strong> 200 OK або 404 Not Found</p>
    </div>

    <div class="endpoint">
        <span class="method post">POST</span>
        <span class="url">/search</span>
        <h3>Пошук пристрою за ID</h3>
        <p><strong>Content-Type:</strong> application/x-www-form-urlencoded</p>
        <p><strong>Обов'язкові поля:</strong> <span class="param">id</span></p>
        <p><strong>Опціональні поля:</strong> <span class="param">has_photo</span></p>
        <p><strong>Відповідь:</strong> 200 OK або 404 Not Found</p>
    </div>

    <div class="endpoint">
        <span class="method get">GET</span>
        <span class="url">/RegisterForm.html</span>
        <h3>Веб форма для реєстрації пристрою</h3>
        <p><strong>Відповідь:</strong> 200 OK (HTML форма)</p>
    </div>

    <div class="endpoint">
        <span class="method get">GET</span>
        <span class="url">/SearchForm.html</span>
        <h3>Веб форма для пошуку пристрою</h3>
        <p><strong>Відповідь:</strong> 200 OK (HTML форма)</p>
    </div>

    <p><a href="/">← На головну</a></p>
</body>
</html>
`;

// Створюємо сервер
function createServer() {
  const server = http.createServer(async (req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;
    const method = req.method;

    console.log(`📨 ${method} ${pathname}`);

    // Обробка CORS preflight
    if (method === 'OPTIONS') {
      res.writeHead(200, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      res.end();
      return;
    }

    // Маршрутизація
    try {
      /**
       * GET /
       * Головна сторінка сервера
       */
      if (pathname === '/' && method === 'GET') {
        sendHTMLResponse(res, 200, `
          <html>
          <head><title>Backend Course 2025-6</title><meta charset="utf-8"></head>
          <body>
            <h1>🚀 Веб сервер Backend Course 2025-6</h1>
            <p><strong>Host:</strong> ${options.host}</p>
            <p><strong>Port:</strong> ${options.port}</p>
            <p><strong>Cache directory:</strong> ${options.cache}</p>
            <p><strong>Час запуску:</strong> ${new Date().toLocaleString()}</p>
            
            <h2>🌐 Веб форми:</h2>
            <ul>
              <li><a href="/RegisterForm.html">📝 Форма реєстрації пристрою</a></li>
              <li><a href="/SearchForm.html">🔍 Форма пошуку пристрою</a></li>
            </ul>
            
            <h2>📚 Документація:</h2>
            <ul>
              <li><a href="/docs">📖 API Documentation (Swagger)</a></li>
            </ul>

            <h2>🔧 API ендпоінти:</h2>
            <ul>
              <li><a href="/inventory">📦 Список інвентаря (GET /inventory)</a></li>
              <li><code>POST /register</code> - Реєстрація пристрою</li>
              <li><code>GET /inventory/&lt;ID&gt;</code> - Отримання інформації</li>
              <li><code>PUT /inventory/&lt;ID&gt;</code> - Оновлення інформації</li>
              <li><code>DELETE /inventory/&lt;ID&gt;</code> - Видалення</li>
              <li><code>GET /inventory/&lt;ID&gt;/photo</code> - Отримання фото</li>
              <li><code>PUT /inventory/&lt;ID&gt;/photo</code> - Оновлення фото</li>
              <li><code>POST /search</code> - Пошук пристрою</li>
            </ul>
          </body>
          </html>
        `);
        return;
      }

      /**
       * GET /docs
       * Swagger документація API
       */
      if (pathname === '/docs' && method === 'GET') {
        sendHTMLResponse(res, 200, swaggerHTML);
        return;
      }

      /**
       * GET /RegisterForm.html
       * Веб форма для реєстрації пристрою
       */
      if (pathname === '/RegisterForm.html' && method === 'GET') {
        sendHTMLResponse(res, 200, registerFormHTML);
        return;
      }

      /**
       * GET /SearchForm.html
       * Веб форма для пошуку пристрою
       */
      if (pathname === '/SearchForm.html' && method === 'GET') {
        sendHTMLResponse(res, 200, searchFormHTML);
        return;
      }

      /**
       * POST /register
       * Реєстрація нового пристрою
       * Content-Type: multipart/form-data
       * Обов'язкове поле: inventory_name
       * Відповідь: 201 Created
       */
      if (pathname === '/register' && method === 'POST') {
        const contentType = req.headers['content-type'];
        
        if (!contentType || !contentType.includes('multipart/form-data')) {
          return sendError(res, 400, 'Очікується multipart/form-data');
        }

        const boundary = contentType.split('boundary=')[1];
        const body = await getRequestBody(req);
        const formData = parseMultipartFormData(body.toString('binary'), boundary);

        if (!formData.inventory_name) {
          return sendError(res, 400, "Поле 'inventory_name' є обов'язковим");
        }

        const newItem = {
          id: nextId++,
          inventory_name: formData.inventory_name,
          description: formData.description || '',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        if (formData.photo && formData.photo.data) {
          const photoExtension = path.extname(formData.photo.filename) || '.jpg';
          const photoFilename = `${newItem.id}${photoExtension}`;
          const photoPath = path.join(options.cache, 'photos', photoFilename);
          
          fs.writeFileSync(photoPath, formData.photo.data);
          newItem.photo_filename = photoFilename;
        }

        inventory.push(newItem);
        saveInventory();

        sendJSONResponse(res, 201, {
          message: 'Пристрій успішно зареєстровано',
          item: newItem
        });
        return;
      }

      /**
       * GET /inventory
       * Отримання списку всіх пристроїв
       * Відповідь: 200 OK
       */
      if (pathname === '/inventory' && method === 'GET') {
        const itemsWithUrls = inventory.map(item => ({
          ...item,
          photo_url: item.photo_filename ? `/inventory/${item.id}/photo` : null
        }));
        sendJSONResponse(res, 200, itemsWithUrls);
        return;
      }

      /**
       * GET /inventory/:id
       * Отримання інформації про конкретний пристрій
       * Відповідь: 200 OK або 404 Not Found
       */
      if (pathname.match(/^\/inventory\/(\d+)$/) && method === 'GET') {
        const match = pathname.match(/^\/inventory\/(\d+)$/);
        const id = parseInt(match[1]);
        const item = inventory.find(item => item.id === id);

        if (!item) {
          return sendError(res, 404, 'Річ з таким ID не знайдена');
        }

        const itemWithUrl = {
          ...item,
          photo_url: item.photo_filename ? `/inventory/${item.id}/photo` : null
        };

        sendJSONResponse(res, 200, itemWithUrl);
        return;
      }

      /**
       * PUT /inventory/:id
       * Оновлення інформації про пристрій
       * Content-Type: application/json
       * Відповідь: 200 OK або 404 Not Found
       */
      if (pathname.match(/^\/inventory\/(\d+)$/) && method === 'PUT') {
        const match = pathname.match(/^\/inventory\/(\d+)$/);
        const id = parseInt(match[1]);
        const itemIndex = inventory.findIndex(item => item.id === id);

        if (itemIndex === -1) {
          return sendError(res, 404, 'Річ з таким ID не знайдена');
        }

        const body = await getRequestBody(req);
        let updateData;
        
        try {
          updateData = JSON.parse(body.toString());
        } catch (error) {
          return sendError(res, 400, 'Невірний формат JSON');
        }

        if (updateData.inventory_name !== undefined) {
          inventory[itemIndex].inventory_name = updateData.inventory_name;
        }
        if (updateData.description !== undefined) {
          inventory[itemIndex].description = updateData.description;
        }
        
        inventory[itemIndex].updated_at = new Date().toISOString();
        saveInventory();

        sendJSONResponse(res, 200, {
          message: 'Інформацію успішно оновлено',
          item: inventory[itemIndex]
        });
        return;
      }

      /**
       * DELETE /inventory/:id
       * Видалення пристрою
       * Відповідь: 200 OK або 404 Not Found
       */
      if (pathname.match(/^\/inventory\/(\d+)$/) && method === 'DELETE') {
        const match = pathname.match(/^\/inventory\/(\d+)$/);
        const id = parseInt(match[1]);
        const itemIndex = inventory.findIndex(item => item.id === id);

        if (itemIndex === -1) {
          return sendError(res, 404, 'Річ з таким ID не знайдена');
        }

        const item = inventory[itemIndex];
        if (item.photo_filename) {
          const photoPath = path.join(options.cache, 'photos', item.photo_filename);
          if (fs.existsSync(photoPath)) {
            fs.unlinkSync(photoPath);
          }
        }

        inventory.splice(itemIndex, 1);
        saveInventory();

        sendJSONResponse(res, 200, { message: 'Річ успішно видалено' });
        return;
      }

      /**
       * GET /inventory/:id/photo
       * Отримання фото пристрою
       * Content-Type: image/jpeg
       * Відповідь: 200 OK або 404 Not Found
       */
      if (pathname.match(/^\/inventory\/(\d+)\/photo$/) && method === 'GET') {
        const match = pathname.match(/^\/inventory\/(\d+)\/photo$/);
        const id = parseInt(match[1]);
        const item = inventory.find(item => item.id === id);

        if (!item) {
          return sendError(res, 404, 'Річ з таким ID не знайдена');
        }

        if (!item.photo_filename) {
          return sendError(res, 404, 'Фото для цієї речі не знайдено');
        }

        const photoPath = path.join(options.cache, 'photos', item.photo_filename);
        sendPhotoResponse(res, photoPath);
        return;
      }

      /**
       * PUT /inventory/:id/photo
       * Оновлення фото пристрою
       * Content-Type: multipart/form-data
       * Відповідь: 200 OK або 404 Not Found
       */
      if (pathname.match(/^\/inventory\/(\d+)\/photo$/) && method === 'PUT') {
        const contentType = req.headers['content-type'];
        
        if (!contentType || !contentType.includes('multipart/form-data')) {
          return sendError(res, 400, 'Очікується multipart/form-data');
        }

        const match = pathname.match(/^\/inventory\/(\d+)\/photo$/);
        const id = parseInt(match[1]);
        const itemIndex = inventory.findIndex(item => item.id === id);

        if (itemIndex === -1) {
          return sendError(res, 404, 'Річ з таким ID не знайдена');
        }

        const boundary = contentType.split('boundary=')[1];
        const body = await getRequestBody(req);
        const formData = parseMultipartFormData(body.toString('binary'), boundary);

        if (!formData.photo || !formData.photo.data) {
          return sendError(res, 400, 'Фото не надано');
        }

        const oldPhotoFilename = inventory[itemIndex].photo_filename;
        if (oldPhotoFilename) {
          const oldPhotoPath = path.join(options.cache, 'photos', oldPhotoFilename);
          if (fs.existsSync(oldPhotoPath)) {
            fs.unlinkSync(oldPhotoPath);
          }
        }

        const photoExtension = path.extname(formData.photo.filename) || '.jpg';
        const photoFilename = `${id}${photoExtension}`;
        const photoPath = path.join(options.cache, 'photos', photoFilename);
        
        fs.writeFileSync(photoPath, formData.photo.data);
        inventory[itemIndex].photo_filename = photoFilename;
        inventory[itemIndex].updated_at = new Date().toISOString();
        saveInventory();

        sendJSONResponse(res, 200, {
          message: 'Фото успішно оновлено',
          photo_url: `/inventory/${id}/photo`
        });
        return;
      }

      /**
       * POST /search
       * Пошук пристрою за ID
       * Content-Type: application/x-www-form-urlencoded
       * Обов'язкове поле: id
       * Відповідь: 200 OK або 404 Not Found
       */
      if (pathname === '/search' && method === 'POST') {
        const body = await getRequestBody(req);
        const formData = querystring.parse(body.toString());
        const id = parseInt(formData.id);
        const hasPhoto = formData.has_photo === 'true';

        if (!id) {
          return sendError(res, 400, 'ID є обов\'язковим полем');
        }

        const item = inventory.find(item => item.id === id);

        if (!item) {
          return sendError(res, 404, 'Пристрій з таким ID не знайдено');
        }

        let result = { ...item };
        
        if (hasPhoto && item.photo_filename) {
          result.description = `${result.description} [Фото: /inventory/${id}/photo]`.trim();
        }

        result.photo_url = item.photo_filename ? `/inventory/${id}/photo` : null;
        
        sendJSONResponse(res, 200, result);
        return;
      }

      // Обробка неправильних методів
      const allowedMethods = {
        '/register': ['POST'],
        '/inventory': ['GET'],
        '/search': ['POST']
      };

      for (const [route, methods] of Object.entries(allowedMethods)) {
        if (pathname === route && !methods.includes(method)) {
          return sendError(res, 405, `Метод ${method} не дозволено для ${route}`);
        }
      }

      sendError(res, 404, 'Маршрут не знайдено');
      
    } catch (error) {
      console.error('❌ Помилка обробки запиту:', error);
      sendError(res, 500, 'Внутрішня помилка сервера');
    }
  });

  return server;
}

// Головна функція запуску
function startServer() {
  console.log('🔧 Запуск сервера...');
  console.log(`📊 Параметри:`);
  console.log(`   Host: ${options.host}`);
  console.log(`   Port: ${options.port}`);
  console.log(`   Cache: ${options.cache}`);

  if (!ensureCacheDirectory(options.cache)) {
    process.exit(1);
  }

  loadInventory();

  const server = createServer();

  server.listen(options.port, options.host, () => {
    console.log('✅ Сервер запущено успішно!');
    console.log(`🌐 Сервер доступний за адресою: http://${options.host}:${options.port}`);
    console.log(`📁 Директорія кешу: ${path.resolve(options.cache)}`);
    console.log('📚 Документація доступна за адресою: http://localhost:3000/docs');
    console.log('🌐 Веб форми доступні за адресою: http://localhost:3000/RegisterForm.html');
    console.log('⏰ Сервер запущено:', new Date().toLocaleString());
    console.log('🛑 Для зупинки сервера натисніть Ctrl+C');
  });

  server.on('error', (error) => {
    console.error('❌ Помилка сервера:', error.message);
    if (error.code === 'EADDRINUSE') {
      console.log(`⚠️  Порт ${options.port} вже викостовується. Спробуйте інший порт.`);
    }
    process.exit(1);
  });

  process.on('SIGINT', () => {
    console.log('\n🛑 Зупинка сервера...');
    server.close(() => {
      console.log('✅ Сервер зупинено');
      process.exit(0);
    });
  });
}

// Запускаємо сервер
startServer();