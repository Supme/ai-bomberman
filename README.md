# 💣 AI Bomberman

Браузерная игра **AI Bomberman** на Next.js + TypeScript. Поле 15×13, боты-соперники, бонусы, взрывы и таблица лидеров. Игра полностью работает на клиенте (Canvas 2D), сервер нужен только для страницы, API таблицы лидеров и хранения результатов.

**Возможности:**

- 🎮 Классический геймплей: раунды, 3 жизни, таймер раунда 3 минуты, отсчёт 3 · 2 · 1 · GO!
- 🤖 Боты-соперники с собственным ИИ (ставят бомбы, уворачиваются, преследуют)
- 🎁 Бонусы из разбитых кирпичей: +1 бомба, +1 радиус взрыва, +1 жизнь, «кроссовки-скороходы» (ускорение ×1.55 на 10 секунд, не стакается)
- 🏆 Таблица лидеров — результаты сохраняются на сервере (SQLite через Prisma)
- 🔊 Звуковые эффекты, пауза, поддержка мобильных (экранный джойстик)
- ⌨️ Управление: `WASD` / стрелки — движение, `Пробел` — бомба, `P` — пауза, `M` — звук

---

## Стек

| Слой | Технологии |
|---|---|
| Фреймворк | Next.js 16 (App Router), TypeScript 5, React 19 |
| Стилизация | Tailwind CSS 4, shadcn/ui, lucide-react |
| Игра | Canvas 2D (собственный движок: физика, коллизии, ИИ ботов) |
| База данных | SQLite + Prisma ORM (таблица лидеров) |
| Рантайм | Bun (рекомендуется) или Node.js |

---

## Требования

- **Bun 1.2+** (рекомендуется) — [bun.sh](https://bun.sh) · *или* **Node.js 20.9+** с npm
- ОС: Linux / macOS. На Windows используйте **WSL2** — скрипты проекта рассчитаны на Unix (`tee`, `NODE_ENV=…`)
- ~500 МБ на диске. Внешние сервисы (СУБД, Redis и т.п.) **не нужны** — база это обычный файл SQLite

---

## Запуск на своём компьютере

### 1. Получите код и установите зависимости

```bash
git clone <URL-вашего-репозитория> ai-bomberman
cd ai-bomberman

bun install        # вариант с npm: npm install
```

### 2. Настройте базу данных

Создайте файл `.env` в корне проекта:

```dotenv
# Путь к файлу SQLite. Можно указать абсолютный путь (как в примере)
# либо относительный — он считается от папки prisma/, т.е. file:../db/custom.db
DATABASE_URL="file:/ПОЛНЫЙ/ПУТЬ/К/ПРОЕКТУ/db/custom.db"
```

Создайте папку и саму базу, заодно сгенерируется Prisma-клиент:

```bash
mkdir -p db
bun run db:push    # вариант с npm: npx prisma db push
```

### 3. Запустите dev-сервер

```bash
bun run dev        # вариант с npm: npm run dev
```

Откройте **http://localhost:3000** — игра работает в режиме горячей перезагрузки.

### Полезные команды разработки

| Команда | Что делает |
|---|---|
| `bun run dev` | Dev-сервер на `:3000` с hot reload |
| `bun run lint` | Проверка ESLint |
| `bunx tsc --noEmit` | Проверка типов TypeScript |
| `bun run db:push` | Применить схему `prisma/schema.prisma` к базе |
| `bun run db:generate` | Сгенерировать Prisma-клиент |
| `bun run db:reset` | Сбросить базу (удалит данные таблицы лидеров!) |

---

## Сборка для продакшена

```bash
bun run build
```

Что происходит при сборке:

1. `next build` компилирует приложение в **standalone-режим** (задано в `next.config.ts`: `output: "standalone"`) — самодостаточную папку `.next/standalone` с минимизированным сервером, в которую трассируются все нужные зависимости, включая Prisma.
2. Скрипт дополнительно копирует в standalone статические ассеты:
   `cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/`

Запуск собранной версии:

```bash
bun run start      # это NODE_ENV=production bun .next/standalone/server.js
```

Порт и адрес можно переопределить переменными окружения:

```bash
PORT=8080 HOSTNAME=0.0.0.0 bun run start
```

> ⚠️ Важно про `.env`: standalone-сервер запускается из `.next/standalone/`, поэтому `DATABASE_URL` надёжнее задавать **переменной окружения при запуске** (см. юнит-файл systemd ниже), а не полагаться на `.env` из корня.

---

## Развёртывание на сервере

### 1. Подготовка сервера

Ubuntu/Debian — установите Bun (или Node.js 20.9+):

```bash
curl -fsSL https://bun.sh/install | bash   # Bun
# либо: curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
```

### 2. Сборка на сервере

```bash
sudo mkdir -p /opt/bomberman && sudo chown $USER /opt/bomberman
git clone <URL-вашего-репозитория> /opt/bomberman
cd /opt/bomberman

bun install
mkdir -p db
DATABASE_URL="file:/opt/bomberman/db/custom.db" bun run db:push
bun run build
```

### 3. Автозапуск через systemd

Создайте `/etc/systemd/system/bomberman.service`:

```ini
[Unit]
Description=AI Bomberman (Next.js standalone)
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/bomberman
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=HOSTNAME=127.0.0.1
Environment=DATABASE_URL=file:/opt/bomberman/db/custom.db
ExecStart=/root/.bun/bin/bun .next/standalone/server.js
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

> Проверьте путь к бинарнику: `which bun` (для Node.js: `ExecStart=/usr/bin/node /opt/bomberman/.next/standalone/server.js`).

Запуск:

```bash
sudo chown -R www-data:www-data /opt/bomberman
sudo systemctl daemon-reload
sudo systemctl enable --now bomberman
sudo systemctl status bomberman
```

<details>
<summary><b>Альтернатива: PM2</b></summary>

```bash
npm i -g pm2
cd /opt/bomberman
DATABASE_URL="file:/opt/bomberman/db/custom.db" PORT=3000 \
  pm2 start .next/standalone/server.js --name bomberman
pm2 save && pm2 startup
```
`server.js` — обычный Node-совместимый файл, Bun для PM2 не обязателен.

</details>

### 4. Обратный прокси (nginx)

```nginx
server {
    listen 80;
    server_name games.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/bomberman /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

HTTPS добавляется стандартно через `certbot --nginx`.

### 5. Обновление приложения

```bash
cd /opt/bomberman
git pull
bun install
bun run build
sudo systemctl restart bomberman
```

---

## Запуск в Docker

Альтернатива ручному деплою. Образ собирается в три этапа (зависимости по `bun.lock` → сборка standalone → минимальный рантайм на Node 22), SQLite-база с таблицей лидеров инициализируется прямо при сборке и лежит в `/app/db`.

```bash
docker build -t ai-bomberman .

# запуск с постоянным хранилищем для таблицы лидеров
docker run -d --name bomberman \
  -p 3000:3000 \
  -v bomberman-db:/app/db \
  ai-bomberman
```

- `-v bomberman-db:/app/db` — volume для `db/custom.db`: при первом запуске пустой named volume автоматически наполняется базой из образа, данные лидерборда переживают пересоздание контейнера. Без volume результаты пропадут вместе с контейнером
- Другой порт: `-p 8080:3000`
- Переменные окружения уже заданы в образе (`DATABASE_URL=file:/app/db/custom.db`), при необходимости переопределите через `-e`

<details>
<summary><b>Docker Compose</b></summary>

```yaml
services:
  bomberman:
    build: .
    ports:
      - "3000:3000"
    volumes:
      - bomberman-db:/app/db
    restart: unless-stopped

volumes:
  bomberman-db:
```

Запуск: `docker compose up -d --build`

</details>

---

## База данных и таблица лидеров

- Игра — **клиентская** (Canvas), единственное серверное состояние — таблица лидеров: API `GET/POST /api/scores` и модель `Score` (`name`, `score`, `rounds`, `createdAt`) в `prisma/schema.prisma`.
- Данные лежат в файле SQLite (`db/custom.db`). **Резервная копия = скопировать этот файл.**
- Очистить таблицу лидеров: `bun run db:reset`, либо удалить файл `db/custom.db` и снова выполнить `bun run db:push`.
- После изменения схемы БД применяйте изменения командой `bun run db:push` (и перезапускайте прод-процесс).

---

## Структура проекта

```
├── prisma/schema.prisma      # схема БД (модель Score — таблица лидеров)
├── db/custom.db              # файл SQLite (создаётся командой db:push)
├── public/                   # статика
└── src/
    ├── app/                  # маршруты Next.js: страница, API /api/scores
    ├── components/game/      # UI: GameShell, GameBoard (canvas), Hud, Leaderboard…
    ├── components/ui/        # shadcn/ui компоненты
    └── lib/
        ├── game/             # ядро игры: engine, renderer, level, audio, constants
        └── db.ts             # клиент Prisma (синглтон)
```

---

## Устранение неполадок

| Проблема | Решение |
|---|---|
| `@prisma/client did not initialize yet. Please run "prisma generate"` | Выполните `bun run db:push` (или `bun run db:generate`) |
| `Error code 14: Unable to open the database file` | Проверьте `DATABASE_URL`, что папка `db/` существует и процесс имеет права на запись |
| Таблица лидеров пуста / `500` на `/api/scores` | База не создана: `mkdir -p db && bun run db:push`, затем перезапуск |
| Порт 3000 занят | Для прода: `PORT=3001 bun run start`. Для dev порт задан в скрипте `dev` (можно запустить напрямую: `bunx next dev -p 3001`) |
| Изменения схемы не видны в проде | Пересоберите (`bun run build`) и перезапустите сервис |
