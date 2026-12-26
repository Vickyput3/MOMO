/* ============================================================
   Love Arcade — authoritative game rules (pure JS, no DOM)
   Host runs this; guest receives sanitized views.
   ============================================================ */
window.LoveEngine = (() => {
  "use strict";

  const D = window.LoveData;
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  const makeToken = (n = 18) => {
    let s = "";
    for (let i = 0; i < n; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    return s;
  };
  const makeCode = () => makeToken(6);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  function log(room, text, by = "") {
    room.log.push({ id: uid(), by, text, ts: Date.now() });
    if (room.log.length > 60) room.log = room.log.slice(-60);
    room.seq = (room.seq || 0) + 1;
  }

  function reward(room, winnerIndex, custom) {
    const r = custom || pick(D.LOVE_REWARDS);
    room.reward = Object.assign({}, r, { ts: Date.now(), winnerId: room.players[winnerIndex] ? room.players[winnerIndex].id : "" });
  }

  function addPoints(room, index, pts) {
    if (room.players[index]) room.players[index].score = (room.players[index].score || 0) + pts;
  }

  /* ---------- Room lifecycle ---------- */

  function createRoom(code, host) {
    return {
      code: code || makeCode(),
      createdAt: Date.now(),
      seq: 1,
      local: !!host.local,
      players: [{
        id: host.id || makeToken(10),
        name: String(host.name || "Player 1").slice(0, 18),
        side: host.side === "her" ? "her" : "him",
        token: host.token || "",
        connected: true,
        score: 0,
        wins: 0,
        joinedAt: Date.now()
      }],
      game: null,
      state: null,
      log: [],
      chat: [],
      reward: null
    };
  }

  function joinRoom(room, guest) {
    if (room.players.length >= 2) {
      // Allow the same player to reclaim their seat on refresh
      const existing = room.players.find((p) => p.id === guest.id || (guest.token && p.reclaim === guest.token));
      if (existing) {
        existing.connected = true;
        return { ok: true, pid: existing.id, rejoin: true };
      }
      return { ok: false, error: "This room already has two players ♡" };
    }
    const takenSide = room.players[0].side;
    const side = guest.side && guest.side !== takenSide ? guest.side : (takenSide === "him" ? "her" : "him");
    const pid = guest.id || makeToken(10);
    room.players.push({
      id: pid,
      name: String(guest.name || "Player 2").slice(0, 18),
      side,
      token: guest.token || "",
      reclaim: guest.reclaim || makeToken(16),
      connected: true,
      score: 0,
      wins: 0,
      joinedAt: Date.now()
    });
    log(room, `${room.players[1].name} joined the room ♡`);
    return { ok: true, pid, reclaim: room.players[1].reclaim };
  }

  function startGame(room, gameId) {
    if (!D.GAMES.some((g) => g.id === gameId)) return { ok: false, error: "Unknown game" };
    room.game = gameId;
    room.reward = null;
    if (gameId === "uno") room.state = unoInit();
    else if (gameId === "ludo") room.state = ludoInit();
    else if (gameId === "guess") room.state = guessInit();
    else if (gameId === "quiz") room.state = quizInit();
    else if (gameId === "notes") room.state = notesInit();
    const g = D.GAMES.find((x) => x.id === gameId);
    log(room, `${g.icon} ${g.name} started`);
    return { ok: true };
  }

  /* ---------- Game initializers ---------- */

  function unoInit() {
    const deck = [];
    let cid = 0;
    for (const color of Object.keys(D.UNO_COLORS)) {
      deck.push({ id: "c" + (++cid), color, value: "0" });
      for (const v of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "skip", "reverse", "draw2"]) {
        deck.push({ id: "c" + (++cid), color, value: v });
        deck.push({ id: "c" + (++cid), color, value: v });
      }
    }
    for (let i = 0; i < 4; i++) {
      deck.push({ id: "c" + (++cid), color: "wild", value: "wild" });
      deck.push({ id: "c" + (++cid), color: "wild", value: "wild4" });
    }
    const shuffled = shuffle(deck);
    const hands = [[], []];
    for (let i = 0; i < 7; i++) { hands[0].push(shuffled.pop()); hands[1].push(shuffled.pop()); }
    let first = shuffled.pop();
    while (first.color === "wild" || ["skip", "reverse", "draw2"].includes(first.value)) {
      shuffled.unshift(first);
      first = shuffled.pop();
    }
    return {
      deck: shuffled,
      discard: [first],
      hands,
      turn: 0,
      currentColor: first.color,
      pendingDraw: 0,
      wildPending: null,
      unoWindow: null,
      catchWindow: null,
      calledUno: [false, false],
      drawnCanPlay: null,
      plays: 0,
      winner: null,
      last: "Match the colour, the number, or play a Wild ♡",
      lovePrompt: null
    };
  }

  /* 15 x 15 Ludo track, shared clockwise loop of 52 cells */
  const LOOP = [
    [6,1],[6,2],[6,3],[6,4],[6,5],[5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
    [0,7],[0,8],[1,8],[2,8],[3,8],[4,8],[5,8],[6,9],[6,10],[6,11],[6,12],
    [6,13],[6,14],[7,14],[8,14],[8,13],[8,12],[8,11],[8,10],[8,9],[9,8],
    [10,8],[11,8],[12,8],[13,8],[14,8],[14,7],[14,6],[13,6],[12,6],[11,6],
    [10,6],[9,6],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0],[7,0],[6,0]
  ];

  const key = (rc) => rc[0] + "," + rc[1];
  const PATHS = [
    Array.from({ length: 51 }, (_, i) => LOOP[i % 52]).concat([[7,1],[7,2],[7,3],[7,4],[7,5]]),
    Array.from({ length: 51 }, (_, i) => LOOP[(26 + i) % 52]).concat([[6,13],[6,12],[6,11],[6,10],[6,9]])
  ];
  const SAFE = new Set([
    key(LOOP[0]), key(LOOP[13]), key(LOOP[26]), key(LOOP[39]),
    key(LOOP[8]), key(LOOP[21]), key(LOOP[34]), key(LOOP[47])
  ]);
  const HOME_CELLS = {
    0: [[7,1],[7,2],[7,3],[7,4],[7,5]],
    1: [[6,13],[6,12],[6,11],[6,10],[6,9]]
  };
  const YARD_CELLS = {
    0: [[10,1],[10,3],[12,1],[12,3]],
    1: [[1,10],[1,12],[3,10],[3,12]]
  };

  function ludoInit() {
    return {
      turn: 0,
      dice: null,
      phase: "roll",
      tokens: [[-1,-1,-1,-1], [-1,-1,-1,-1]],
      sixStreak: 0,
      movable: [],
      winner: null,
      last: "Roll a 6 to bring a token out of the yard ♡",
      lovePrompt: null
    };
  }

  function guessInit() {
    return {
      setter: 0,
      guesser: 1,
      secret: null,
      range: [1, 50],
      guesses: [],
      maxGuesses: 7,
      phase: "set",
      winner: null,
      last: "Setter: pick a secret number from 1 to 50 ♡",
      lovePrompt: null
    };
  }

  function quizInit() {
    return {
      rounds: shuffle(D.QUIZ.map((q, i) => Object.assign({}, q, { qIndex: i, about: q.about === "him" ? 0 : 1 }))).slice(0, 12),
      idx: 0,
      scores: [0, 0],
      answered: null,
      phase: "ask",
      winner: null,
      last: "Answer about each other's favourite things ♡",
      lovePrompt: null
    };
  }

  function notesInit() {
    return {
      round: 1,
      prompt: D.NOTE_PROMPTS[0],
      notes: [null, null],
      phase: "writing",
      history: [],
      last: "Write your note privately — both unlock together ♡"
    };
  }

  /* ---------- UNO logic ---------- */

  function cardLabel(c) {
    if (c.value === "skip") return "Skip";
    if (c.value === "reverse") return "Reverse";
    if (c.value === "draw2") return "+2";
    if (c.value === "wild") return "Wild";
    if (c.value === "wild4") return "Wild +4";
    return c.value;
  }

  function canPlay(s, card) {
    if (card.color === "wild") return true;
    if (s.pendingDraw > 0) return card.value === "draw2" && card.color === s.currentColor;
    const top = s.discard[s.discard.length - 1];
    return card.color === s.currentColor || card.value === top.value ||
      (top.color === "wild" && card.color === s.currentColor);
  }

  function drawCards(s, player, n) {
    for (let i = 0; i < n; i++) {
      if (!s.deck.length) refillDeck(s);
      if (s.deck.length) s.hands[player].push(s.deck.pop());
    }
  }

  function refillDeck(s) {
    if (s.discard.length < 2) return;
    const top = s.discard.pop();
    s.deck = shuffle(s.discard);
    s.discard = [top];
  }

  function unoLove(s, room) {
    const notes = D.LOVE_REWARDS;
    s.lovePrompt = pick(notes);
    s.lovePrompt = { icon: s.lovePrompt.icon, text: s.lovePrompt.text, who: room.players[s.turn] ? room.players[s.turn].name : "" };
  }

  function finishUno(room, s, winner) {
    s.winner = winner;
    s.unoWindow = null;
    s.catchWindow = null;
    s.wildPending = null;
    const loser = 1 - winner;
    let pts = 0;
    for (const c of s.hands[loser]) pts += (c.color === "wild" ? 50 : (["skip", "reverse", "draw2"].includes(c.value) ? 20 : Number(c.value) || 0));
    addPoints(room, winner, pts);
    room.players[winner].wins = (room.players[winner].wins || 0) + 1;
    s.last = `${room.players[winner].name} emptied their hand! +${pts} points ♡`;
    reward(room, winner);
    log(room, `🃏 ${room.players[winner].name} won the UNO round (+${pts})`);
  }

  function unoHandle(room, s, actor, action) {
    if (s.winner !== null) return { ok: false, error: "Round over — start another game or rematch ♡" };
    const other = 1 - actor;
    const kind = action.kind;

    if (kind === "uno") {
      if (!s.unoWindow || s.unoWindow.player !== actor) return { ok: false, error: "Not your UNO window" };
      s.calledUno[actor] = true;
      s.unoWindow = null;
      s.catchWindow = null;
      s.last = `${room.players[actor].name} called UNO! ♡`;
      log(room, `"UNO!" — ${room.players[actor].name}`);
      return { ok: true };
    }
    if (kind === "catch") {
      if (!s.catchWindow || s.catchWindow.player !== actor) return { ok: false, error: "No UNO to catch right now" };
      const missed = 1 - actor;
      s.catchWindow = null;
      s.calledUno[missed] = false;
      drawCards(s, missed, 2);
      s.last = `Caught! ${room.players[missed].name} draws 2 cards.`;
      log(room, `${room.players[actor].name} caught a missed UNO! +2`);
      return { ok: true };
    }
    if (kind === "accept" || kind === "challenge") {
      if (!s.wildPending || !s.wildPending.challengeable || !s.wildPending.awaiting || 1 - s.wildPending.player !== actor) {
        return { ok: false, error: "Nothing to respond to right now" };
      }
      const wp = s.wildPending;
      s.pendingDraw = 0;
      s.wildPending = null;
      s.drawnCanPlay = null;
      if (kind === "accept") {
        drawCards(s, actor, wp.pending || 4);
        s.turn = 1 - actor;
        s.last = `${room.players[actor].name} took +${wp.pending || 4} cards.`;
        return { ok: true };
      }
      if (wp.hadColor) {
        drawCards(s, wp.by, 4);
        s.turn = actor;
        s.last = `Challenge succeeded — ${room.players[wp.by].name} had ${D.UNO_COLORS[wp.colorBefore].name} and draws 4!`;
      } else {
        drawCards(s, actor, 6);
        s.turn = wp.by;
        s.last = `Challenge failed — ${room.players[actor].name} draws 6!`;
      }
      return { ok: true };
    }
    if (actor !== s.turn) return { ok: false, error: "It's not your turn yet" };

    if (s.wildPending) {
      if (kind !== "color" || s.wildPending.player !== actor) return { ok: false, error: "Choose a color for your Wild card" };
      const col = action.color;
      if (!D.UNO_COLORS[col]) return { ok: false, error: "Pick one of the four colours" };
      const wp = s.wildPending;
      s.currentColor = col;
      if (wp.challengeable) {
        s.wildPending = { ...wp, color: col, awaiting: true };
        s.last = `${D.UNO_COLORS[col].icon} ${D.UNO_COLORS[col].name} — ${room.players[other].name}, accept +${wp.pending} or challenge?`;
      } else {
        s.wildPending = null;
        s.turn = other;
        s.drawnCanPlay = null;
        s.last = `${D.UNO_COLORS[col].icon} ${D.UNO_COLORS[col].name} · ${D.UNO_COLORS[col].note}`;
      }
      return { ok: true };
    }

    if (kind === "play") {
      const idx = s.hands[actor].findIndex((c) => c.id === action.cardId);
      if (idx < 0) return { ok: false, error: "Card not in your hand" };
      const card = s.hands[actor][idx];
      if (!canPlay(s, card)) return { ok: false, error: s.pendingDraw > 0 ? `Stack a ${D.UNO_COLORS[s.currentColor].name} +2 or draw ${s.pendingDraw}` : "That card doesn't match" };
      if (s.drawnCanPlay && card.id !== s.drawnCanPlay) return { ok: false, error: "Play the card you just drew, or pass" };
      s.hands[actor].splice(idx, 1);
      s.discard.push(card);
      s.drawnCanPlay = null;
      s.plays++;

      if (card.value === "wild" || card.value === "wild4") {
        const colorBefore = s.currentColor;
        const hadColor = s.hands[actor].some((c) => c.color === colorBefore);
        s.wildPending = {
          player: actor,
          by: actor,
          challengeable: card.value === "wild4",
          pending: card.value === "wild4" ? 4 : 0,
          hadColor,
          colorBefore
        };
        s.last = `${room.players[actor].name} played ${cardLabel(card)} — pick a colour ♡`;
      } else {
        s.currentColor = card.color;
        if (card.value === "draw2") {
          s.pendingDraw += 2;
          s.turn = other;
          s.last = `+2! ${room.players[other].name}: stack a ${D.UNO_COLORS[s.currentColor].name} +2 or draw ${s.pendingDraw}`;
        } else if (card.value === "skip" || card.value === "reverse") {
          s.turn = actor;
          s.last = `${cardLabel(card)}! ${room.players[actor].name} goes again ♡`;
        } else {
          s.turn = other;
          s.last = `${room.players[actor].name} played ${D.UNO_COLORS[card.color].icon} ${card.value} · ${D.UNO_COLORS[card.color].note}`;
        }
      }
      if (s.plays % 3 === 0 || ["skip", "reverse", "draw2", "wild", "wild4"].includes(card.value)) unoLove(s, room);
      else s.lovePrompt = null;

      if (s.hands[actor].length === 0) { finishUno(room, s, actor); return { ok: true }; }
      if (s.hands[actor].length === 1 && !s.wildPending) {
        s.calledUno[actor] = false;
        s.unoWindow = { player: actor, until: Date.now() + 6000 };
      } else s.unoWindow = null;
      s.catchWindow = null;
      return { ok: true };
    }

    if (kind === "draw") {
      if (s.drawnCanPlay) return { ok: false, error: "Play the drawn card or press Pass" };
      if (s.pendingDraw > 0) {
        const n = s.pendingDraw;
        drawCards(s, actor, n);
        s.pendingDraw = 0;
        s.turn = other;
        s.last = `${room.players[actor].name} drew ${n} cards.`;
        s.lovePrompt = null;
        return { ok: true };
      }
      if (!s.deck.length) refillDeck(s);
      const card = s.deck.pop();
      if (!card) return { ok: false, error: "Deck is empty" };
      s.hands[actor].push(card);
      if (canPlay(s, card)) {
        s.drawnCanPlay = card.id;
        s.last = `You drew ${cardLabel(card)} — play it or pass.`;
      } else {
        s.turn = other;
        s.last = `${room.players[actor].name} drew a card and passed.`;
      }
      s.lovePrompt = null;
      return { ok: true };
    }

    if (kind === "pass") {
      if (!s.drawnCanPlay) return { ok: false, error: "You can't pass without drawing first" };
      s.drawnCanPlay = null;
      s.turn = other;
      s.last = `${room.players[actor].name} passed.`;
      return { ok: true };
    }
    return { ok: false, error: "Unknown UNO move" };
  }

  function expireTimers(room) {
    if (!room || room.game !== "uno" || !room.state) return;
    const s = room.state;
    const now = Date.now();
    if (s.unoWindow && now > s.unoWindow.until) {
      const missed = s.unoWindow.player;
      s.unoWindow = null;
      s.catchWindow = { player: 1 - missed, until: now + 8000 };
      s.last = `${room.players[missed].name} forgot to call UNO!`;
      room.seq++;
    }
    if (s.catchWindow && now > s.catchWindow.until) {
      const catcher = s.catchWindow.player;
      s.catchWindow = null;
      drawCards(s, 1 - catcher, 2);
      s.last = `Missed UNO penalty: ${room.players[1 - catcher].name} draws 2.`;
      log(room, "Missed UNO — automatic +2");
    }
  }

  /* ---------- Ludo logic ---------- */

  function ludoHandle(room, s, actor, action) {
    if (s.winner !== null) return { ok: false, error: "Race finished — play again ♡" };
    if (actor !== s.turn) return { ok: false, error: "Wait for your turn" };
    const other = 1 - actor;

    if (action.kind === "roll") {
      if (s.phase !== "roll") return { ok: false, error: "Move your token first" };
      const d = 1 + Math.floor(Math.random() * 6);
      s.dice = d;
      s.sixStreak = d === 6 ? s.sixStreak + 1 : 0;
      if (s.sixStreak === 3) {
        s.last = "Three sixes in a row — turn passes 🍂";
        s.dice = null; s.phase = "roll"; s.sixStreak = 0; s.turn = other; s.movable = [];
        return { ok: true };
      }
      s.movable = s.tokens[actor].map((p, i) => {
        if (p === -1) return d === 6 ? i : -1;
        if (p + d <= 56) return i;
        return -1;
      }).filter((i) => i >= 0);
      if (!s.movable.length) {
        s.last = `Rolled ${d} — no moves, turn passes.`;
        s.dice = null; s.phase = "roll"; s.turn = other; s.sixStreak = 0; s.lovePrompt = null;
      } else {
        s.phase = "move";
        s.last = `Rolled ${d} — choose a token to move ♡`;
        s.lovePrompt = null;
      }
      return { ok: true };
    }

    if (action.kind === "move") {
      if (s.phase !== "move") return { ok: false, error: "Roll the dice first" };
      const ti = action.token;
      if (!s.movable.includes(ti)) return { ok: false, error: "That token can't move" };
      const cur = s.tokens[actor][ti];
      const next = cur === -1 ? 0 : cur + s.dice;
      s.tokens[actor][ti] = next;
      let captured = false;
      let finished = next === 56;
      let love = null;

      if (next <= 50) {
        const cell = key(PATHS[actor][next]);
        s.tokens[other].forEach((p, j) => {
          if (p >= 0 && p <= 50 && key(PATHS[other][p]) === cell && !SAFE.has(cell)) {
            s.tokens[other][j] = -1;
            captured = true;
          }
        });
        if (next % 7 === 0 || next === 0) love = pick(D.LUDO_LOVE_SQUARES);
      }
      s.lovePrompt = love;
      const extra = s.dice === 6 || captured || finished;
      if (captured) s.last = `Captured a token! ${room.players[actor].name} rolls again 🎲`;
      else if (finished) s.last = `${room.players[actor].name} brought a token home! Roll again ♡`;
      else if (love) s.last = `${love.icon} ${love.text}`;
      else s.last = `${room.players[actor].name} moved a token (${s.dice}).`;

      if (s.tokens[actor].every((p) => p === 56)) {
        s.winner = actor;
        addPoints(room, actor, 500);
        room.players[actor].wins = (room.players[actor].wins || 0) + 1;
        s.last = `🏆 ${room.players[actor].name} got all four tokens home!`;
        reward(room, actor);
        log(room, `🎲 ${room.players[actor].name} won Love Ludo (+500)`);
      }
      s.dice = null;
      s.movable = [];
      s.phase = "roll";
      if (!extra && s.winner === null) { s.turn = other; s.sixStreak = 0; }
      return { ok: true };
    }
    return { ok: false, error: "Unknown Ludo move" };
  }

  /* ---------- Number Guess logic ---------- */

  const GUESS_CLUES = {
    exact: ["Exactly right — like sharing notes at midnight 💌", "You read their heart perfectly ♡"],
    blazing: ["Almost touching — Arijit Singh is singing your name 🎧", "Rasgulla-level sweet 🍮", "One breath away 💘"],
    warm: ["Getting closer, like a breezy autumn evening 🍂", "Chocolate brownie territory 🤌", "The sunset clouds are warming up 🌇"],
    cool: ["A little further — Switzerland is calling 🏔️", "Still a few Siolim pizza slices away 🍕", "A slow walk through soft colours 🎨"],
    cold: ["Far away — Paris & Greece first ✈️", "Colder than curd and green vegetables 🥶", "The mountains are still hiding it 🏔️"]
  };

  function guessHandle(room, s, actor, action) {
    if (action.kind === "set") {
      if (s.phase !== "set" || actor !== s.setter) return { ok: false, error: "Only the setter can pick the number" };
      const n = clamp(Math.floor(Number(action.value)), s.range[0], s.range[1]);
      if (!Number.isFinite(n)) return { ok: false, error: "Pick a number between 1 and 50" };
      s.secret = n;
      s.phase = "guess";
      s.last = `${room.players[s.setter].name} picked a number. Start guessing ♡`;
      s.lovePrompt = { icon: "💘", text: "Every guess brings a little love clue." };
      return { ok: true };
    }
    if (action.kind === "guess") {
      if (s.phase !== "guess" || actor !== s.guesser) return { ok: false, error: "It's the guesser's turn" };
      const n = Math.floor(Number(action.value));
      if (!Number.isFinite(n) || n < s.range[0] || n > s.range[1]) return { ok: false, error: "Guess between 1 and 50" };
      const diff = Math.abs(n - s.secret);
      const hint = diff === 0 ? "exact" : diff <= 3 ? "blazing" : diff <= 8 ? "warm" : diff <= 16 ? "cool" : "cold";
      const clue = GUESS_CLUES[hint][s.guesses.length % GUESS_CLUES[hint].length];
      s.guesses.push({ value: n, hint, clue, by: actor, ts: Date.now() });
      s.lovePrompt = { icon: hint === "exact" ? "💌" : "💘", text: clue };
      if (diff === 0) {
        s.phase = "reveal";
        s.winner = actor;
        addPoints(room, actor, 300);
        room.players[actor].wins = (room.players[actor].wins || 0) + 1;
        s.last = `🎉 ${room.players[actor].name} guessed ${s.secret} in ${s.guesses.length} tries! +300`;
        reward(room, actor);
        log(room, `💘 ${room.players[actor].name} guessed the love number (${s.secret})`);
      } else if (s.guesses.length >= s.maxGuesses) {
        s.phase = "reveal";
        s.winner = s.setter;
        addPoints(room, s.setter, 200);
        room.players[s.setter].wins = (room.players[s.setter].wins || 0) + 1;
        s.last = `Out of guesses! It was ${s.secret} — ${room.players[s.setter].name} wins +200 ♡`;
        reward(room, s.setter);
        log(room, `💘 Number was ${s.secret}; ${room.players[s.setter].name} wins`);
      } else {
        s.last = `${n} is ${hint === "exact" ? "exact" : hint} · ${s.maxGuesses - s.guesses.length} guesses left`;
      }
      return { ok: true };
    }
    if (action.kind === "next") {
      if (s.phase !== "reveal") return { ok: false, error: "Finish this round first" };
      s.setter = 1 - s.setter;
      s.guesser = 1 - s.setter;
      s.secret = null;
      s.guesses = [];
      s.phase = "set";
      s.winner = null;
      s.lovePrompt = null;
      s.last = `Now ${room.players[s.setter].name} sets the secret number ♡`;
      return { ok: true };
    }
    return { ok: false, error: "Unknown guess move" };
  }

  /* ---------- Favourites Quiz logic ---------- */

  function quizHandle(room, s, actor, action) {
    if (s.phase === "done") {
      if (action.kind === "next") return startGame(room, "quiz");
      return { ok: false, error: "Quiz finished — press Play again ♡" };
    }
    const round = s.rounds[s.idx];
    const answerer = 1 - round.about;
    if (action.kind === "answer") {
      if (s.phase !== "ask" || actor !== answerer) return { ok: false, error: `This one is for ${room.players[answerer].name} to answer` };
      const choice = clamp(Math.floor(Number(action.choice)), 0, round.opts.length - 1);
      const correct = choice === round.a;
      if (correct) addPoints(room, actor, 100);
      s.scores[actor] = (s.scores[actor] || 0) + (correct ? 1 : 0);
      s.answered = { choice, correct, about: round.about, answerer: actor, angle: round.angle };
      s.phase = "reveal";
      s.lovePrompt = { icon: correct ? "💕" : "💌", text: round.angle };
      s.last = correct ? `Correct! +100 for ${room.players[actor].name} ♡` : `Not quite — ${round.opts[round.a]}!`;
      return { ok: true };
    }
    if (action.kind === "next") {
      if (s.phase !== "reveal") return { ok: false, error: "Answer the question first" };
      s.idx++;
      s.answered = null;
      s.lovePrompt = null;
      if (s.idx >= s.rounds.length) {
        s.phase = "done";
        s.winner = s.scores[0] === s.scores[1] ? -1 : (s.scores[0] > s.scores[1] ? 0 : 1);
        if (s.winner >= 0) {
          addPoints(room, s.winner, 150);
          room.players[s.winner].wins = (room.players[s.winner].wins || 0) + 1;
          reward(room, s.winner);
        } else reward(room, 0, { icon: "💞", title: "A tie — both of you win", text: "You know each other's hearts equally well. Share a note about it ♡" });
        s.last = s.winner === -1 ? "It's a tie — two hearts, one score 💞" : `🏆 ${room.players[s.winner].name} knows the favourites best!`;
        log(room, "💬 Favourites quiz finished");
      } else s.phase = "ask";
      return { ok: true };
    }
    return { ok: false, error: "Unknown quiz move" };
  }

  /* ---------- Sharing Notes logic ---------- */

  function notesHandle(room, s, actor, action) {
    if (action.kind === "write") {
      if (s.phase !== "writing") return { ok: false, error: "Notes are already unlocked — start a new prompt ♡" };
      const text = String(action.text || "").trim().slice(0, 600);
      if (!text) return { ok: false, error: "Write a few words first" };
      s.notes[actor] = { text, ts: Date.now() };
      if (s.notes[0] && s.notes[1]) {
        s.phase = "shared";
        s.history.unshift({ round: s.round, prompt: s.prompt, notes: s.notes.slice() });
        addPoints(room, 0, 100);
        addPoints(room, 1, 100);
        reward(room, 0, { icon: "💌", title: "Notes shared", text: "His favourite moment of two of us: sharing notes with each other about our feelings ♡" });
        s.last = "Both notes unlocked — sharing notes with each other about our feelings ♡";
        log(room, `💌 Notes shared (round ${s.round})`);
      } else {
        s.last = `${room.players[actor].name}'s note is sealed — waiting for the other one ♡`;
      }
      return { ok: true };
    }
    if (action.kind === "next") {
      if (s.phase !== "shared") return { ok: false, error: "Both notes need to be written first" };
      s.round++;
      s.prompt = D.NOTE_PROMPTS[(s.round - 1) % D.NOTE_PROMPTS.length];
      s.notes = [null, null];
      s.phase = "writing";
      s.last = "A fresh prompt — write privately, unlock together ♡";
      return { ok: true };
    }
    return { ok: false, error: "Unknown notes move" };
  }

  /* ---------- Dispatch & sanitized view ---------- */

  function handleAction(room, actor, action) {
    if (!action || typeof action !== "object") return { ok: false, error: "Bad action" };
    if (action.type === "chat") {
      const text = String(action.text || "").trim().slice(0, 160);
      if (!text) return { ok: false };
      room.chat.push({ id: uid(), by: room.players[actor] ? room.players[actor].name : "", text, ts: Date.now() });
      if (room.chat.length > 80) room.chat = room.chat.slice(-80);
      room.seq++;
      return { ok: true };
    }
    if (action.type === "select_game") return startGame(room, action.game);
    if (action.type === "reset_scores") {
      room.players.forEach((p) => { p.score = 0; p.wins = 0; });
      room.reward = null;
      log(room, "Scores reset ♡");
      return { ok: true };
    }
    if (action.type === "game") {
      if (!room.game || !room.state) return { ok: false, error: "Pick a game first" };
      const a = action.action || {};
      if (room.game === "uno") return unoHandle(room, room.state, actor, a);
      if (room.game === "ludo") return ludoHandle(room, room.state, actor, a);
      if (room.game === "guess") return guessHandle(room, room.state, actor, a);
      if (room.game === "quiz") return quizHandle(room, room.state, actor, a);
      if (room.game === "notes") return notesHandle(room, room.state, actor, a);
    }
    return { ok: false, error: "Unknown action" };
  }

  function viewFor(room, pid) {
    const v = JSON.parse(JSON.stringify(room));
    const viewer = v.players.findIndex((p) => p.id === pid);
    const local = !!v.local;
    if (v.state && v.game === "uno") {
      if (local) {
        // Pass-and-play: only the active player's hand is visible
        const turn = v.state.turn;
        v.state.hands = v.state.hands.map((h, i) => i === turn ? h : h.map(() => ({ id: "hidden", color: "hidden", value: "hidden" })));
      } else if (viewer >= 0) {
        v.state.hands = v.state.hands.map((h, i) => i === viewer ? h : h.map(() => ({ id: "hidden", color: "hidden", value: "hidden" })));
      } else {
        v.state.hands = v.state.hands.map((h) => h.map(() => ({ id: "hidden", color: "hidden", value: "hidden" })));
      }
      if (v.state.wildPending && v.state.wildPending.hadColor === false) {
        // nothing to hide, challenge legality is public
      }
    }
    if (v.state && v.game === "guess") {
      const s = v.state;
      const showSecret = s.phase === "reveal" || (!local && viewer === s.setter);
      if (!showSecret) s.secret = null;
    }
    if (v.state && v.game === "notes") {
      const s = v.state;
      if (s.phase !== "shared") {
        s.notes = s.notes.map((n, i) => ((!local && i === viewer) ? n : null));
      }
    }
    return v;
  }

  return {
    makeToken, makeCode, createRoom, joinRoom, startGame, handleAction, viewFor, expireTimers,
    cardLabel, LOOP, PATHS, SAFE, HOME_CELLS, YARD_CELLS
  };
})();
