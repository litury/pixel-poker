# Pixel Poker

[English](README.md) · [Web](https://pixelpoker.online) · [Telegram](https://t.me/PixelPokerGameBot?startapp) · [VK](https://vk.ru/games/app54982045)

Техасский холдем с друзьями. За одним столом можно играть из браузера, Telegram и VK.

[![Откройте стол Pixel Poker](docs/media/social.jpg)](https://pixelpoker.online)

- **Быстрый стол.** Присоединяйтесь к игре без приглашения.
- **Стол с друзьями.** Отправьте друзьям код стола.
- **Дуэль.** За шесть раздач наберите больше фишек, чем соперник.
- **Тренировка.** Сыграйте с ботами и сравните свой ход с советом тренера.

[Смотреть раздачу · 10 секунд](docs/media/hand.webp)

## Локальный запуск

Node.js 22 · Bun 1.4.3 · Docker

```sh
npm ci
npm run dev
```

Откройте [лобби](http://127.0.0.1:5191). Тренер работает без ключей API. При остановке временная база удаляется.

[Настройка](LOCAL.md) · [Архитектура](docs/architecture.md) · [Участие](CONTRIBUTING.md) · [Авторы](CREDITS.md) · [Сообщить об ошибке](https://github.com/litury/pixel-poker/issues/new/choose)
