# Our Little Arcade ♡

A completely static, private two-player game room for the two of you — five games woven with his & her favourite things. No backend, no accounts, no sign-up, no uploads.

## How to open it

- **Quickest:** double-click `love-arcade/index.html` in any modern browser.
- **Best for two phones/devices:** drop the `love-arcade` folder onto Netlify Drop, GitHub Pages, Vercel, or any static host, then open the shared link on both devices.
- **Same laptop, no internet:** open two tabs of the site and join with the room code (works via BroadcastChannel), or choose **Pass & Play** to share one screen.

## How the private room works

1. Pick your name and your side (**Him** 🖤 or **Her** 🌸) and press **Create a private room**.
2. Share the 6-letter code or the **Copy invite link** button with your partner.
3. They open the link (or type the code) and press **Join**.
4. Pick **one game** from the game menu — each game opens on its **own dedicated page**. Only that one game appears on the page; to play another, use **Game menu** and open its page. Scores stay with the room as you switch.

Across two devices the room uses a direct browser-to-browser WebRTC connection (PeerJS public signalling, loaded from CDN). The first player is the host and keeps the game state; nothing is saved on a server. On one device with two tabs, rooms connect locally even without internet. If a CDN/network is unavailable, **Pass & Play** lets both of you play on one screen offline.

## The five games

| Game | How it carries your love angle |
| --- | --- |
| 🃏 **Love UNO** | 108-card deck in four favourites-themed colours — Autumn 🍂, Lotus 🌸, Swiss 🏔️ & Midnight 🖤. Skip/Reverse, stackable +2, Wild +4 with accept/challenge, UNO calls & catch, and love prompts on action cards. |
| 🎲 **Love Ludo** | Classic 15×15 board, four tokens each, 6 to leave the yard, captures, safe stars, extra turns. Star/favourite squares reveal little notes from your lists (Arijit, Siolim pizza, Switzerland, chocolate, roses…). |
| 💘 **Guess My Number** | One of you seals a secret 1–50, the other gets 7 guesses with warmer/colder love clues. Swap roles each round. |
| 💬 **How Well Do You Know Me?** | 12-question trivia duel built from all 28 favourite facts on both lists, with a sweet "love angle" revealed after every answer. |
| 💌 **Sharing Notes** | His favourite moment of the two of us: *"Sharing Notes with each other about our feelings"*. Both write privately and the notes unlock at the same moment, with gentle prompts and past notes kept in the browser. |

Winning a round adds points to the scoreboard and unlocks a card from the **Love Deck** — little date ideas made from your favourites (Galaxy & Lindt, Rasgulla & Gulab Jamun, gourmet chocolate brownie 🤌, Paris & Greece, Switzerland, autumn evenings, Siolim pizza & pasta, pani puri & momos, etc.).

## Files

- `index.html` — hub: private room lobby & single-game menu
- `uno.html`, `ludo.html`, `guess.html`, `quiz.html`, `notes.html` — one dedicated page per game (one game at a time)
- `styles.css` — styling, Ludo board, UNO cards, responsive layout
- `data.js` — his & her full favourite lists, trivia bank, love prompts, Ludo squares, love deck
- `engine.js` — pure game rules for all five games (no DOM)
- `app.js` — UI, audio, local & peer-to-peer room transport
- `favicon.svg` — heart icon

Everything is client-side. The room code is the only thing that opens your room ♡
