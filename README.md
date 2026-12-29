# Pixel Poker

[Русский](README.ru.md) · [Web](https://pixelpoker.online) · [Telegram](https://t.me/PixelPokerGameBot?startapp) · [VK](https://vk.ru/games/app54982045)

Play Texas Hold'em at the same table from a browser, Telegram or VK.

[![Play Pixel Poker](docs/media/social.jpg)](https://pixelpoker.online)

- **Quick table.** Join a game without an invite.
- **Private table.** Share a table code with friends.
- **Ranked duel.** Finish six hands with more chips than your opponent.
- **Practice.** Play against bots and compare your decisions with the coach's advice.

[Watch a hand · 10 seconds](docs/media/hand.webp)

## Run locally

Node.js 22 · Bun 1.4.3 · Docker

```sh
npm ci
npm run dev
```

Open the [lobby](http://127.0.0.1:5191). The coach needs no API keys. The development database is discarded on shutdown.

[Setup (RU)](LOCAL.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Credits](CREDITS.md) · [Report a bug](https://github.com/litury/pixel-poker/issues/new/choose)
