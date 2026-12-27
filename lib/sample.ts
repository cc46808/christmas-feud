import { fastMoneyDefaults, type Config, type Question } from "./game.ts";

function question(prompt: string, entries: [string, number][]): Question {
  return { prompt, answers: entries.map(([text, points]) => ({ text, points })) };
}

// Survey values are always the original points. Only the main-round bank is multiplied.
export function christmasSurvey() {
  return {
    rounds: [
      question("Name something you might leave out on a plate for Santa on Christmas Eve.", [
        ["Chocolate chip cookies", 46],
        ["Glass of milk", 31],
        ["Carrots for the reindeer", 12],
        ["Gingerbread cookies", 7],
        ["Thank you note / letter", 4],
      ]),
      question("Name a holiday movie character kids love to watch during Christmas.", [
        ["The Grinch", 40],
        ["Kevin McCallister (Home Alone)", 26],
        ["Buddy the Elf", 18],
        ["Frosty the Snowman", 11],
        ["Rudolph the Red-Nosed Reindeer", 5],
      ]),
      question("Name a present an 8-year-old might hope to find under the tree.", [
        ["Video game console or game (Nintendo Switch, PS5)", 38],
        ["Lego sets", 29],
        ["Bicycle or scooter", 15],
        ["Tablet or phone", 11],
        ["Board games or card games", 7],
      ]),
      question("Name something you do outside on a snow day during Christmas break.", [
        ["Build a snowman", 44],
        ["Go sledding / tobogganing", 30],
        ["Have a snowball fight", 16],
        ["Make snow angels", 7],
        ["Catch snowflakes on your tongue", 3],
      ]),
      question("Name something a 10-year-old hopes to find in their Christmas stocking.", [
        ["Gift cards (Roblox, V-Bucks, Amazon)", 38],
        ["Candy or chocolate bars", 28],
        ["Cash or coins", 18],
        ["AirPods or phone accessories", 10],
        ["Fidget toys or small games", 6],
      ]),
      question("Name the worst gift to get on Christmas morning when you were hoping for a toy.", [
        ["Socks or underwear", 44],
        ["Clothes / Sweaters", 26],
        ["School supplies or books", 16],
        ["A lump of coal", 8],
        ["Toiletries (Toothbrush, soap)", 6],
      ]),
      question("Name a famous Christmas song that kids love to sing out loud.", [
        ["Jingle Bells", 41],
        ["Rudolph the Red-Nosed Reindeer", 27],
        ["Last Christmas", 15],
        ["All I Want for Christmas Is You", 11],
        ["Frosty the Snowman", 6],
      ]),
      question("Name something families do together to get ready for Christmas.", [
        ["Decorate the Christmas tree", 48],
        ["Bake cookies or gingerbread houses", 24],
        ["Put up outside lights", 14],
        ["Wrap presents", 9],
        ["Watch Christmas movies", 5],
      ]),
    ],
    fastMoney: [
      [
        question("Name something a 14-year-old hopes to receive as a main Christmas present.", [
          ["New phone or upgraded tech (iPhone, Android)", 39],
          ["Cash or Visa gift cards", 28],
          ["Gaming console or PC accessories", 17],
          ["Wireless headphones / Earbuds (AirPods)", 10],
          ["Brand-name clothes / Sneakers", 6],
        ]),
        question("Name a Christmas holiday movie that teenagers actually enjoy watching.", [
          ["Elf", 36],
          ["Home Alone", 30],
          ["How the Grinch Stole Christmas (Live Action / Animated)", 18],
          ["National Lampoon's Christmas Vacation", 10],
          ["The Nightmare Before Christmas", 6],
        ]),
        question("Name the best part of Christmas break for high school students.", [
          ["Sleeping in late / No alarm clock", 48],
          ["No homework, tests, or schoolwork", 25],
          ["Hanging out with friends", 14],
          ["Getting presents and cash", 8],
          ["Eating delicious holiday food", 5],
        ]),
        question("Name something teens buy for their friends as a Secret Santa or White Elephant gift.", [
          ["Funny or oversized socks", 34],
          ["Gift cards (Coffee, fast food, gaming)", 28],
          ["Sweets / Candy / Snack boxes", 18],
          ["Scented candles or lotions", 12],
          ["Gag gifts / Inside joke items", 8],
        ]),
        question("Name a reason you might stay up late on Christmas Eve.", [
          ["Trying to catch Santa / see Santa", 42],
          ["Waiting to open presents", 28],
          ["Eating Christmas treats or cookies", 15],
          ["Watching Christmas movies", 10],
          ["Too excited to sleep", 5],
        ]),
      ],
      [
        question("Name something teenagers do on Christmas Day when they are bored.", [
          ["Scroll on social media (TikTok, Instagram)", 42],
          ["Play video games", 25],
          ["Text / FaceTime friends", 16],
          ["Binge-watch movies or Netflix", 11],
          ["Take a long nap", 6],
        ]),
        question("Name something teens complain about during family Christmas gatherings.", [
          ["Having to pose for too many family photos", 35],
          ["Waking up too early", 27],
          ["Having to dress up / wear uncomfortable clothes", 18],
          ["Awkward small talk with relatives", 13],
          ["Bad or boring Christmas music playing", 7],
        ]),
        question("Name something a 16-year-old hopes to receive as a major Christmas gift.", [
          ["Car or money toward buying a car", 41],
          ["Cash or Visa / digital gift cards", 31],
          ["Latest smartphone / Laptop / Tech upgrade", 15],
          ["Concert / Event tickets", 8],
          ["Designer clothes or sneakers", 5],
        ]),
        question("Name a reason a 16-year-old might drive around on Christmas Eve.", [
          ["Looking at Christmas neighborhood light displays", 38],
          ["Last-minute gift shopping", 30],
          ["Going to a friend's house or holiday party", 17],
          ["Picking up fast food or coffee (Starbucks/Boba)", 9],
          ["Attending a Christmas Eve religious service", 6],
        ]),
        question("Name a topping or decoration you put on a gingerbread man.", [
          ["Frosting / Icing", 45],
          ["Gumdrops", 25],
          ["Sprinkles", 18],
          ["M&Ms or chocolate chips", 8],
          ["Raisins", 4],
        ]),
      ],
    ],
    tiebreakers: [
      question("Name something you need to build the perfect snowman.", [
        ["Snow", 38],
        ["Carrot for the nose", 32],
        ["Sticks / Twigs for arms", 14],
        ["Buttons or pebbles for eyes", 10],
        ["Hat and scarf", 6],
      ]),
      question("Name a place you might hang a Christmas ornament.", [
        ["On a Christmas tree branch", 65],
        ["On a mantle or fireplace", 15],
        ["On a door or wreath", 10],
        ["In a window", 6],
        ["On the staircase railing", 4],
      ]),
    ],
  };
}

export function sampleConfig(): Config {
  return {
    title: "Christmas Feud",
    sample: false,
    teams: [
      { name: "The Jingle Belles", players: ["Player 1", "Player 2", "Player 3", "Player 4"] },
      { name: "The Holly Jollies", players: ["Player 1", "Player 2", "Player 3", "Player 4"] },
    ],
    ...christmasSurvey(),
    ...fastMoneyDefaults(),
    library: [],
    sounds: {},
  };
}
