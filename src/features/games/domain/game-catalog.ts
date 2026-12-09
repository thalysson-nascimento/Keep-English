export interface GameWord {
  id: string;
  en: string;
  pt: string;
  sentence: string;
}

export interface Game {
  id: string;
  cover: string;
  words: readonly GameWord[];
}

// Compact source: "en|pt|sentence". The id is the English word with dashes.
function words(...rows: string[]): GameWord[] {
  return rows.map((row) => {
    const [en, pt, sentence] = row.split("|");
    return { id: en.replaceAll(" ", "-"), en, pt, sentence };
  });
}

export const games: readonly Game[] = [
  {
    id: "body",
    cover: "face",
    words: words(
      "hair|cabelo|She has long, curly ___.",
      "hand|mão|Raise your ___ if you know the answer.",
      "foot|pé|I hurt my ___ playing soccer.",
      "eye|olho|Close one ___ and look at the star.",
      "face|rosto|Wash your ___ every morning.",
      "nose|nariz|The clown has a red ___.",
      "mouth|boca|Open your ___ wide, please.",
      "ear|orelha|Put the phone next to your ___.",
      "arm|braço|He carries the baby in his ___.",
      "leg|perna|My ___ is tired after the run.",
      "head|cabeça|Wear a hat on your ___ in the sun.",
      "finger|dedo|She wears a ring on her ___.",
      "tooth|dente|The child lost a baby ___.",
      "knee|joelho|He fell and scraped his ___.",
      "neck|pescoço|The giraffe has a very long ___.",
      "shoulder|ombro|Put your bag on your ___.",
      "tongue|língua|The dog's ___ is pink.",
      "eyebrow|sobrancelha|He raised one ___ in surprise.",
      "elbow|cotovelo|Don't put your ___ on the table.",
      "heart|coração|My ___ beats fast when I run.",
    ),
  },
  {
    id: "house",
    cover: "house",
    words: words(
      "house|casa|We live in a small yellow ___.",
      "door|porta|Please close the ___ behind you.",
      "window|janela|Open the ___ to let air in.",
      "bed|cama|I go to ___ at ten o'clock.",
      "chair|cadeira|Sit on this ___, please.",
      "table|mesa|Dinner is on the ___.",
      "sofa|sofá|We watch TV on the ___.",
      "lamp|luminária|Turn on the ___ to read.",
      "clock|relógio|The ___ on the wall is slow.",
      "key|chave|I can't find my ___.",
      "mirror|espelho|She looks in the ___ before leaving.",
      "roof|telhado|A cat is sleeping on the ___.",
      "stairs|escada|Walk up the ___ to the bedroom.",
      "bathtub|banheira|The baby plays in the ___.",
      "pillow|travesseiro|My ___ is soft.",
      "fridge|geladeira|The milk is in the ___.",
      "cup|xícara|Would you like a ___ of tea?",
      "plate|prato|Put the cake on the ___.",
      "sink|pia|Wash the dishes in the ___.",
      "towel|toalha|Dry your hands with the ___.",
    ),
  },
  {
    id: "fruits",
    cover: "strawberry",
    words: words(
      "apple|maçã|An ___ a day keeps the doctor away.",
      "banana|banana|Monkeys love to eat a ___.",
      "orange|laranja|I drink ___ juice at breakfast.",
      "grape|uva|This ___ is sweet and purple.",
      "strawberry|morango|I want a ___ milkshake.",
      "pineapple|abacaxi|The ___ has a spiky crown.",
      "watermelon|melancia|A ___ is perfect on a hot day.",
      "lemon|limão|This ___ is very sour.",
      "pear|pera|The green ___ is ripe.",
      "cherry|cereja|Put a ___ on top of the cake.",
      "mango|manga|The ___ is yellow and juicy.",
      "peach|pêssego|This ___ is soft and fuzzy.",
      "coconut|coco|We drink water from a ___ at the beach.",
      "kiwi|kiwi|A ___ is brown outside and green inside.",
      "plum|ameixa|The ___ tree is full of fruit.",
      "avocado|abacate|I make guacamole with ___.",
      "papaya|mamão|___ is great for breakfast.",
      "blueberry|mirtilo|I put a ___ on my pancake.",
      "melon|melão|Cut the ___ into slices.",
      "fig|figo|A ___ is purple and sweet.",
    ),
  },
  {
    id: "airport",
    cover: "airplane",
    words: words(
      "airplane|avião|The ___ takes off at noon.",
      "passport|passaporte|Show your ___ at the counter.",
      "ticket|passagem|I bought a ___ to London.",
      "suitcase|mala|My ___ is too heavy.",
      "gate|portão|Our flight leaves from ___ 12.",
      "pilot|piloto|The ___ speaks to the passengers.",
      "runway|pista|The plane is on the ___.",
      "seat|assento|My ___ is next to the window.",
      "backpack|mochila|I carry my laptop in a ___.",
      "map|mapa|Look at the ___ to find the hotel.",
      "tower|torre|The control ___ talks to the pilots.",
      "taxi|táxi|We took a ___ to the airport.",
      "bus|ônibus|The ___ goes to the city center.",
      "helicopter|helicóptero|A ___ can land on a roof.",
      "sunglasses|óculos de sol|Wear your ___ at the beach.",
      "cart|carrinho|Put the bags on the ___.",
      "flag|bandeira|Every country has a ___.",
      "seatbelt|cinto de segurança|Fasten your ___, please.",
      "coffee|café|I need a ___ before the flight.",
      "wallet|carteira|My money is in my ___.",
    ),
  },
  {
    id: "animals",
    cover: "cat",
    words: words(
      "dog|cachorro|My ___ loves to play fetch.",
      "cat|gato|The ___ is sleeping on the sofa.",
      "bird|pássaro|A ___ is singing in the tree.",
      "fish|peixe|The ___ swims in the bowl.",
      "cow|vaca|The ___ gives us milk.",
      "pig|porco|The pink ___ rolls in the mud.",
      "horse|cavalo|She rides a white ___.",
      "duck|pato|The ___ swims in the lake.",
      "rabbit|coelho|The ___ eats a carrot.",
      "lion|leão|The ___ is the king of the jungle.",
      "elephant|elefante|The ___ has big ears.",
      "frog|sapo|The green ___ jumps very high.",
      "snake|cobra|The ___ has no legs.",
      "turtle|tartaruga|The ___ walks very slowly.",
      "bee|abelha|A ___ makes honey.",
      "butterfly|borboleta|The ___ has colorful wings.",
      "mouse|rato|The ___ likes cheese.",
      "sheep|ovelha|A ___ gives us wool.",
      "chicken|galinha|The ___ lays eggs.",
      "owl|coruja|The ___ is awake at night.",
    ),
  },
  {
    id: "clothes",
    cover: "hat",
    words: words(
      "shirt|camisa|He is wearing a blue ___.",
      "pants|calça|These ___ are too long.",
      "dress|vestido|She wears a red ___ to the party.",
      "shoe|sapato|I lost my left ___.",
      "sock|meia|This ___ has a hole.",
      "hat|chapéu|The cowboy wears a big ___.",
      "cap|boné|He wears his ___ backwards.",
      "jacket|jaqueta|Take a ___, it's cold outside.",
      "skirt|saia|Her ___ is short and pink.",
      "scarf|cachecol|Wear a ___ in the winter.",
      "glove|luva|I lost one ___ in the snow.",
      "belt|cinto|These pants need a ___.",
      "boot|bota|Put on your rain ___.",
      "tie|gravata|He wears a ___ to work.",
      "shorts|bermuda|I wear ___ at the beach.",
      "sweater|suéter|Grandma knitted me a ___.",
      "button|botão|A ___ fell off my shirt.",
      "umbrella|guarda-chuva|Take an ___, it's raining.",
      "ring|anel|She has a gold ___.",
      "bag|bolsa|My keys are in my ___.",
    ),
  },
];

export function findGame(gameId: string): Game | undefined {
  return games.find((game) => game.id === gameId);
}
