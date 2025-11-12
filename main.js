// main.js
const { Command } = require('commander');
const http = require('http');
const fs = require('fs');
const path = require('path');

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

// Функція для створення директорії кешу, якщо вона не існує
function ensureCacheDirectory(cachePath) {
  try {
    if (!fs.existsSync(cachePath)) {
      fs.mkdirSync(cachePath, { recursive: true });
      console.log(`✅ Створено директорію кешу: ${cachePath}`);
    } else {
      console.log(`✅ Директорія кешу вже існує: ${cachePath}`);
    }
    return true;
  } catch (error) {
    console.error(`❌ Помилка при створенні директорії кешу: ${error.message}`);
    return false;
  }
}

// Створюємо сервер
function createServer() {
  const server = http.createServer((req, res) => {
    // Логуємо запити
    console.log(`📨 Отримано запит: ${req.method} ${req.url}`);
    
    // Простий маршрутизатор
    if (req.url === '/' || req.url === '/index') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Backend Course 2025-6</title>
            <meta charset="utf-8">
        </head>
        <body>
            <h1>🚀 Веб сервер Backend Course 2025-6</h1>
            <p>Host: ${options.host}</p>
            <p>Port: ${options.port}</p>
            <p>Cache directory: ${options.cache}</p>
            <p>Час запуску: ${new Date().toLocaleString()}</p>
        </body>
        </html>
      `);
    } else if (req.url === '/api/info') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        project: 'Backend Course 2025-6',
        host: options.host,
        port: options.port,
        cache: options.cache,
        timestamp: new Date().toISOString()
      }, null, 2));
    } else {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>404 - Сторінку не знайдено</title>
            <meta charset="utf-8">
        </head>
        <body>
            <h1>❌ 404 - Сторінку не знайдено</h1>
            <p>Шлях ${req.url} не існує</p>
            <a href="/">На головну</a>
        </body>
        </html>
      `);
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

  // Перевіряємо та створюємо директорію кешу
  if (!ensureCacheDirectory(options.cache)) {
    process.exit(1);
  }

  // Запускаємо сервер
  const server = createServer();

  server.listen(options.port, options.host, () => {
    console.log('✅ Сервер запущено успішно!');
    console.log(`🌐 Сервер доступний за адресою: http://${options.host}:${options.port}`);
    console.log(`📁 Директорія кешу: ${path.resolve(options.cache)}`);
    console.log('⏰ Сервер запущено:', new Date().toLocaleString());
    console.log('🛑 Для зупинки сервера натисніть Ctrl+C');
  });

  // Обробка помилок сервера
  server.on('error', (error) => {
    console.error('❌ Помилка сервера:', error.message);
    if (error.code === 'EADDRINUSE') {
      console.log(`⚠️  Порт ${options.port} вже використовується. Спробуйте інший порт.`);
    }
    process.exit(1);
  });

  // Обробка сигналу завершення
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