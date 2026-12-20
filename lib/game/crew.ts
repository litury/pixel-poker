export const rivals = {
  rock: {name:"Эйс", english:"Ace", portrait:1, hint:"Эйс редко повышает без сильной руки.", hintEn:"Ace rarely raises without a strong hand."},
  tag: {name:"Ривер", english:"River", portrait:4, hint:"Ривер выбирает сильные руки и играет решительно.", hintEn:"River plays strong hands aggressively."},
  lag: {name:"Джек", english:"Jack", portrait:3, hint:"Джек играет много рук и часто повышает.", hintEn:"Jack plays many hands and raises often."},
  station: {name:"Чип", english:"Chip", portrait:2, hint:"Чип часто уравнивает даже со слабой парой.", hintEn:"Chip often calls even with a weak pair."},
  maniac: {name:"Блафф", english:"Bluff", portrait:5, hint:"Блафф часто ставит без готовой комбинации.", hintEn:"Bluff often bets without a made hand."},
} as const;

export type Personality = keyof typeof rivals;
