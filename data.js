/* ============================================================
   Their world — every favourite, every little love angle
   ============================================================ */
window.LoveData = (() => {
  "use strict";

  const PROFILES = {
    him: {
      key: "him",
      name: "Him",
      short: "Dodo",
      emoji: "🖤",
      token: "🐱",
      tagline: "Autumn evenings, black tees & Arijit on repeat",
      color: "#3a3347",
      soft: "#efe9f6",
      badge: "Cats & Dogs · Paris & Greece · Black",
      categories: [
        { icon: "🐾", label: "Animals", items: ["Cats and Dogs"] },
        { icon: "✈️", label: "Travel destination", items: ["Paris", "Greece"] },
        { icon: "🍂", label: "Season & weather", items: ["Autumn", "Breezy evening"] },
        { icon: "🎬", label: "Genre", items: ["Rom-Com", "Supernatural"] },
        { icon: "🎧", label: "Favourite artist", items: ["Arijit Singh", "Darshan Raval", "Jass Manak"] },
        { icon: "👕", label: "Clothing / shoe size", items: ["Oversized Dress", "Size 6"] },
        { icon: "🏷️", label: "Favourite clothing brand", items: ["H&M"] },
        { icon: "🫧", label: "Scent", items: ["Wild Stone"] },
        { icon: "🌸", label: "Flower", items: ["Lotus", "Sunflower", "Water Lily"] },
        { icon: "🖤", label: "Colour", items: ["Black"] },
        { icon: "🚫", label: "Foods he absolutely hates", items: ["Green Vegetables", "Curd"] },
        { icon: "🍽️", label: "Favourite cuisine & go-to", items: ["Non-Veg"] },
        { icon: "🍮", label: "Favourite dessert", items: ["Rasgulla", "Gulab Jamun"] },
        { icon: "🍨", label: "Ice cream flavour", items: ["Chocolate", "Cookies & Cream"] },
        { icon: "🍫", label: "Chocolate", items: ["Galaxy", "Dairy Milk", "KitKat", "Hershey"] },
        { icon: "🥙", label: "Favourite street food", items: ["Pani Puri", "Chaat", "Poha"] },
        { icon: "🍲", label: "Comfort food", items: ["Dal + Rice", "Mashed Potato", "Potato Fries"] }
      ],
      favoriteMoment: "Sharing Notes with each other about our feelings"
    },
    her: {
      key: "her",
      name: "Her",
      short: "Lado",
      emoji: "🌸",
      token: "🐦",
      tagline: "Soft colours, dramatic skies & chocolate brownie 🤌",
      color: "#e7a0b4",
      soft: "#fff0f4",
      badge: "Cute animals · Switzerland · Soft colours",
      categories: [
        { icon: "🐾", label: "Animal", quote: "all cute animals , fav birds and cats", items: ["All cute animals", "Birds", "Cats"] },
        { icon: "🏔️", label: "Travel destination", quote: "Switzerland vo saari jagah jaha greenery or mountains or sightseeing krna pasand hai bohot", items: ["Switzerland", "Greenery", "Mountains & sightseeing"] },
        { icon: "🍂", label: "Season & weather", quote: "autumn , i love both sunset and sunrise ( dramatic clouds+winds )", items: ["Autumn", "Sunrise", "Sunset", "Dramatic clouds & winds"] },
        { icon: "🎬", label: "Genre", quote: "rom-com , case wali movies , Korean drama , or thoda bohot anime", items: ["Rom-com", "Case wali movies", "Korean drama", "Thoda bohot anime"] },
        { icon: "🎧", label: "Fav artist name", quote: "arijit singh , armaan malik , atif asalam , shreya ghoshal , pritam , kk , rahat fateh ali khan , jubin nautiyal , darshan raval , or eng ke alag hain", items: ["Arijit Singh", "Armaan Malik", "Atif Aslam", "Shreya Ghoshal", "Pritam", "KK", "Rahat Fateh Ali Khan", "Jubin Nautiyal", "Darshan Raval", "English playlist (alag hain)"] },
        { icon: "👗", label: "Clothing / shoe size", quote: "I can not describe my fav clothing style , shoe size is 8", items: ["Shoe size 8", "Style: can't describe it, just feels right"] },
        { icon: "🛍️", label: "Favourite clothing brand", quote: "ese alag se koi particular brand nhi pasand jiski quality fitting or style achi lagi vo pasand kr leti hu… ab jakr khud lene shuru hi kiya hai so no specific brand lekin dhund rhi hu", items: ["No specific brand", "Quality · fitting · style", "Still exploring"] },
        { icon: "🫧", label: "Scent", quote: "bohot choosy hu or express krna nhi aata but i like perfumes very much", items: ["Perfumes", "Very choosy", "Still finding 'the one'"] },
        { icon: "🌹", label: "Flower", quote: "i dont know , saab… rose aj kal bohot overhype ho gye hai but still sunder lagte hain… pta lagane mai help krna mera fav flower", items: ["Roses in every colour", "Still deciding", "A little mission for us 🌸"] },
        { icon: "🎨", label: "Colour", quote: "all soft colours or ese jo meri skin tone per suit ho", items: ["All soft colours", "Whatever suits her skin tone"] },
        { icon: "🚫", label: "Foods you absolutely hate", quote: "karela bengan , saari vegies bas mumma ke hath ki hi pasand hain… mai chahti hu ki aap mere sath reh kr explore kro", items: ["Karela", "Baingan", "Most veggies (except mumma's)", "Explore together instead ♡"] },
        { icon: "🍝", label: "Favourite cuisine & go-to restaurant", quote: "italian , siolim , and which ever cafe who serves best pizza hai pasta , ramen… butter khichadi , pav bhaji , noodles , honey chilli potato and fries", items: ["Italian", "Siolim", "Best pizza & pasta café", "Ramen", "Butter khichadi", "Pav bhaji", "Noodles", "Honey chilli potato & fries 🤌"] },
        { icon: "🍮", label: "Favourite dessert", items: ["Shake", "Ice-cream", "Ras Malai", "Rabdi", "Makhan Vada"] },
        { icon: "🍨", label: "Ice cream flavour", quote: "all types of chocolate flavour (gourmet chocolate brownie 🤌)", items: ["All chocolate flavours", "Gourmet chocolate brownie 🤌"] },
        { icon: "🍫", label: "Chocolate", quote: "galaxy , daily milk silk , munch , lindt, every type of rich silk chocolate", items: ["Galaxy", "Dairy Milk Silk", "Munch", "Lindt", "Rich silk chocolates"] },
        { icon: "🥟", label: "Favourite street food", quote: "pav bhaji we can say , mai street food itna nhi khati ek jagah ke momos bohot ache lagte hai", items: ["Pav Bhaji", "Momos from that one place"] },
        { icon: "🍲", label: "Comfort food", quote: "caramelised onion spaghetti , ramen , authentic butter khichdi , sometimes maggie masala pulao mumma ke hath ke , maggie 👀", items: ["Caramelised onion spaghetti", "Ramen", "Authentic butter khichdi", "Mumma's Maggi masala pulao", "Maggie 👀"] }
      ],
      favoriteMoment: "Her words: “Uno khelna sath mai, kiss… jaab ek dusre ko ache se samajhte hai” ♡"
    }
  };

  /* Love angles woven into UNO colours, Ludo squares, and rewards */
  const UNO_COLORS = {
    autumn: { name: "Autumn", icon: "🍂", hex: "#e6944c", note: "Autumn & a breezy evening" },
    lotus:  { name: "Lotus",  icon: "🌸", hex: "#e5799a", note: "Lotus, soft colours & roses" },
    swiss:  { name: "Swiss",  icon: "🏔️", hex: "#52b8a4", note: "Switzerland, greens & mountains" },
    midnight: { name: "Midnight", icon: "🖤", hex: "#3c3552", note: "Black, Wild Stone & Arijit nights" }
  };

  const LOVE_TOKENS = {
    him: [
      { emoji: "🐱", label: "Cat" }, { emoji: "🐶", label: "Dog" },
      { emoji: "🍂", label: "Autumn" }, { emoji: "🖤", label: "Black" }
    ],
    her: [
      { emoji: "🐱", label: "Cat" }, { emoji: "🐦", label: "Bird" },
      { emoji: "🌸", label: "Soft bloom" }, { emoji: "🏔️", label: "Mountains" }
    ]
  };

  /* Shown when a token lands on a favourite square in Ludo */
  const LUDO_LOVE_SQUARES = [
    { icon: "🎧", text: "Arijit Singh is playing in the background ♡" },
    { icon: "🍫", text: "Galaxy for him, Lindt for her — chocolate break!" },
    { icon: "🏔️", text: "Switzerland & dramatic clouds, someday soon 🏔️" },
    { icon: "🍂", text: "Autumn, sunrise AND sunset — both, always" },
    { icon: "🍮", text: "Rasgulla, Gulab Jamun & Rabdi on the table" },
    { icon: "🐱", text: "A slow blink from every cat and dog you see" },
    { icon: "🍝", text: "Siolim pizza, pasta & honey chilli potato 🤌" },
    { icon: "🌹", text: "Roses in every colour — still finding her favourite flower" },
    { icon: "🇫🇷", text: "Paris & Greece on the bucket list ✈️" },
    { icon: "🍨", text: "Gourmet chocolate brownie ice-cream 🤌" },
    { icon: "🥟", text: "Pani puri, chaat & momos from that one place" },
    { icon: "💌", text: "Sharing notes with each other about our feelings ♡" },
    { icon: "🎬", text: "Rom-com + case wali movie + K-drama night" },
    { icon: "🌻", text: "Sunflower & Water Lily for the room" },
    { icon: "🍲", text: "Comfort food & mumma's khichdi, no questions asked" }
  ];

  /* Rewards unlocked after a round win */
  const LOVE_REWARDS = [
    { icon: "💌", title: "Share a note", text: "His favourite moment of us: sharing notes with each other about our feelings. Write one for each other now." },
    { icon: "🎧", title: "A song for you", text: "Send each other one Arijit Singh, Darshan Raval or Armaan Malik song and say why it made you think of them." },
    { icon: "🍫", title: "Chocolate date", text: "Galaxy, Dairy Milk, KitKat, Hershey for him · Dairy Milk Silk, Munch, Lindt for her." },
    { icon: "🍨", title: "Ice-cream o'clock", text: "Chocolate & Cookies & Cream for him, gourmet chocolate brownie for her 🤌" },
    { icon: "🍝", title: "Siolim dinner", text: "Whichever café serves the best pizza, pasta & honey chilli potato — that's the one." },
    { icon: "🍂", title: "Autumn plan", text: "A breezy evening, dramatic clouds, and both sunrise and sunset if you can catch them." },
    { icon: "🏔️", title: "Postcard promise", text: "Switzerland's mountains and green valleys first, then Paris & Greece." },
    { icon: "🌸", title: "Flower mission", text: "Roses in every colour are lovely — help her find her favourite flower someday." },
    { icon: "🐾", title: "Cute animal break", text: "Cats and dogs for him, all cute animals and birds for her. Send each other a picture." },
    { icon: "🎬", title: "Movie night", text: "Rom-com or supernatural for him, rom-com / case wali / K-drama / anime for her." },
    { icon: "🥟", title: "Street-food walk", text: "Pani puri, chaat & poha for him; pav bhaji & that one place's momos for her." },
    { icon: "🫧", title: "Scent & soft colours", text: "Wild Stone for him, a perfume she falls in love with for her, soft colours for both." },
    { icon: "🍮", title: "Sweet stop", text: "Rasgulla & Gulab Jamun for him; shake, ras malai, rabdi & makhan vada for her." },
    { icon: "🍲", title: "Comfort night in", text: "Dal + rice + mashed potato + fries for him; caramelised onion spaghetti or butter khichdi for her." }
  ];

  /* Trivia: "How well do you know me?" — about = whose favourites are being asked */
  const QUIZ = [
    { about: "him", q: "Which two travel destinations are at the top of his list?", opts: ["Paris & Greece", "Switzerland & Italy", "Tokyo & Bali", "Goa & Manali"], a: 0, angle: "Paris & Greece ✈️ — and he'd love to see them with you." },
    { about: "him", q: "What colour does he love?", opts: ["White", "Black", "Royal blue", "Beige"], a: 1, angle: "Black 🖤 — with Wild Stone and an oversized dress, size 6." },
    { about: "him", q: "Which flowers does he like?", opts: ["Rose & Tulip", "Lotus, Sunflower & Water Lily", "Orchid & Lily", "Marigold & Jasmine"], a: 1, angle: "Lotus, Sunflower & Water Lily 🌻 — a whole little bouquet." },
    { about: "him", q: "Which three artists are on his playlist?", opts: ["Arijit Singh, Darshan Raval, Jass Manak", "Armaan Malik, Pritam, KK", "Atif Aslam, Shreya Ghoshal, Jubin", "Rahat Fateh Ali Khan, Munch, Lindt"], a: 0, angle: "Arijit Singh, Darshan Raval & Jass Manak 🎧" },
    { about: "him", q: "What's his comfort food combo?", opts: ["Ramen & momos", "Dal + Rice + Mashed Potato + Potato Fries", "Pizza & pasta", "Maggi & pav bhaji"], a: 1, angle: "Dal + Rice + Mashed Potato + Potato Fries 🍲 — simple and soul-warming." },
    { about: "him", q: "Which two foods does he absolutely hate?", opts: ["Karela & Baingan", "Green Vegetables & Curd", "Poha & Chaat", "Chocolate & Ice cream"], a: 1, angle: "Green Vegetables & Curd 🚫 — noted and respected." },
    { about: "him", q: "What's his favourite dessert pair?", opts: ["Ras Malai & Rabdi", "Rasgulla & Gulab Jamun", "Makhan Vada & Shake", "Brownie & Cookies"], a: 1, angle: "Rasgulla & Gulab Jamun 🍮" },
    { about: "him", q: "Which street foods does he love?", opts: ["Pani Puri / Chaat / Poha", "Momos & Pav Bhaji", "Vada Pav & Samosa", "Rolls & noodles"], a: 0, angle: "Pani Puri / Chaat / Poha 🥙" },
    { about: "him", q: "Which season & weather feels like him?", opts: ["Rainy monsoon", "Autumn & breezy evening", "Summer noon", "Winter snow"], a: 1, angle: "Autumn & breezy evening 🍂" },
    { about: "him", q: "What's his favourite clothing brand and shoe size?", opts: ["Zara · 7", "H&M · 6", "H&M · 8", "No brand · 6"], a: 1, angle: "H&M, oversized dress, shoe size 6 👕" },
    { about: "him", q: "Which animals are his favourites?", opts: ["Birds & rabbits", "Cats and Dogs", "Only cats", "Dolphins & horses"], a: 1, angle: "Cats and Dogs 🐱🐶" },
    { about: "him", q: "Which genres does he like?", opts: ["Rom-Com & Supernatural", "Korean drama & anime", "Thriller & case files", "Documentaries only"], a: 0, angle: "Rom-Com & Supernatural 🎬" },
    { about: "him", q: "Which chocolates & ice cream does he pick?", opts: ["Lindt & Munch", "Galaxy, Dairy Milk, KitKat, Hershey · Chocolate / Cookies & Cream", "Only dark chocolate", "5-Star & Feast"], a: 1, angle: "Galaxy, Dairy Milk, KitKat, Hershey + Chocolate / Cookies & Cream 🍫🍨" },
    { about: "him", q: "What is his favourite moment of the two of you?", opts: ["Playing UNO", "Sharing Notes with each other about our feelings", "Watching a sunset", "Eating street food"], a: 1, angle: "Sharing Notes with each other about our feelings ♡ — that's why there's a whole game for it here." },

    { about: "her", q: "Where does she dream of travelling?", opts: ["Paris & Greece", "Switzerland & places full of greenery, mountains and sightseeing", "Dubai & Singapore", "Only the beach"], a: 1, angle: "Switzerland + every green, mountain-filled, sightseeing place 🏔️" },
    { about: "her", q: "What's her shoe size?", opts: ["6", "7", "8", "9"], a: 2, angle: "Size 8 👠 — and 'I cannot describe my fav clothing style'." },
    { about: "her", q: "Which weather does she love?", opts: ["Autumn, both sunrise and sunset with dramatic clouds & winds", "Only bright sunny afternoons", "Only rain", "Freezing snow"], a: 0, angle: "Autumn, sunrise AND sunset, dramatic clouds + winds 🌅🌇" },
    { about: "her", q: "What's her favourite ice cream?", opts: ["Vanilla", "All chocolate flavours — especially gourmet chocolate brownie 🤌", "Mango", "Strawberry"], a: 1, angle: "All types of chocolate, especially gourmet chocolate brownie 🤌" },
    { about: "her", q: "Which cuisine & place does she love?", opts: ["Italian, Siolim, best pizza & pasta cafés", "Only North Indian", "Chinese only", "Street food only"], a: 0, angle: "Italian, Siolim & whichever café makes the best pizza and pasta 🍕" },
    { about: "her", q: "Which of these is NOT on her comfort-food list?", opts: ["Caramelised onion spaghetti", "Authentic butter khichdi", "Mumma's Maggi masala pulao", "Dal + mashed potato"], a: 3, angle: "Caramelised onion spaghetti, ramen, butter khichdi, mumma's Maggi masala pulao & Maggie 👀" },
    { about: "her", q: "What does she say about her favourite clothing brand?", opts: ["Only H&M", "No specific brand — quality, fitting & style matter, still exploring", "Only Zara", "Only mumma's tailor"], a: 1, angle: "No fixed brand: pehle mumma-papa, ab khud — still hunting for the perfect fit 🛍️" },
    { about: "her", q: "What's her take on flowers?", opts: ["Only roses", "Roses are a little overhype but lovely in every colour — help her find her favourite", "She hates flowers", "Only sunflowers"], a: 1, angle: "All colours of rose are beautiful — 'pta lagane mai help krna mera fav flower' 🌹" },
    { about: "her", q: "Which colours does she like?", opts: ["Only black", "All soft colours that suit her skin tone", "Only neon", "Only red"], a: 1, angle: "All soft colours that suit her skin tone 🎨" },
    { about: "her", q: "What's her favourite chocolate?", opts: ["Only KitKat", "Galaxy, Dairy Milk Silk, Munch, Lindt — every rich silk chocolate", "Only white chocolate", "Only Hershey"], a: 1, angle: "Galaxy, Dairy Milk Silk, Munch, Lindt & every rich silk chocolate 🍬" },
    { about: "her", q: "Which genres make her press play?", opts: ["Rom-com, case wali movies, Korean drama & thoda bohot anime", "Only horror", "Only sports", "Only supernatural"], a: 0, angle: "Rom-com, case wali movies, K-dramas & a little anime 🎬" },
    { about: "her", q: "What's her honest answer about veggies she hates?", opts: ["Karela & baingan, most veggies — but she wants to explore them with you", "Green vegetables & curd", "No veggies at all, ever", "Only onions"], a: 0, angle: "Karela bengan, saari vegies bas mumma ke hath ki hi pasand hain… 'aap mere sath reh kr explore kro' ♡" },
    { about: "her", q: "Which two street foods does she mention?", opts: ["Pani puri & poha", "Pav bhaji & momos from that one place", "Chaat & samosa", "She loves all street food"], a: 1, angle: "Pav bhaji + ek jagah ke bahot ache momos 🥟" },
    { about: "her", q: "Which artists are on her playlist?", opts: ["Arijit Singh, Armaan Malik, Atif Aslam, Shreya Ghoshal, Pritam, KK, Rahat Fateh Ali Khan, Jubin Nautiyal, Darshan Raval (plus English)", "Only Jass Manak", "Only Arijit Singh", "Only English songs"], a: 0, angle: "All of those + ‘or eng ke alag hain’ 🎧" }
  ];

  const NOTE_PROMPTS = [
    "What is one tiny thing about them that made you smile this week?",
    "What did you feel the first time something between us just felt like home?",
    "If we could spend one whole autumn evening anywhere, where would you take them?",
    "A feeling you never quite said out loud — write it here.",
    "What does 'apna' mean to you, in your own words?",
    "One thing you'd love us to explore together (food, place, or a quiet afternoon).",
    "Thank them for something small they probably didn't notice you noticed.",
    "What song would you play for them right now, and why?"
  ];

  const GAMES = [
    { id: "uno", icon: "🃏", name: "Love UNO", sub: "Match colours, stack +2, collect love notes", badge: "2 players · Deck" },
    { id: "ludo", icon: "🎲", name: "Love Ludo", sub: "Four tokens, favourite squares, cozy race home", badge: "2 players · Board" },
    { id: "guess", icon: "💘", name: "Guess My Number", sub: "Warmer, colder… and a love clue every turn", badge: "2 players · Secret" },
    { id: "quiz", icon: "💬", name: "How Well Do You Know Me?", sub: "Their favourites as a two-player trivia duel", badge: "2 players · Trivia" },
    { id: "notes", icon: "💌", name: "Sharing Notes", sub: "His favourite moment of us — write & unlock together", badge: "2 players · Hearts" }
  ];

  return { PROFILES, UNO_COLORS, LOVE_TOKENS, LUDO_LOVE_SQUARES, LOVE_REWARDS, QUIZ, NOTE_PROMPTS, GAMES };
})();
