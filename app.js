/* ============================================================
   Our Little Arcade ♡ — UI + private peer-to-peer transport
   ============================================================ */
(() => {
  "use strict";

  const D = window.LoveData;
  const E = window.LoveEngine;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PEER_PREFIX = "lovearcade-";
  const SESSION_KEY = "love_arcade_session_v1";
  const CODE_KEY = "la_last_code";
  const GUEST_VIEW_KEY = "la_guest_view";
  const PAGE_GAME = document.body.dataset.game || null; // one game per page
  const GAME_URL = { uno: "uno.html", ludo: "ludo.html", guess: "guess.html", quiz: "quiz.html", notes: "notes.html" };
  const pageFile = (game) => GAME_URL[game] || "index.html";
  const pageLink = (game, code) => pageFile(game) + (code ? "?room=" + encodeURIComponent(code) : "");
  const PEER_OPTS = {
    debug: 0,
    host: "0.peerjs.com",
    port: 443,
    secure: true,
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" }
      ]
    }
  };

  let me = { id: E.makeToken(12), name: "", side: "him", token: E.makeToken(16), pid: "", role: null };
  let selectedSide = "him";
  let room = null;
  let peer = null;
  let conn = null;
  let bc = null;
  let guestTransport = null;
  let guestProbeTimer = null;
  let guestRetryTimer = null;
  let links = [];               // host -> [{send, pid, kind}]
  let toastTimer = null;
  let soundOn = localStorage.getItem("la_sound") !== "0";
  let audioCtx = null;
  let waitingCode = "";
  let createdCode = "";

  /* ---------- Small helpers ---------- */

  function toast(msg, ms = 2800) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add("hidden"), ms);
  }

  function saveSession() {
    // Tab-scoped so two tabs in the same browser stay two separate players.
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(me)); } catch {}
  }
  function loadSession() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      if (s && s.id) me = Object.assign(me, s);
    } catch {}
  }
  function saveRoomBackup(r) {
    if (!r || !r.code || r.code === "LOCAL") return;
    try { localStorage.setItem("la_room_" + r.code, JSON.stringify(r)); } catch {}
  }
  function loadRoomBackup(code) {
    try { return JSON.parse(localStorage.getItem("la_room_" + code) || "null"); } catch { return null; }
  }
  function inviteUrl(code) {
    const u = new URL(pageFile(room && room.game || PAGE_GAME), location.href);
    u.searchParams.set("room", code);
    return u.toString();
  }
  async function copy(text, label) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch {}
      ta.remove();
    }
    toast(label);
  }
  function tone(freq, dur = 0.09, type = "triangle", vol = 0.06) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  }
  function sfx(kind) {
    if (kind === "play") tone(560, 0.08);
    else if (kind === "roll") tone(340, 0.1, "sine");
    else if (kind === "win") { tone(523, 0.12, "sine"); tone(659, 0.12, "sine", 0.06, 0.11); tone(784, 0.2, "sine", 0.06, 0.22); }
    else if (kind === "note") tone(440, 0.16, "sine");
    else if (kind === "chat") tone(680, 0.05, "sine", 0.03);
  }

  function ensurePeerLibrary() {
    return new Promise((resolve) => {
      if (window.Peer) return resolve(true);
      const s = document.createElement("script");
      s.src = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
      s.onload = () => resolve(!!window.Peer);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  const myIndex = () => room ? room.players.findIndex((p) => p.id === me.pid) : -1;
  const sideOf = (idx) => room && room.players[idx] ? room.players[idx].side : "him";
  const otherIdx = (idx) => 1 - idx;
  const isLocal = () => !!(room && room.local);
  const isHost = () => me.role === "host" || me.role === "local";

  /* ---------- Floating petals ---------- */
  function initPetals() {
    const layer = $("floatLayer");
    const icons = ["♡", "✿", "🍂", "🌸", "✦", "☁"];
    for (let i = 0; i < 18; i++) {
      const s = document.createElement("span");
      s.textContent = icons[i % icons.length];
      s.style.left = (Math.random() * 100) + "%";
      s.style.fontSize = (12 + Math.random() * 12) + "px";
      s.style.animationDuration = (16 + Math.random() * 18) + "s";
      s.style.animationDelay = (-Math.random() * 24) + "s";
      layer.appendChild(s);
    }
  }

  /* ---------- Dedicated game page mount ----------
     Each game has its own HTML page. We inject the shared room lobby / table
     chrome into #appMount so only that one game can ever appear on the page. */
  function pageMount() {
    if (!PAGE_GAME || $("lobbyHome")) return;
    const g = D.GAMES.find((x) => x.id === PAGE_GAME) || D.GAMES[0];
    $("appMount").innerHTML = `
      <section class="section-blush lobby-section" id="lobbySection">
        <div class="room-shell">
          <div id="lobbyHome" class="lobby-panel">
            <div class="lobby-intro">
              <div class="brand-mark">US<span>♡</span></div>
              <p class="eyebrow" style="color:#f4a3bd;margin-top:14px">one game · one page</p>
              <h3>${g.icon} ${esc(g.name)}</h3>
              <p>This page is just <strong>${esc(g.name)}</strong>. Set your seat, create or join a private room, and play only this game together.</p>
            </div>
            <div class="lobby-form">
              <label class="field">
                <span>Your name</span>
                <input id="nameInput" type="text" maxlength="18" placeholder="e.g. Lado or Dodo" autocomplete="nickname" />
              </label>
              <div class="field">
                <span>Which one are you?</span>
                <div class="side-picker" id="sidePicker" role="group" aria-label="Choose your side">
                  <button class="side-chip selected" type="button" data-side="him" aria-pressed="true">🖤 Him <small>Cats · Autumn · Black</small></button>
                  <button class="side-chip" type="button" data-side="her" aria-pressed="false">🌸 Her <small>Soft colours · Mountains</small></button>
                </div>
              </div>
              <button id="createBtn" class="btn btn-primary btn-block btn-large" type="button">Create a private room <span aria-hidden="true">→</span></button>
              <div class="divider"><span>or join your partner's room</span></div>
              <div class="join-row">
                <input id="codeInput" type="text" maxlength="6" placeholder="CODE" autocomplete="off" spellcheck="false" inputmode="text" aria-label="Room code" />
                <button id="joinBtn" class="btn btn-secondary" type="button">Join</button>
              </div>
              <p class="helper" id="lobbyError" role="alert"></p>
              <button id="localBtn" class="link-btn" type="button">Or play both sides on this device (Pass &amp; Play) ♡</button>
              <p class="lobby-note">🔒 Rooms live only in your browsers while you play. Refresh-safe for the host; nothing is ever stored on a server.</p>
            </div>
          </div>

          <div id="roomWait" class="lobby-panel hidden">
            <p class="eyebrow" id="waitEyebrow">your room is ready</p>
            <h3 class="wait-title">Share this code with your person</h3>
            <p class="single-game-line">${g.icon} This room opens <strong>${esc(g.name)}</strong> only — one game at a time ♡</p>
            <div class="code-display" id="roomCodeDisplay" title="Click to copy code">------</div>
            <p class="code-caption">Copy the code, or send the invite link to this page</p>
            <div class="wait-buttons">
              <button id="copyLinkBtn" class="btn btn-primary" type="button">Copy invite link</button>
              <button id="copyCodeBtn" class="btn btn-ghost" type="button">Copy code</button>
            </div>
            <div class="seat-list" id="seatList"></div>
            <p class="wait-status" id="waitStatus">Waiting for player 2 to join…</p>
            <button id="leaveRoomBtn" class="link-btn" type="button">Leave room</button>
            <p class="helper" id="waitError" role="alert"></p>
          </div>
        </div>
      </section>

      <div id="roomGameNotice" class="room-game-notice hidden"></div>

      <section class="section section-table hidden" id="tableSection">
        <div class="container wide">
          <div class="table-topbar">
            <div class="table-brand">
              <span class="mini-logo">US<span>♡</span></span>
              <span class="single-game-chip" id="singleGameChip">${g.icon} ${esc(g.name)} · only game on this page</span>
              <button id="gameCodeChip" class="code-chip" type="button" title="Copy invite link">------</button>
              <span id="connDot" class="conn-dot" title="Connected"></span>
              <span id="modeBadge" class="mode-badge">Private room</span>
            </div>
            <div class="table-actions">
              <div id="scoreboard" class="scoreboard"></div>
              <button id="soundBtn" class="icon-btn" type="button" title="Toggle sound" aria-label="Toggle sound">🔊</button>
              <button id="chatBtn" class="icon-btn" type="button" title="Chat" aria-label="Toggle chat">💬</button>
              <button id="exitBtn" class="icon-btn" type="button" title="Leave room" aria-label="Leave room">✕</button>
            </div>
          </div>

          <div class="table-layout">
            <div class="table-main">
              <div id="gameStage" class="game-stage"></div>
            </div>
            <aside class="table-side" aria-label="Love angle and chat">
              <div class="side-card love-card" id="loveCard">
                <p class="eyebrow">a little love angle</p>
                <div class="love-card-body" id="loveCardBody"></div>
              </div>
              <div class="side-card log-card">
                <p class="eyebrow">what's happening</p>
                <div class="event-log" id="eventLog"></div>
              </div>
              <div class="side-card chat-card" id="chatCard">
                <div class="chat-head"><strong>Private chat</strong><span id="chatOnline">♡</span></div>
                <div id="chatMessages" class="chat-messages"></div>
                <form id="chatForm" class="chat-form">
                  <input id="chatInput" type="text" maxlength="160" placeholder="Say something sweet…" autocomplete="off" />
                  <button class="btn btn-small btn-primary" type="submit">Send</button>
                </form>
              </div>
            </aside>
          </div>
        </div>
      </section>`;
  }

  /* ---------- Static sections ---------- */
  function renderGamesOverview() {
    const gEl = $("gamesGrid");
    if (gEl) gEl.innerHTML = D.GAMES.map((g) => `
      <a class="game-card" href="${pageFile(g.id)}" data-pick-game="${g.id}">
        <span class="gc-icon" aria-hidden="true">${g.icon}</span>
        <h3>${esc(g.name)}</h3>
        <p>${esc(g.sub)}</p>
        <span class="gc-badge">${esc(g.badge)}</span>
        <span class="gc-go">Open this page →</span>
      </a>`).join("");
    const picker = $("waitingGamePicker");
    if (picker) picker.innerHTML = D.GAMES.map((g) => `
      <a class="pick-game-btn" href="${pageLink(g.id)}" data-pick-game="${g.id}">
        <span class="pg-icon">${g.icon}</span><strong>${esc(g.name)}</strong><small>own page ↗</small>
      </a>`).join("");
  }

  function favCard(p, cat) {
    return `<article class="fav-card ${p.key}">
      <div class="fc-head"><span class="fc-icon">${cat.icon}</span><h4>${esc(cat.label)}</h4></div>
      <div class="fav-tags">${cat.items.map((x) => `<span class="fav-tag">${esc(x)}</span>`).join("")}</div>
      ${cat.quote ? `<p class="fav-quote">“${esc(cat.quote)}”</p>` : ""}
    </article>`;
  }

  function renderProfile(which = "him") {
    const tabs = $("profileTabs");
    if (!tabs || !$("profilePanel")) return;
    tabs.querySelectorAll(".profile-tab").forEach((b) => {
      const on = b.dataset.profile === which;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    const panel = $("profilePanel");
    if (which === "both") {
      const h = D.PROFILES.him, s = D.PROFILES.her;
      panel.innerHTML = `
        <div class="profile-banner both">
          <span class="pb-emoji">💌</span>
          <div><h3>Our favourite moment of two of us</h3><p>In his own words — and the reason there's a whole game for it in this arcade.</p></div>
        </div>
        <div class="moment-card">
          <p class="eyebrow">his favourite moment</p>
          <p class="mc-quote">“${esc(h.favoriteMoment)}”</p>
          <p class="section-desc">So we built <strong>Sharing Notes</strong>: both of you write privately, and the two notes unlock at the exact same moment ♡</p>
          <button class="btn btn-primary" type="button" id="goNotesBtn" style="margin-top:18px">Open Sharing Notes ↗</button>
        </div>
        <div class="shared-grid">
          <div class="shared-col"><h4>🖤 His little list</h4>${pairRows(h)}</div>
          <div class="shared-col"><h4>🌸 Her little list</h4>${pairRows(s)}</div>
        </div>`;
      $("goNotesBtn")?.addEventListener("click", () => { window.location.href = pageLink("notes"); });
      return;
    }
    const p = D.PROFILES[which];
    panel.innerHTML = `
      <div class="profile-banner ${p.key}">
        <span class="pb-emoji">${p.emoji}</span>
        <div><h3>${esc(p.name)} · ${esc(p.short)}</h3><p>${esc(p.tagline)}</p><p>${esc(p.badge)}</p></div>
      </div>
      <div class="fav-grid">${p.categories.map((c) => favCard(p, c)).join("")}</div>`;
  }

  function pairRows(p) {
    const keys = ["Animals", "Travel destination", "Season & weather", "Favourite dessert", "Ice cream flavour", "Chocolate", "Comfort food"];
    return p.categories.filter((c) => keys.includes(c.label)).map((c) =>
      `<div class="shared-row"><span>${esc(c.label)}</span><strong>${esc(c.items.slice(0, 3).join(", "))}</strong></div>`).join("");
  }

  function renderLoveDeck() {
    const el = $("loveDeck");
    if (!el) return;
    el.innerHTML = D.LOVE_REWARDS.map((r) => `
      <article class="love-note"><span class="ln-icon">${r.icon}</span><h4>${esc(r.title)}</h4><p>${esc(r.text)}</p></article>`).join("");
  }

  /* ---------- Lobby rendering ---------- */

  function renderLobby() {
    const hasRoom = !!room;
    $("lobbyHome").classList.toggle("hidden", hasRoom);
    $("roomWait").classList.toggle("hidden", !hasRoom);
    if (!hasRoom) return;

    const code = room.code;
    $("roomCodeDisplay").textContent = code;
    const chip = $("gameCodeChip");
    if (chip) chip.textContent = code;
    $("roomWait").querySelector(".eyebrow").textContent = isLocal() ? "pass & play on one device" : (me.role === "host" ? "your room is ready" : "you joined the room");
    $("roomWait").querySelector(".wait-title").textContent = isLocal() ? "Two seats, one screen ♡" : "Share this code with your person";

    const p0 = room.players[0];
    const p1 = room.players[1];
    const seat = (p, label) => {
      if (!p) return `<div class="seat"><div class="seat-avatar">＋</div><div class="seat-meta"><strong>${label}</strong><small>Waiting to join…</small></div></div>`;
      const prof = D.PROFILES[p.side] || D.PROFILES.him;
      return `<div class="seat ${p.side} filled"><div class="seat-avatar">${prof.emoji}</div><div class="seat-meta"><strong>${esc(p.name)}</strong><small>${p.side === "him" ? "🖤 Him" : "🌸 Her"} · ${esc(prof.token)} · ${myIndex() === room.players.indexOf(p) ? "you" : "your person"}</small></div></div>`;
    };
    $("seatList").innerHTML = seat(p0, "Player 1") + seat(p1, "Player 2");

    const two = room.players.length === 2;
    $("waitStatus").textContent = isLocal()
      ? "Both sides are ready — pass the device back and forth ♡"
      : two ? (PAGE_GAME
        ? "Both seats are filled — this page's game is starting ♡"
        : "Both seats are filled — pick a game page to begin ♡")
      : (me.role === "host" ? "Waiting for player 2 to join…" : "Waiting for the host to start…");
    const pickWrap = $("pickGameWrap");
    if (pickWrap) pickWrap.classList.toggle("hidden", !two);
    $("copyLinkBtn").classList.toggle("hidden", isLocal());
    $("copyCodeBtn").classList.toggle("hidden", isLocal());
    $("roomCodeDisplay").style.cursor = isLocal() ? "default" : "pointer";
  }

  function renderRoomNotice() {
    const el = $("roomGameNotice");
    if (!el) return;
    const g = room && room.game ? D.GAMES.find((x) => x.id === room.game) : null;
    if (!g || (PAGE_GAME && PAGE_GAME === room.game)) { el.classList.add("hidden"); el.innerHTML = ""; return; }
    el.classList.remove("hidden");
    el.innerHTML = `
      <div class="notice-inner">
        <p class="eyebrow">one game at a time</p>
        <h3>${g.icon} This room is playing ${esc(g.name)}</h3>
        <p>Only one game can appear on a page at a time. Open the dedicated ${esc(g.name)} page to join the room — or pick a different game from the menu.</p>
        <div class="action-row" style="justify-content:center">
          <a class="btn btn-primary" href="${pageLink(g.id, room.code)}">Open ${esc(g.name)} ♡</a>
          <a class="btn btn-ghost" href="index.html#games">Game menu</a>
        </div>
      </div>`;
  }

  /* ---------- Table chrome ---------- */

  function renderChrome() {
    const idx = myIndex();
    $("scoreboard").innerHTML = room.players.map((p, i) => {
      const prof = D.PROFILES[p.side] || D.PROFILES.him;
      const active = room.state && (
        (room.game === "uno" && room.state.turn === i) ||
        (room.game === "ludo" && room.state.turn === i) ||
        (room.game === "guess" && (room.state.phase === "set" ? room.state.setter : room.state.guesser) === i && room.state.phase !== "reveal") ||
        (room.game === "quiz" && room.state.phase === "ask" && room.state.rounds[room.state.idx] && 1 - room.state.rounds[room.state.idx].about === i)
      );
      return `<div class="score-pill ${active ? "active" : ""}"><span class="sp-dot">${prof.emoji}</span><div><strong>${esc(p.name)}</strong><br><small>${p.score || 0} pts · ${p.wins || 0} wins</small></div></div>`;
    }).join("");
    $("modeBadge").textContent = isLocal() ? "Pass & Play" : (me.role === "host" ? "Host · Private room" : "Guest · Private room");
    $("connDot").classList.toggle("offline", !isLocal() && !connectedNow());
    const tabs = $("gameTabs");
    if (tabs) tabs.querySelectorAll(".game-tab").forEach((b) => b.classList.toggle("active", b.dataset.game === room.game));
    $("soundBtn").textContent = soundOn ? "🔊" : "🔇";

    const r = room.reward;
    const prompt = room.state && room.state.lovePrompt;
    const body = $("loveCardBody");
    if (r) {
      body.innerHTML = `<span class="lc-icon">${r.icon}</span><strong>${esc(r.title)}</strong><p>${esc(r.text)}</p>`;
    } else if (prompt) {
      body.innerHTML = `<span class="lc-icon">${prompt.icon || "♡"}</span><strong>A little love angle</strong><p>${esc(prompt.text)}</p>`;
    } else {
      body.innerHTML = `<span class="lc-icon">💌</span><strong>His favourite moment of us</strong><p>Sharing Notes with each other about our feelings — play the Sharing Notes game whenever you're ready ♡</p>`;
    }

    $("eventLog").innerHTML = room.log.slice(-8).reverse().map((l) => `<div>${esc(l.text)}</div>`).join("");
    $("chatMessages").innerHTML = room.chat.slice(-30).map((c) =>
      `<div class="chat-msg"><strong>${esc(c.by)}</strong>${esc(c.text)}</div>`).join("");
    $("chatMessages").scrollTop = $("chatMessages").scrollHeight;
    $("chatOnline").textContent = isLocal() ? "one screen ♡" : (connectedNow() ? "direct ♡" : "reconnecting…");
  }

  function connectedNow() {
    if (isLocal()) return true;
    if (me.role === "host") return links.length > 0 || !!peer || !!bc;
    return !!(guestTransport && (guestTransport.kind === "bc" || (conn && conn.open)));
  }

  /* ---------- Rendering entry ---------- */

  function render() {
    // The hub never plays a game — it only hosts the room and the game menu.
    const inTable = !!(room && room.players.length === 2 && !!room.game && PAGE_GAME === room.game);
    const showWait = !!room && !inTable;
    const lobbyHome = $("lobbyHome");
    if (lobbyHome) {
      lobbyHome.classList.toggle("hidden", showWait);
      $("roomWait").classList.toggle("hidden", !showWait);
      const tableSection = $("tableSection");
      if (tableSection) tableSection.classList.toggle("hidden", !inTable);
    }
    renderRoomNotice();
    if (room) {
      syncMenuLinks();
      renderLobby();
    }
    if (inTable) {
      renderChrome();
      renderGame();
    }
  }

  function syncMenuLinks() {
    const code = !isLocal() && room.code !== "LOCAL" ? room.code : "";
    document.querySelectorAll("[data-pick-game]").forEach((a) => a.setAttribute("href", pageLink(a.dataset.pickGame, code)));
  }

  function renderGame() {
    const stage = $("gameStage");
    if (room.game === "uno") stage.innerHTML = renderUno();
    else if (room.game === "ludo") stage.innerHTML = renderLudo();
    else if (room.game === "guess") stage.innerHTML = renderGuess();
    else if (room.game === "quiz") stage.innerHTML = renderQuiz();
    else if (room.game === "notes") stage.innerHTML = renderNotes();
    bindGameEvents();
  }

  const gameHead = (title, icon, sub, right = "") => `
    <div class="game-head">
      <div><h2 class="game-title">${icon} ${title} <span>♡</span></h2><p class="game-sub">${esc(sub)}</p></div>
      ${right}
    </div>`;
  const loveBanner = (p) => p ? `<div class="love-banner"><span style="font-size:1.3rem">${p.icon || "💌"}</span><span>${esc(p.text)}</span></div>` : "";

  /* ---------- UNO view ---------- */

  function unoCardHtml(c, extra = "", attrs = "") {
    if (!c || c.color === "hidden") return `<div class="uno-card back-hidden ${extra}">US♡</div>`;
    const em = D.UNO_COLORS[c.color] ? D.UNO_COLORS[c.color].icon : "✨";
    const val = E.cardLabel(c);
    const num = ["0","1","2","3","4","5","6","7","8","9"].includes(val) ? val : (val === "+2" ? "+2" : "");
    const word = ["0","1","2","3","4","5","6","7","8","9"].includes(val) ? "" : val;
    return `<div class="uno-card ${c.color} ${extra}"${attrs}><span class="uc-emoji">${em}</span><span class="uc-val">${num || (c.color === "wild" ? "✦" : "")}</span><span class="uc-word">${esc(word)}</span></div>`;
  }

  function renderUno() {
    const s = room.state, idx = isLocal() ? s.turn : myIndex(), other = otherIdx(idx);
    const meName = room.players[idx] ? room.players[idx].name : "You";
    const opName = room.players[other] ? room.players[other].name : "Partner";
    const top = s.discard[s.discard.length - 1];
    const myPlayable = s.hands[idx] ? s.hands[idx].filter((c) => {
      if (c.color === "hidden") return false;
      if (s.pendingDraw > 0) return c.value === "draw2" && c.color === s.currentColor;
      return c.color === s.currentColor || c.value === top.value || c.color === "wild";
    }).map((c) => c.id) : [];

    let controls = "";
    const wp = s.wildPending;
    if (wp && wp.player === idx && !wp.awaiting) {
      controls = `<p class="eyebrow" style="color:#f4a3bd;margin-top:12px">Choose the colour your Wild becomes</p>
        <div class="color-choices">${Object.entries(D.UNO_COLORS).map(([k, v]) =>
          `<button class="color-choice ${k}" type="button" data-uno="color" data-color="${k}">${v.icon}<span>${v.name}</span></button>`).join("")}</div>`;
    } else if (wp && wp.awaiting && 1 - wp.player === idx) {
      controls = `<div class="action-row"><button class="btn btn-primary" type="button" data-uno="accept">Accept +${wp.pending}</button>
        <button class="btn btn-outline" type="button" data-uno="challenge">Challenge ♡</button></div>
        <p class="pill-note">Challenge wins if they still had ${esc(D.UNO_COLORS[wp.colorBefore].name)} in their hand.</p>`;
    } else if (s.turn === idx) {
      controls = `<div class="action-row"><button class="btn btn-primary" type="button" data-uno="draw">${s.drawnCanPlay ? "Draw another" : (s.pendingDraw ? `Draw ${s.pendingDraw}` : "Draw a card")}</button>
        ${s.drawnCanPlay ? `<button class="btn btn-outline" type="button" data-uno="pass">Pass</button>` : ""}
      </div>`;
    }
    if (s.unoWindow && s.unoWindow.player === idx) {
      controls += `<div class="action-row"><button class="btn btn-secondary" type="button" data-uno="uno">UNO! ♡</button></div>`;
    }
    if (s.catchWindow && s.catchWindow.player === idx) {
      controls += `<div class="action-row"><button class="btn btn-secondary" type="button" data-uno="catch">Catch UNO! +2 😄</button></div>`;
    }

    let win = "";
    if (s.winner !== null) win = `<div class="win-box"><div class="trophy">🏆</div><h3>${esc(room.players[s.winner].name)} wins the round!</h3><p>${esc(s.last)}</p>
      <div class="action-row" style="justify-content:center"><button class="btn btn-primary" type="button" data-select-game="uno">Play again ♡</button></div></div>`;

    return `${gameHead("Love UNO", "🃏", "Autumn · Lotus · Swiss · Midnight — every colour holds one of your favourite things",
      `<span class="turn-tag">${s.winner !== null ? "Round over ♡" : `Turn: ${esc(room.players[s.turn].name)}`}</span>`)}
      <div class="status-bar">${esc(s.last)}</div>
      ${loveBanner(s.lovePrompt)}
      <div class="uno-table">
        <div class="uno-opponent">
          <div class="player-strip">${D.PROFILES[room.players[other].side].emoji} ${esc(opName)} <span class="mini-count">${s.hands[other].length} cards</span></div>
          <div class="card-backs">${s.hands[other].map(() => `<div class="mini-back">US</div>`).join("")}</div>
        </div>
        <div class="uno-center">
          <div class="pile-row">
            <button class="uno-card draw-pile" type="button" data-uno="draw" aria-label="Draw a card" ${s.turn !== idx || s.wildPending || s.drawnCanPlay ? "disabled" : ""}>US♡<span class="pile-num">${s.deck.length}</span></button>
            ${unoCardHtml(top)}
          </div>
          <span class="color-badge">${D.UNO_COLORS[s.currentColor].icon} ${D.UNO_COLORS[s.currentColor].name} · ${esc(D.UNO_COLORS[s.currentColor].note)}</span>
        </div>
        <div class="uno-self">
          <div class="player-strip">${D.PROFILES[room.players[idx].side].emoji} ${esc(meName)} <span class="mini-count">${s.hands[idx].length} cards</span></div>
        </div>
      </div>
      <p class="pill-note">Your hand ${s.turn === idx ? "· tap a glowing card to play" : "· wait for your turn"}</p>
      <div class="hand">${s.hands[idx].map((c) => unoCardHtml(c,
        myPlayable.includes(c.id) && s.turn === idx && !s.wildPending ? "playable" : "",
        c.color === "hidden" ? "" : ` data-uno-card="${c.id}" role="button" tabindex="0"`)).join("")}</div>
      ${controls}
      ${win}`;
  }

  /* ---------- Ludo view ---------- */

  function buildBoardMap(s) {
    // cellKey -> [{player, token, stackIndex}]
    const map = {};
    for (let p = 0; p < 2; p++) {
      s.tokens[p].forEach((pos, ti) => {
        let rc = null;
        if (pos === -1) rc = E.YARD_CELLS[p][ti];
        else if (pos <= 50) rc = E.PATHS[p][pos];
        else if (pos <= 55) rc = E.HOME_CELLS[p][pos - 51];
        if (!rc) return;
        const k = rc[0] + "," + rc[1];
        (map[k] = map[k] || []).push({ player: p, token: ti });
      });
    }
    return map;
  }

  function renderLudo() {
    const s = room.state, idx = myIndex(), other = otherIdx(idx);
    const map = buildBoardMap(s);
    const startKeys = { [E.PATHS[0][0][0] + "," + E.PATHS[0][0][1]]: "start-him", [E.PATHS[1][0][0] + "," + E.PATHS[1][0][1]]: "start-her" };
    const homeKeys = {};
    E.HOME_CELLS[0].forEach((rc) => homeKeys[rc[0] + "," + rc[1]] = "home-him");
    E.HOME_CELLS[1].forEach((rc) => homeKeys[rc[0] + "," + rc[1]] = "home-her");
    const safe = E.SAFE;
    const yardOf = (r, c) => {
      if (r >= 9 && r <= 14 && c <= 5) return "yard-him";
      if (r <= 5 && c >= 9) return "yard-her";
      return "yard-off";
    };
    let board = "";
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const k = r + "," + c;
        let cls = "path";
        const y = yardOf(r, c);
        if (y) cls = y;
        else if (r === 7 && c === 7) cls = "center";
        else if (homeKeys[k]) cls = homeKeys[k];
        else if (startKeys[k]) cls = startKeys[k];
        else if (safe.has(k)) cls = "safe";
        const tokens = map[k] || [];
        const tokenHtml = tokens.map((t, stack) =>
          `<span class="ludo-token ${t.player === 0 ? "him" : "her"} ${stack ? "stack-" + stack : ""}" title="${esc(room.players[t.player].name)}'s token ${t.token + 1}">${D.LOVE_TOKENS[room.players[t.player].side][t.token].emoji}</span>`).join("");
        let inner = "";
        if (cls === "center") inner = "<span>♡</span>";
        else if (cls.startsWith("yard")) inner = `<span class="yard-txt">${cls === "yard-him" ? "🖤" : cls === "yard-her" ? "🌸" : "♡"}</span>`;
        board += `<div class="ludo-cell ${cls}">${inner}${tokenHtml}</div>`;
      }
    }

    const canAct = s.turn === idx && s.winner === null;
    const diceIcons = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
    let controls = "";
    if (s.phase === "roll" && canAct) {
      controls = `<div class="action-row"><button class="btn btn-primary btn-large" type="button" data-ludo="roll">Roll the dice 🎲</button></div>`;
    } else if (s.phase === "move" && canAct) {
      controls = `<p class="eyebrow" style="color:#f4a3bd">Choose a token to move</p>
        <div class="token-pick">${s.movable.map((ti) => {
          const p = s.tokens[idx][ti];
          const em = D.LOVE_TOKENS[room.players[idx].side][ti].emoji;
          return `<button class="token-btn" type="button" data-ludo="move" data-token="${ti}">${em} ${p === -1 ? "Leave yard (6)" : "Step " + p + " → " + (p + s.dice)}</button>`;
        }).join("")}</div>`;
    }
    let win = "";
    if (s.winner !== null) win = `<div class="win-box"><div class="trophy">🏆</div><h3>${esc(room.players[s.winner].name)} brought all four tokens home!</h3><p>${esc(s.last)}</p>
      <button class="btn btn-primary" type="button" data-select-game="ludo">Race again ♡</button></div>`;

    return `${gameHead("Love Ludo", "🎲", "Four tokens each · roll a 6 to leave the yard · capture, safe stars & favourite squares",
      `<span class="turn-tag">${s.winner !== null ? "Race over ♡" : `Turn: ${esc(room.players[s.turn].name)}`}</span>`)}
      <div class="status-bar">${esc(s.last)}</div>
      ${loveBanner(s.lovePrompt)}
      <div class="ludo-wrap">
        <div class="ludo-board" aria-label="Love Ludo board">${board}</div>
        <div class="ludo-side">
          <div class="dice-box">
            <p class="eyebrow" style="color:#f4a3bd">The dice</p>
            <div class="dice-emoji">${s.dice ? diceIcons[s.dice] : "🎲"}</div>
            <div class="dice-face">${s.dice || "–"}</div>
            ${controls}
          </div>
          <div class="dice-box">
            <p class="eyebrow" style="color:#f4a3bd">Race home</p>
            <div class="progress-list">
              ${room.players.map((p, i) => `<div>${D.PROFILES[p.side].emoji} <strong>${esc(p.name)}</strong> · ${s.tokens[i].filter((x) => x === 56).length}/4 home · ${s.tokens[i].filter((x) => x >= 0 && x < 56).length} on track</div>`).join("")}
            </div>
            <p class="pill-note" style="margin-top:10px">⭐ Star squares are safe · landing on a favourite square unlocks a little love note.</p>
          </div>
          ${win}
        </div>
      </div>`;
  }

  /* ---------- Number Guess view ---------- */

  function renderGuess() {
    const s = room.state, idx = myIndex();
    const setter = room.players[s.setter], guesser = room.players[s.guesser];
    let main = "";
    if (s.phase === "set") {
      const mine = isLocal() || idx === s.setter;
      main = mine ? `
        <div class="stage-center">
          <div class="guess-number">?</div>
          <h3>${esc(setter.name)}, pick a secret number</h3>
          <p>Choose from 1 to 50. ${esc(guesser.name)} won't see it — only warm &amp; cold love clues.</p>
          <form class="guess-form" id="guessSetForm"><input type="number" id="secretInput" min="1" max="50" value="25" aria-label="Secret number" required />
            <button class="btn btn-primary" type="submit">Seal the number ♡</button></form>
        </div>` : `
        <div class="stage-center">
          <div class="guess-number">♡</div>
          <h3>Waiting for ${esc(setter.name)}…</h3>
          <p>They're choosing the secret number. No peeking!</p>
        </div>`;
    } else if (s.phase === "guess") {
      const mine = isLocal() || idx === s.guesser;
      main = `<div class="stage-center">
        <div class="guess-number">${s.guesses.length}</div>
        <h3>${mine ? `Guess ${esc(setter.name)}'s number` : `${esc(guesser.name)} is guessing…`}</h3>
        <p>${s.maxGuesses - s.guesses.length} guesses left · range 1–50 · every miss gives a love clue</p>
        ${mine ? `<form class="guess-form" id="guessPlayForm"><input type="number" id="guessInput" min="1" max="50" placeholder="1–50" aria-label="Your guess" required />
          <button class="btn btn-primary" type="submit">Guess ♡</button></form>` : ""}
        <div class="guess-list">${s.guesses.map((g) => `<span class="guess-chip ${g.hint}">${g.value} · ${g.hint}</span>`).join("")}</div>
      </div>`;
    } else {
      main = `<div class="win-box stage-center">
        <div class="trophy">${s.winner === idx ? "🎉" : "💌"}</div>
        <h3>It was ${s.secret}!</h3>
        <p>${esc(s.last)}</p>
        <div class="action-row" style="justify-content:center"><button class="btn btn-primary" type="button" data-guess="next">Swap roles &amp; play again ♡</button></div>
      </div>`;
    }
    const clues = s.guesses.slice(-4).reverse();
    return `${gameHead("Guess My Number", "💘", "One secret number, seven guesses, and a little love clue on every try",
      `<span class="turn-tag">${s.phase === "reveal" ? "Revealed ♡" : `${esc(setter.name)} set · ${esc(guesser.name)} guess`}</span>`)}
      <div class="status-bar">${esc(s.last)}</div>
      ${loveBanner(s.lovePrompt)}
      <div class="guess-wrap">${main}
        ${clues.length ? `<div class="clue-list">${clues.map((g) => `<div>${g.hint === "exact" ? "💌" : "💘"} <strong>${g.value}</strong> — ${esc(g.clue)}</div>`).join("")}</div>` : ""}
      </div>`;
  }

  /* ---------- Favourites Quiz view ---------- */

  function renderQuiz() {
    const s = room.state, idx = myIndex();
    if (s.phase === "done") {
      return `${gameHead("How Well Do You Know Me?", "💬", "Twelve little questions about the two of you",
        `<span class="turn-tag">Quiz complete ♡</span>`)}
        <div class="win-box stage-center"><div class="trophy">💞</div>
          <h3>${s.winner === -1 ? "A perfect tie!" : esc(room.players[s.winner].name) + " knows you best!"}</h3>
          <p>${esc(s.last)} · ${esc(room.players[0].name)} ${s.scores[0]} — ${s.scores[1]} ${esc(room.players[1].name)}</p>
          <button class="btn btn-primary" type="button" data-quiz="next">Play a new quiz ♡</button>
        </div>`;
    }
    const round = s.rounds[s.idx];
    const aboutP = room.players[round.about];
    const answerer = 1 - round.about;
    const ans = s.answered;
    let body = "";
    if (s.phase === "ask") {
      body = `<p class="quiz-about">About ${esc(aboutP.name)}'s favourites · ${esc(room.players[answerer].name)} answers</p>
        <h3 class="quiz-q">${esc(round.q)}</h3>
        <div class="quiz-opts">${round.opts.map((o, i) =>
          `<button class="quiz-opt" type="button" data-quiz="answer" data-choice="${i}" ${(!isLocal() && idx !== answerer) ? "disabled" : ""}>${String.fromCharCode(65 + i)}. ${esc(o)}</button>`).join("")}</div>
        ${(!isLocal() && idx !== answerer) ? `<p class="pill-note" style="margin-top:14px">Waiting for ${esc(room.players[answerer].name)} to answer…</p>` : ""}`;
    } else {
      body = `<p class="quiz-about">About ${esc(aboutP.name)}'s favourites · answered by ${esc(room.players[answerer].name)}</p>
        <h3 class="quiz-q">${esc(round.q)}</h3>
        <div class="quiz-opts">${round.opts.map((o, i) => {
          const cls = i === round.a ? "correct" : (ans && i === ans.choice ? "wrong" : "");
          return `<div class="quiz-opt ${cls}">${String.fromCharCode(65 + i)}. ${esc(o)} ${i === round.a ? "✓" : ""}</div>`;
        }).join("")}</div>
        <div class="quiz-angle">💌 ${esc(round.angle)}</div>
        <div class="action-row"><button class="btn btn-primary" type="button" data-quiz="next">Next question →</button></div>`;
    }
    return `${gameHead("How Well Do You Know Me?", "💬", "Their favourite things, turned into a little trivia duel",
      `<span class="turn-tag">Q ${s.idx + 1} / ${s.rounds.length} · ${esc(room.players[0].name)} ${s.scores[0]} — ${s.scores[1]} ${esc(room.players[1].name)}</span>`)}
      <div class="status-bar">${esc(s.last)}</div>
      <div class="quiz-wrap">${body}</div>`;
  }

  /* ---------- Sharing Notes view ---------- */

  function renderNotes() {
    const s = room.state, idx = myIndex();
    const shared = s.phase === "shared";
    let body = "";
    if (!shared) {
      if (isLocal()) {
        body = `<p class="note-prompt">“${esc(s.prompt)}”</p>
          <p class="game-sub" style="margin-bottom:16px">Pass &amp; Play: each of you writes privately, then both notes unlock together ♡</p>
          <div class="note-cards">
            ${room.players.map((p, i) => s.notes[i] ?
              `<div class="note-seal"><span class="seal-emoji">💌</span>${esc(p.name)}'s note is sealed — waiting for ${esc(room.players[1 - i].name)}…</div>` :
              `<form class="note-form" data-note-form="${i}"><p class="eyebrow" style="color:#f4a3bd">${esc(p.name)} writes</p>
                <textarea maxlength="600" placeholder="Write your feelings for ${esc(room.players[1 - i].name)}…" required></textarea>
                <button class="btn btn-primary" type="submit" style="margin-top:10px">Seal my note ♡</button></form>`).join("")}
          </div>`;
      } else {
        body = `<p class="note-prompt">“${esc(s.prompt)}”</p>
          ${s.notes[idx] ? `<div class="note-seal"><span class="seal-emoji">💌</span>Your note is sealed. Waiting for ${esc(room.players[1 - idx].name)} to write theirs — then both unlock together ♡</div>` :
          `<form class="note-form" id="myNoteForm"><textarea maxlength="600" placeholder="Write your feelings for ${esc(room.players[1 - idx].name)}…" required></textarea>
            <div class="action-row"><button class="btn btn-primary" type="submit">Seal my note ♡</button></div></form>`}`;
      }
    } else {
      body = `<p class="note-prompt">“${esc(s.prompt)}”</p>
        <div class="note-cards">${room.players.map((p, i) => `
          <div class="note-card"><h4>${esc(p.name)} ♡</h4><p>${esc(s.notes[i] ? s.notes[i].text : "")}</p></div>`).join("")}</div>
        <div class="action-row" style="margin-top:20px"><button class="btn btn-primary" type="button" data-notes="next">Another prompt ♡</button></div>`;
      if (s.history.length > 1) {
        body += `<div style="margin-top:24px"><p class="eyebrow" style="color:#f4a3bd">Kept safely in this browser</p>
          <div class="clue-list">${s.history.slice(1, 4).map((h) => `<div><strong>Round ${h.round}:</strong> “${esc(h.prompt)}” — ${esc(h.notes[0].text.slice(0, 70))}${h.notes[0].text.length > 70 ? "…" : ""} / ${esc(h.notes[1].text.slice(0, 70))}${h.notes[1].text.length > 70 ? "…" : ""}</div>`).join("")}</div></div>`;
      }
    }
    return `${gameHead("Sharing Notes", "💌", "His favourite moment of the two of us — sharing notes with each other about our feelings",
      `<span class="turn-tag">Round ${s.round} · ${shared ? "Unlocked ♡" : "Writing privately"}</span>`)}
      <div class="status-bar">${esc(s.last)}</div>
      ${loveBanner(s.lovePrompt)}
      <div class="notes-wrap">${body}</div>`;
  }

  /* ---------- Game event binding ---------- */

  function bindGameEvents() {
    const stage = $("gameStage");
    stage.querySelectorAll("[data-select-game]").forEach((b) => b.addEventListener("click", () => sendAction({ type: "select_game", game: b.dataset.selectGame })));
    stage.querySelectorAll("[data-uno]").forEach((b) => b.addEventListener("click", () => {
      const kind = b.dataset.uno;
      if (kind === "draw" || kind === "pass" || kind === "color") {
        sendAction({ type: "game", action: { kind, color: b.dataset.color } }, localActor({ kind }));
      } else sendAction({ type: "game", action: { kind } }, localActor({ kind }));
      sfx("play");
    }));
    stage.querySelectorAll("[data-uno-card]").forEach((b) => {
      const play = () => {
        sendAction({ type: "game", action: { kind: "play", cardId: b.dataset.unoCard } }, localActor({ kind: "play" }));
        sfx("play");
      };
      b.addEventListener("click", play);
      b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); play(); } });
    });
    stage.querySelectorAll("[data-ludo]").forEach((b) => b.addEventListener("click", () => {
      const kind = b.dataset.ludo;
      sendAction({ type: "game", action: { kind, token: Number(b.dataset.token) } }, room.state.turn);
      sfx(kind === "roll" ? "roll" : "play");
    }));
    stage.querySelectorAll("[data-guess]").forEach((b) => b.addEventListener("click", () => sendAction({ type: "game", action: { kind: "next" } }, myIndex())));
    stage.querySelectorAll("[data-quiz]").forEach((b) => b.addEventListener("click", () => {
      const kind = b.dataset.quiz;
      sendAction({ type: "game", action: { kind, choice: Number(b.dataset.choice) } }, localActor({ kind }));
      sfx("play");
    }));
    stage.querySelectorAll("[data-notes]").forEach((b) => b.addEventListener("click", () => sendAction({ type: "game", action: { kind: "next" } }, myIndex())));

    const setForm = $("guessSetForm");
    if (setForm) setForm.addEventListener("submit", (e) => {
      e.preventDefault();
      sendAction({ type: "game", action: { kind: "set", value: Number($("secretInput").value) } }, isLocal() ? room.state.setter : myIndex());
      sfx("play");
    });
    const playForm = $("guessPlayForm");
    if (playForm) playForm.addEventListener("submit", (e) => {
      e.preventDefault();
      sendAction({ type: "game", action: { kind: "guess", value: Number($("guessInput").value) } }, isLocal() ? room.state.guesser : myIndex());
      sfx("play");
    });
    const myNoteForm = $("myNoteForm");
    if (myNoteForm) myNoteForm.addEventListener("submit", (e) => {
      e.preventDefault();
      sendAction({ type: "game", action: { kind: "write", text: myNoteForm.querySelector("textarea").value } }, myIndex());
      sfx("note");
    });
    stage.querySelectorAll("[data-note-form]").forEach((f) => f.addEventListener("submit", (e) => {
      e.preventDefault();
      sendAction({ type: "game", action: { kind: "write", text: f.querySelector("textarea").value } }, Number(f.dataset.noteForm));
      sfx("note");
    }));
  }

  function localActor(action) {
    if (!room || !room.state) return 0;
    const s = room.state;
    if (room.game === "uno") {
      if (action.kind === "catch" && s.catchWindow) return s.catchWindow.player;
      if ((action.kind === "accept" || action.kind === "challenge") && s.wildPending) return 1 - s.wildPending.player;
      if (action.kind === "uno" && s.unoWindow) return s.unoWindow.player;
      return s.turn;
    }
    if (room.game === "quiz" && action.kind === "answer") return 1 - s.rounds[s.idx].about;
    return myIndex() >= 0 ? myIndex() : 0;
  }

  /* ---------- Sending & receiving ---------- */

  function sendAction(action, actorOverride) {
    if (!room) return;
    const onLocal = isLocal();
    if (onLocal) {
      E.expireTimers(room);
      const actor = actorOverride !== undefined ? actorOverride : (myIndex() >= 0 ? myIndex() : 0);
      const res = E.handleAction(room, actor, action);
      if (!res.ok) { toast(res.error || "Can't do that right now"); return; }
      saveRoomBackup(room);
      if (action.type === "game" && (room.state && room.state.winner !== null)) sfx("win");
      render();
      if (action.type === "game" && room.reward && room.state && room.state.winner !== null) toast(room.reward.icon + " " + room.reward.title + " — " + room.reward.text, 4200);
      return;
    }
    if (isHost()) {
      E.expireTimers(room);
      const actor = myIndex();
      const res = E.handleAction(room, actor, action);
      if (!res.ok) { toast(res.error || "Can't do that right now"); return; }
      pushState();
      if (room.reward && action.type === "game" && room.state && room.state.winner !== null) {
        sfx("win");
        toast(room.reward.icon + " " + room.reward.title + " — " + room.reward.text, 4200);
      }
      return;
    }
    if (guestTransport) {
      guestTransport.send({ type: "action", action, pid: me.pid });
    } else toast("Reconnecting to the room…");
  }

  function startOrSelect(gameId) {
    const code = room ? room.code : "";
    window.location.href = pageLink(gameId, code && code !== "LOCAL" ? code : "");
  }

  /* ---------- Host transport ---------- */

  function teardownHost() {
    links.forEach((l) => { try { l.close && l.close(); } catch {} });
    links = [];
    try { if (peer) { peer.destroy(); } } catch {}
    try { if (bc) { bc.close(); } } catch {}
    peer = null; bc = null;
  }

  function hostBroadcast(msg) {
    links.forEach((l) => { try { l.send(msg); } catch {} });
  }

  function pushState() {
    if (!isHost() || !room) return;
    E.expireTimers(room);
    saveRoomBackup(room);
    render();
    links.forEach((l) => {
      if (!l.pid) return;
      try { l.send({ type: "state", state: E.viewFor(room, l.pid) }); } catch {}
    });
  }

  function onHostMessage(msg, link) {
    if (!msg || typeof msg !== "object" || !room) return;
    if (msg.type === "probe" && link.kind === "bc") {
      link.send({ type: "probe_ack" });
      return;
    }
    if (msg.type === "hello") {
      const res = E.joinRoom(room, Object.assign({}, msg, { id: msg.pid }));
      if (!res.ok) {
        link.send({ type: "error", error: res.error });
        setTimeout(() => link.close && link.close(), 400);
        return;
      }
      link.pid = res.pid;
      if (PAGE_GAME && !room.game) E.startGame(room, PAGE_GAME);
      link.send({ type: "welcome", pid: res.pid, reclaim: res.reclaim, name: res.name });
      pushState();
      toast(`${res.name} joined the room ♡`);
      return;
    }
    if (msg.type === "action") {
      const idx = room.players.findIndex((p) => p.id === (link.pid || msg.pid));
      if (idx < 0) { link.send({ type: "error", error: "Reconnect to the room" }); return; }
      E.expireTimers(room);
      const res = E.handleAction(room, idx, msg.action);
      if (!res.ok) link.send({ type: "action_error", error: res.error });
      else pushState();
      return;
    }
    if (msg.type === "leave") {
      room.players.forEach((p) => { if (p.id === link.pid) p.connected = false; });
      pushState();
    }
  }

  function addLink(link) {
    links.push(link);
    pushState();
  }

  function openHostTransport(code) {
    teardownHost();
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(PEER_PREFIX + code);
        const link = {
          kind: "bc", pid: null,
          send: (m) => { try { bc.postMessage(m); } catch {} },
          close: () => {}
        };
        bc.onmessage = (ev) => onHostMessage(ev.data, link);
        // keep BC link in links only when a guest probes; probe handled by separate handler
        bc.onmessage = (ev) => {
          if (ev.data && (ev.data.type === "probe" || ev.data.type === "hello") && !links.some((l) => l.kind === "bc")) {
            addLink(link);
          }
          onHostMessage(ev.data, link);
        };
        // Tell already-open guest tabs on this browser to re-announce themselves
        // after the host navigates to another single-game page.
        try { bc.postMessage({ type: "host_ready", code }); } catch {}
      } catch {}
    }
    ensurePeerLibrary().then((ok) => {
      if (!ok || !room || room.code !== code) return;
      try {
        peer = new Peer(PEER_PREFIX + code, PEER_OPTS);
        peer.on("open", () => { $("connDot").classList.remove("offline"); renderChrome(); });
        peer.on("connection", (incoming) => {
          const link = {
            kind: "peer", pid: null,
            send: (m) => { try { incoming.send(m); } catch {} },
            close: () => { try { incoming.close(); } catch {} }
          };
          incoming.on("open", () => addLink(link));
          incoming.on("data", (m) => onHostMessage(m, link));
          incoming.on("close", () => {
            links = links.filter((l) => l !== link);
            if (room && link.pid) room.players.forEach((p) => { if (p.id === link.pid) p.connected = false; });
            pushState();
          });
          incoming.on("error", () => {});
        });
        peer.on("disconnected", () => { $("connDot").classList.add("offline"); try { peer.reconnect(); } catch {} });
        peer.on("error", (err) => {
          if (err.type === "unavailable-id") toast("That code is in use — try creating a new room.", 3500);
          else if (err.type === "network" || err.type === "server-error") $("connDot").classList.add("offline");
        });
      } catch {}
    });
  }

  async function createOnlineRoom() {
    const name = $("nameInput").value.trim() || (selectedSide === "him" ? "Dodo" : "Lado");
    me.name = name;
    me.side = selectedSide;
    me.role = "host";
    me.pid = "h_" + me.id;
    const code = E.makeCode();
    createdCode = code;
    try { sessionStorage.setItem(CODE_KEY, code); } catch {}
    room = E.createRoom(code, { id: me.pid, name, side: selectedSide, token: me.token });
    if (PAGE_GAME) E.startGame(room, PAGE_GAME);
    saveSession();
    saveRoomBackup(room);
    openHostTransport(code);
    render();
    toast(PAGE_GAME ? "Private room created — share the link to this game ♡" : "Private room created — share the code ♡");
  }

  /* ---------- Guest transport ---------- */

  function teardownGuest() {
    clearTimeout(guestProbeTimer);
    clearTimeout(guestRetryTimer);
    try { if (conn) { conn.close(); } } catch {}
    try { if (peer) { peer.destroy(); } } catch {}
    try { if (bc) { bc.close(); } } catch {}
    conn = null; peer = null; bc = null; guestTransport = null;
  }

  function startGuest(code, name) {
    teardownGuest();
    me.role = "guest";
    me.pid = "g_" + me.id;
    me.name = name;
    me.side = selectedSide;
    waitingCode = code;
    saveSession();

    const onGuestMessage = (msg) => {
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "state") {
        room = msg.state;
        try { sessionStorage.setItem(CODE_KEY, room.code); sessionStorage.setItem(GUEST_VIEW_KEY, JSON.stringify(room)); } catch {}
        render();
        return;
      }
      if (msg.type === "host_ready" && guestTransport && guestTransport.kind === "bc") {
        guestTransport.send({ type: "hello", pid: me.pid, token: me.token, reclaim: me.reclaim, name: me.name, side: me.side });
        return;
      }
      if (msg.type === "welcome") {
        me.pid = msg.pid;
        me.reclaim = msg.reclaim || me.reclaim || E.makeToken(16);
        saveSession();
        toast(`Welcome, ${name} ♡`);
        return;
      }
      if (msg.type === "error" || msg.type === "action_error") {
        $("waitError").textContent = msg.error;
        toast(msg.error, 3500);
      }
    };

    // 1) Try same-browser BroadcastChannel first (works offline across tabs)
    const tryLocalChannel = () => new Promise((resolve) => {
      if (typeof BroadcastChannel === "undefined") return resolve(false);
      let done = false;
      try {
        const channel = new BroadcastChannel(PEER_PREFIX + code);
        const finish = (ok) => {
          if (done) return;
          done = true;
          clearTimeout(guestProbeTimer);
          channel.onmessage = ok ? (ev) => onGuestMessage(ev.data) : null;
          if (ok) {
            bc = channel;
            guestTransport = { kind: "bc", send: (m) => channel.postMessage(m) };
            channel.postMessage({ type: "hello", pid: me.pid, token: me.token, reclaim: me.reclaim, name: me.name, side: me.side });
            resolve(true);
          } else { channel.close(); resolve(false); }
        };
        guestProbeTimer = setTimeout(() => finish(false), 650);
        channel.onmessage = (ev) => {
          if (ev.data && ev.data.type === "probe_ack") finish(true);
        };
        channel.postMessage({ type: "probe", pid: me.pid });
      } catch { resolve(false); }
    });

    tryLocalChannel().then((localOk) => {
      if (localOk || waitingCode !== code || me.role !== "guest") return;
      return ensurePeerLibrary().then((ok) => {
        if (!ok) {
          $("lobbyError").textContent = "Couldn't reach that room. Make sure the host is online, or play Pass & Play on one device.";
          return;
        }
        openGuestPeer(code, onGuestMessage);
      });
    });
  }

  function openGuestPeer(code, onGuestMessage) {
    try {
      peer = new Peer(PEER_OPTS);
      peer.on("open", () => connectToHost(code, onGuestMessage));
      peer.on("disconnected", () => { $("connDot").classList.add("offline"); scheduleGuestReconnect(code, onGuestMessage); });
      peer.on("error", (err) => {
        $("lobbyError").textContent = err.type === "peer-unavailable"
          ? "Room not found — check the code, or wait for the host to open it."
          : "Connection problem — retrying…";
        scheduleGuestReconnect(code, onGuestMessage);
      });
    } catch { $("lobbyError").textContent = "Couldn't start the connection."; }
  }

  function connectToHost(code, onGuestMessage) {
    if (!peer || !peer.open || conn && conn.open || waitingCode !== code) return;
    try {
      conn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: "json" });
      conn.on("open", () => {
        $("connDot").classList.remove("offline");
        guestTransport = { kind: "peer", send: (m) => conn.send(m) };
        conn.send({ type: "hello", pid: me.pid, token: me.token, reclaim: me.reclaim, name: me.name, side: me.side });
      });
      conn.on("data", onGuestMessage);
      conn.on("close", () => { guestTransport = null; scheduleGuestReconnect(code, onGuestMessage); });
      conn.on("error", () => {});
    } catch { scheduleGuestReconnect(code, onGuestMessage); }
  }

  function scheduleGuestReconnect(code, onGuestMessage) {
    clearTimeout(guestRetryTimer);
    guestRetryTimer = setTimeout(() => {
      if (me.role !== "guest" || waitingCode !== code) return;
      if (!peer || peer.destroyed) openGuestPeer(code, onGuestMessage);
      else if (peer.open) connectToHost(code, onGuestMessage);
    }, 2200);
  }

  function joinOnlineRoom() {
    const code = $("codeInput").value.trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(code)) { $("lobbyError").textContent = "Enter the 6-letter room code."; return; }
    const name = $("nameInput").value.trim() || (selectedSide === "him" ? "Dodo" : "Lado");
    $("lobbyError").textContent = "";
    $("waitError").textContent = "";
    try { sessionStorage.setItem(CODE_KEY, code); } catch {}
    startGuest(code, name);
    room = {
      code, local: false, players: [], game: null, state: null, log: [], chat: [], reward: [], seq: 0
    };
    $("waitStatus").textContent = "Connecting to the room…";
    renderLobby();
  }

  /* ---------- Local Pass & Play ---------- */

  function startLocalRoom() {
    teardownHost();
    teardownGuest();
    const name0 = $("nameInput").value.trim() || (selectedSide === "him" ? "Dodo" : "Lado");
    const otherSide = selectedSide === "him" ? "her" : "him";
    const name1 = otherSide === "him" ? "Dodo" : "Lado";
    me.role = "local";
    me.pid = "local_0";
    me.name = name0;
    me.side = selectedSide;
    room = E.createRoom("LOCAL", { id: "local_0", name: name0, side: selectedSide, local: true });
    E.joinRoom(room, { id: "local_1", name: name1, side: otherSide, local: true });
    E.startGame(room, PAGE_GAME || "uno");
    saveSession();
    render();
    $("tableSection").scrollIntoView({ behavior: "smooth" });
    toast("Pass & Play ready — share one screen ♡");
  }

  function leaveRoom() {
    if (guestTransport) { try { guestTransport.send({ type: "leave" }); } catch {} }
    teardownHost();
    teardownGuest();
    room = null;
    me.role = null;
    createdCode = "";
    waitingCode = "";
    try { sessionStorage.removeItem(CODE_KEY); sessionStorage.removeItem(GUEST_VIEW_KEY); } catch {}
    $("waitError").textContent = "";
    $("lobbyError").textContent = "";
    render();
    $("room").scrollIntoView({ behavior: "smooth" });
  }

  /* ---------- Wire up static controls ---------- */

  function bindUI() {
    $("navRoomBtn")?.addEventListener("click", () => $("room").scrollIntoView({ behavior: "smooth" }));
    $("createBtn").addEventListener("click", createOnlineRoom);
    $("joinBtn").addEventListener("click", joinOnlineRoom);
    $("codeInput").addEventListener("keydown", (e) => { if (e.key === "Enter") joinOnlineRoom(); });
    $("localBtn").addEventListener("click", startLocalRoom);
    $("sidePicker").querySelectorAll(".side-chip").forEach((b) => b.addEventListener("click", () => {
      selectedSide = b.dataset.side;
      $("sidePicker").querySelectorAll(".side-chip").forEach((x) => {
        const on = x === b;
        x.classList.toggle("selected", on);
        x.setAttribute("aria-pressed", String(on));
      });
    }));
    $("copyCodeBtn").addEventListener("click", () => copy(room.code, "Room code copied ♡"));
    $("copyLinkBtn").addEventListener("click", () => copy(inviteUrl(room.code), "Invite link copied ♡"));
    $("roomCodeDisplay").addEventListener("click", () => { if (!isLocal()) copy(room.code, "Room code copied ♡"); });
    $("gameCodeChip")?.addEventListener("click", () => { if (!isLocal()) copy(inviteUrl(room.code), "Invite link copied ♡"); else toast("Pass & Play mode ♡"); });
    $("leaveRoomBtn").addEventListener("click", leaveRoom);
    $("exitBtn")?.addEventListener("click", leaveRoom);

    // Game selection is now plain links to dedicated single-game pages.
    $("soundBtn")?.addEventListener("click", () => {
      soundOn = !soundOn;
      localStorage.setItem("la_sound", soundOn ? "1" : "0");
      $("soundBtn").textContent = soundOn ? "🔊" : "🔇";
      sfx("play");
    });
    $("chatBtn")?.addEventListener("click", () => {
      const c = $("chatCard");
      c.classList.toggle("hidden");
      if (!c.classList.contains("hidden")) $("chatInput").focus();
    });
    $("chatForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("chatInput").value.trim();
      if (!v) return;
      $("chatInput").value = "";
      sendAction({ type: "chat", text: v });
      sfx("chat");
    });
    $("profileTabs")?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-profile]");
      if (b) renderProfile(b.dataset.profile);
    });
    $("drawLoveBtn")?.addEventListener("click", () => {
      const r = D.LOVE_REWARDS[Math.floor(Math.random() * D.LOVE_REWARDS.length)];
      toast(`${r.icon} ${r.title} — ${r.text}`, 5200);
      sfx("note");
    });
  }

  /* ---------- Init ---------- */

  function restoreLastCode() {
    try { return sessionStorage.getItem(CODE_KEY) || ""; } catch { return ""; }
  }

  function restoreHostRoom() {
    if (me.role !== "host" || !me.pid) return false;
    const code = restoreLastCode();
    const backup = code ? loadRoomBackup(code) : null;
    if (!backup || !backup.players.length || backup.players[0].id !== me.pid) return false;
    room = backup;
    createdCode = code;
    me.side = backup.players[0].side;
    // Each dedicated game page plays only its own game.
    if (PAGE_GAME && room.game !== PAGE_GAME) {
      E.startGame(room, PAGE_GAME);
      saveRoomBackup(room);
    }
    openHostTransport(code);
    return true;
  }

  function restoreGuestSession(invite) {
    if (me.role !== "guest") return false;
    const code = restoreLastCode();
    if (!code || (invite && invite.toUpperCase() !== code)) return false;
    try {
      const saved = JSON.parse(sessionStorage.getItem(GUEST_VIEW_KEY) || "null");
      if (saved && saved.code === code) room = saved;
    } catch {}
    waitingCode = code;
    startGuest(code, me.name || (me.side === "her" ? "Lado" : "Dodo"));
    return true;
  }

  function init() {
    pageMount();
    initPetals();
    renderGamesOverview();
    renderLoveDeck();
    renderProfile("him");
    bindUI();
    loadSession();
    const params = new URLSearchParams(location.search);
    const rawInvite = params.get("room");
    const invite = rawInvite && /^[A-Z2-9]{6}$/i.test(rawInvite) ? rawInvite.toUpperCase() : "";
    restoreHostRoom();
    restoreGuestSession(invite);
    $("nameInput").value = me.name || "";
    selectedSide = me.side === "her" ? "her" : "him";
    $("sidePicker").querySelectorAll(".side-chip").forEach((x) => {
      const on = x.dataset.side === selectedSide;
      x.classList.toggle("selected", on);
      x.setAttribute("aria-pressed", String(on));
    });
    if (invite) {
      $("codeInput").value = invite;
      $("waitStatus").textContent = `Invite code ${invite} — enter your name and press Join ♡`;
    }
    render();
  }

  init();
})();
