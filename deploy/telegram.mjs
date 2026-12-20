import {setTimeout as wait} from "node:timers/promises";

const token = process.env.TELEGRAM_BOT_TOKEN;
const username = process.env.TELEGRAM_BOT;
if (!token || !/^PixelPoker(Game|Dev)Bot$/.test(username)) throw new Error("Missing bot configuration");

async function telegram(method, body = {}) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(40000),
  });
  const data = await response.json();
  if (data.ok) return data.result;
  if (method === "sendMessage" && [400, 403].includes(response.status)) {
    console.warn("Message unavailable", response.status);
    return;
  }
  if (data.parameters?.retry_after) await wait(data.parameters.retry_after * 1000);
  throw new Error(method + " " + response.status);
}

const link = "https://t.me/" + username + "?startapp=";
const recent = new Map();
async function reply(message) {
  if (message?.chat.type !== "private" || message.from?.is_bot || !message.text) return;
  const chat = message.chat.id;
  const command = message.text.split(/[ @]/)[0].toLowerCase();
  const russian = message.from?.language_code?.split("-")[0] === "ru";
  const help = command === "/help";
  const text = russian
    ? help
      ? "С тренером: выберите «Играть с AI-тренером». Нажмите «Почему?», чтобы разобрать ход.\n\nС друзьями: откройте «Стол с друзьями» и отправьте ссылку на стол."
      : "♠️ Pixel Poker\n\nНачните с AI-тренером, соберите друзей за столом или сыграйте дуэль за рейтинг."
    : help
      ? "Choose the coach to practice. Tap Why? to review a move.\n\nTo play together, create a private table and share the table link."
      : "♠️ Pixel Poker\n\nPractice with an AI coach, invite friends to a private table or play a ranked duel.";
  const now = Date.now();
  for (const [id, entry] of recent) if (now - entry.time > 5000) recent.delete(id);
  if (recent.get(chat)?.command === command) return;
  const share = new URLSearchParams({url:link+"share", text:russian ? "Сыграем в покер?" : "Fancy a game of poker?"});
  const actions = [{text:russian ? "Поделиться" : "Share", url:"https://t.me/share/url?" + share}];
  if (username === "PixelPokerGameBot") {
    actions.unshift({text:russian ? "Канал" : "Channel (RU)", url:"https://t.me/PixelPokerGame"});
  }
  await telegram("sendMessage", {
    chat_id:chat,
    text,
    reply_markup:{inline_keyboard:[
      [{text:russian ? "За стол" : "Play", url:link+"bot"}],
      actions,
      [{text:russian ? "Стикеры" : "Stickers", url:"https://t.me/addstickers/PixelPokerMood"}],
    ]},
  });
  recent.set(chat, {time:now, command});
}

async function run() {
  if ((await telegram("getMe")).username !== username) throw new Error("Wrong bot");
  if ((await telegram("getWebhookInfo")).url) throw new Error("Webhook configured");
  for (const [language, play, help] of [["", "Play poker", "How to play"], ["ru", "Играть в покер", "Как играть"]]) {
    await telegram("setMyCommands", {language_code: language, scope:{type:"all_private_chats"},
      commands:[{command:"start", description:play}, {command:"help", description:help}]});
  }
  console.log("Ready", username);
  let offset = 0;
  for (;;) {
    try {
      const updates = await telegram("getUpdates", {offset, timeout:25, allowed_updates:["message"]});
      for (const update of updates) {
        await reply(update.message);
        offset = update.update_id + 1;
      }
    } catch (error) {
      console.warn("Telegram unavailable", error.name);
      await wait(5000);
    }
  }
}

run().catch(error => {
  console.error("Bot startup failed", error.name);
  process.exitCode = 1;
});
