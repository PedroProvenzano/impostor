(() => {
  "use strict";

  const STORAGE_KEY = "el_impostor_settings_v1";
  const MIN_PLAYERS = 3;
  const MAX_PLAYERS = 20;

  const categories = window.WORD_CATEGORIES || [];
  const sfx = window.SoundFX || {
    tap: () => {},
    stepUp: () => {},
    stepDown: () => {},
    toggle: () => {},
    cardFlip: () => {},
    cardHide: () => {},
    startGame: () => {},
    revealResult: () => {},
    timerTick: () => {},
    timerDone: () => {},
    isMuted: () => false,
    toggleMute: () => false
  };
  const usedWords = new Set();

  // ==================== STATE ====================
  const settings = {
    playerCount: 5,
    impostorCount: 1,
    customNames: [],
    selectedCategory: "random",
    showImpostorHint: true
  };

  let game = null;
  let timerDuration = 180;
  let timerRemaining = 180;
  let timerInterval = null;
  let modalConfirmHandler = null;

  // ==================== DOM REFS ====================
  const $ = (id) => document.getElementById(id);

  const screens = {
    setup: $("screen-setup"),
    pass: $("screen-pass"),
    reveal: $("screen-reveal"),
    play: $("screen-play"),
    result: $("screen-result")
  };

  const els = {
    valPlayers: $("val-players"),
    valImpostors: $("val-impostors"),
    hintImpostors: $("hint-impostors"),
    btnPlayersMinus: $("btn-players-minus"),
    btnPlayersPlus: $("btn-players-plus"),
    btnImpostorsMinus: $("btn-impostors-minus"),
    btnImpostorsPlus: $("btn-impostors-plus"),

    btnToggleNames: $("btn-toggle-names"),
    namesPanel: $("names-panel"),
    namesSummary: $("names-summary"),
    namesList: $("names-list"),
    btnClearNames: $("btn-clear-names"),

    categoryGrid: $("category-grid"),
    selectedCategoryBadge: $("selected-category-badge"),
    toggleHint: $("toggle-hint"),
    btnStartGame: $("btn-start-game"),

    btnAbortPass: $("btn-abort-pass"),
    passProgressText: $("pass-progress-text"),
    passProgressFill: $("pass-progress-fill"),
    passPlayerName: $("pass-player-name"),
    btnReveal: $("btn-reveal"),

    revealPlayerTag: $("reveal-player-tag"),
    revealProgressText: $("reveal-progress-text"),
    revealCard: $("reveal-card"),
    revealBadge: $("reveal-badge"),
    revealIcon: $("reveal-icon"),
    revealMainText: $("reveal-main-text"),
    revealCategoryPill: $("reveal-category-pill"),
    revealCategoryIcon: $("reveal-category-icon"),
    revealCategoryName: $("reveal-category-name"),
    revealSubtext: $("reveal-subtext"),
    btnReady: $("btn-ready"),
    btnReadyLabel: $("btn-ready-label"),

    btnAbortPlay: $("btn-abort-play"),
    playStarterName: $("play-starter-name"),
    btnRerollStarter: $("btn-reroll-starter"),
    playCategory: $("play-category"),
    playImpostorCount: $("play-impostor-count"),
    timerDisplay: $("timer-display"),
    btnTimerToggle: $("btn-timer-toggle"),
    btnTimerReset: $("btn-timer-reset"),
    btnRevealImpostor: $("btn-reveal-impostor"),

    resultCategoryTag: $("result-category-tag"),
    resultImpostorLabel: $("result-impostor-label"),
    resultImpostorList: $("result-impostor-list"),
    resultSecretWord: $("result-secret-word"),
    btnNewRound: $("btn-new-round"),
    btnBackSetup: $("btn-back-setup"),

    modalOverlay: $("modal-overlay"),
    modalTitle: $("modal-title"),
    modalDesc: $("modal-desc"),
    btnModalConfirm: $("btn-modal-confirm"),
    btnModalCancel: $("btn-modal-cancel"),

    btnSound: $("btn-sound"),
    btnRules: $("btn-rules"),
    rulesOverlay: $("rules-overlay"),
    btnRulesClose: $("btn-rules-close")
  };

  // ==================== UTILITIES ====================
  function vibrate(pattern) {
    if (navigator && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  function randomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
      let val;
      do {
        window.crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return val % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
  }

  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function getMaxImpostors(playerCount) {
    return Math.max(1, Math.floor((playerCount - 1) / 2));
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.playerCount === "number") {
        settings.playerCount = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(parsed.playerCount)));
      }
      if (typeof parsed.impostorCount === "number") {
        const maxImp = getMaxImpostors(settings.playerCount);
        settings.impostorCount = Math.min(maxImp, Math.max(1, Math.round(parsed.impostorCount)));
      }
      if (Array.isArray(parsed.customNames)) {
        settings.customNames = parsed.customNames.slice(0, MAX_PLAYERS).map((n) => (typeof n === "string" ? n : ""));
      }
      if (typeof parsed.selectedCategory === "string") {
        const valid = parsed.selectedCategory === "random" || categories.some((c) => c.id === parsed.selectedCategory);
        if (valid) settings.selectedCategory = parsed.selectedCategory;
      }
      if (typeof parsed.showImpostorHint === "boolean") {
        settings.showImpostorHint = parsed.showImpostorHint;
      }
    } catch (_) {}
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (_) {}
  }

  function getPlayerName(index) {
    const custom = (settings.customNames[index] || "").trim();
    return custom || `Jugador ${index + 1}`;
  }

  function getActivePlayerNames() {
    const list = [];
    for (let i = 0; i < settings.playerCount; i++) {
      list.push(getPlayerName(i));
    }
    return list;
  }

  function showScreen(screenKey) {
    if (screenKey !== "play") {
      stopTimer();
    }
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle("is-active", key === screenKey);
    });
  }

  // ==================== SETUP RENDERING ====================
  function renderSteppers() {
    const maxImp = getMaxImpostors(settings.playerCount);
    if (settings.impostorCount > maxImp) {
      settings.impostorCount = maxImp;
    }

    els.valPlayers.textContent = settings.playerCount;
    els.valImpostors.textContent = settings.impostorCount;
    els.hintImpostors.textContent =
      maxImp === 1
        ? `Máximo 1 para ${settings.playerCount} jugadores`
        : `Máximo ${maxImp} para ${settings.playerCount} jugadores`;

    els.btnPlayersMinus.disabled = settings.playerCount <= MIN_PLAYERS;
    els.btnPlayersPlus.disabled = settings.playerCount >= MAX_PLAYERS;
    els.btnImpostorsMinus.disabled = settings.impostorCount <= 1;
    els.btnImpostorsPlus.disabled = settings.impostorCount >= maxImp;
  }

  function renderNamesSummary() {
    const names = getActivePlayerNames();
    const preview = names.slice(0, 3).join(", ");
    els.namesSummary.textContent = names.length > 3 ? `${preview} y ${names.length - 3} más` : preview;
  }

  function renderNameInputs() {
    els.namesList.innerHTML = "";
    for (let i = 0; i < settings.playerCount; i++) {
      const wrap = document.createElement("div");
      wrap.className = "name-input-wrap";

      const badge = document.createElement("span");
      badge.className = "name-index";
      badge.textContent = String(i + 1);

      const input = document.createElement("input");
      input.type = "text";
      input.className = "name-input";
      input.maxLength = 24;
      input.autocomplete = "off";
      input.placeholder = `Jugador ${i + 1}`;
      input.value = settings.customNames[i] || "";
      input.setAttribute("aria-label", `Nombre del jugador ${i + 1}`);

      input.addEventListener("input", () => {
        settings.customNames[i] = input.value;
        renderNamesSummary();
        saveSettings();
      });

      wrap.appendChild(badge);
      wrap.appendChild(input);
      els.namesList.appendChild(wrap);
    }
    renderNamesSummary();
  }

  function renderCategories() {
    els.categoryGrid.innerHTML = "";

    const randomBtn = document.createElement("button");
    randomBtn.type = "button";
    randomBtn.className = "cat-btn is-random";
    randomBtn.dataset.catId = "random";
    randomBtn.setAttribute("role", "radio");
    randomBtn.innerHTML = `<span class="cat-emoji">🎲</span><span class="cat-name">Temática Random (Aleatoria)</span>`;
    els.categoryGrid.appendChild(randomBtn);

    categories.forEach((cat) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-btn";
      btn.dataset.catId = cat.id;
      btn.setAttribute("role", "radio");
      btn.innerHTML = `<span class="cat-emoji">${cat.icon}</span><span class="cat-name">${cat.name}</span>`;
      els.categoryGrid.appendChild(btn);
    });

    updateCategorySelection();
  }

  function updateCategorySelection() {
    const buttons = els.categoryGrid.querySelectorAll(".cat-btn");
    buttons.forEach((btn) => {
      const isSelected = btn.dataset.catId === settings.selectedCategory;
      btn.classList.toggle("is-selected", isSelected);
      btn.setAttribute("aria-checked", String(isSelected));
    });

    if (settings.selectedCategory === "random") {
      els.selectedCategoryBadge.textContent = "Aleatoria";
    } else {
      const cat = categories.find((c) => c.id === settings.selectedCategory);
      els.selectedCategoryBadge.textContent = cat ? `${cat.icon} ${cat.name}` : "Aleatoria";
    }
  }

  // ==================== WORD & ROLE PICKING ====================
  function pickCategoryAndWord() {
    let chosenCategory;

    if (settings.selectedCategory === "random") {
      const availableCats = categories.filter((cat) =>
        cat.words.some((w) => !usedWords.has(`${cat.id}::${w}`))
      );
      if (availableCats.length === 0) {
        usedWords.clear();
        chosenCategory = categories[randomInt(categories.length)];
      } else {
        chosenCategory = availableCats[randomInt(availableCats.length)];
      }
    } else {
      chosenCategory = categories.find((c) => c.id === settings.selectedCategory) || categories[0];
    }

    let availableWords = chosenCategory.words.filter(
      (w) => !usedWords.has(`${chosenCategory.id}::${w}`)
    );

    if (availableWords.length === 0) {
      chosenCategory.words.forEach((w) => usedWords.delete(`${chosenCategory.id}::${w}`));
      availableWords = chosenCategory.words.slice();
    }

    const word = availableWords[randomInt(availableWords.length)];
    usedWords.add(`${chosenCategory.id}::${word}`);

    return { category: chosenCategory, word };
  }

  function startNewRound() {
    const players = getActivePlayerNames();
    const { category, word } = pickCategoryAndWord();

    const indices = players.map((_, idx) => idx);
    const shuffled = shuffle(indices);
    const impostorIndices = new Set(shuffled.slice(0, settings.impostorCount));

    game = {
      players,
      impostorIndices,
      category,
      word,
      currentIndex: 0,
      starterIndex: randomInt(players.length)
    };

    vibrate(20);
    sfx.startGame();
    renderPassScreen();
    showScreen("pass");
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  // ==================== GAME FLOW SCREENS ====================
  function renderPassScreen() {
    const idx = game.currentIndex;
    const total = game.players.length;
    const name = game.players[idx];

    els.passProgressText.textContent = `${pad2(idx + 1)} / ${pad2(total)}`;
    els.passProgressFill.style.width = `${((idx + 1) / total) * 100}%`;
    els.passPlayerName.textContent = name;
  }

  function renderRevealScreen() {
    const idx = game.currentIndex;
    const total = game.players.length;
    const name = game.players[idx];
    const isImpostor = game.impostorIndices.has(idx);

    els.revealPlayerTag.textContent = name;
    els.revealProgressText.textContent = `${pad2(idx + 1)} / ${pad2(total)}`;

    // Re-trigger card deal animation cleanly
    els.revealCard.style.animation = "none";
    void els.revealCard.offsetWidth;
    els.revealCard.style.animation = "";

    if (isImpostor) {
      els.revealCard.classList.remove("is-crew");
      els.revealCard.classList.add("is-impostor");
      els.revealBadge.textContent = "ROL CLASIFICADO";
      els.revealIcon.innerHTML = `<svg width="46" height="46" viewBox="0 0 128 128" aria-hidden="true"><path d="M12 64c12-26 34-34 52-20 18-14 40-6 52 20-12 24-32 32-52 16-20 16-40 8-52-16z" fill="#16161A"/><circle cx="44" cy="63" r="10" fill="#FFFDF9"/><circle cx="84" cy="63" r="10" fill="#FFFDF9"/><circle cx="47" cy="63" r="4.5" fill="#DF2935"/><circle cx="87" cy="63" r="4.5" fill="#DF2935"/></svg>`;
      els.revealMainText.textContent = "¡SOS EL IMPOSTOR!";

      if (settings.showImpostorHint) {
        els.revealCategoryPill.hidden = false;
        els.revealCategoryIcon.textContent = game.category.icon;
        els.revealCategoryName.textContent = `Temática: ${game.category.name}`;
      } else {
        els.revealCategoryPill.hidden = true;
      }

      els.revealSubtext.textContent =
        "No sabés la palabra secreta. Escuchá a los demás, improvisá y no te dejes descubrir.";
    } else {
      els.revealCard.classList.remove("is-impostor");
      els.revealCard.classList.add("is-crew");
      els.revealBadge.textContent = "PALABRA SECRETA";
      els.revealIcon.innerHTML = `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>`;
      els.revealMainText.textContent = game.word;

      els.revealCategoryPill.hidden = false;
      els.revealCategoryIcon.textContent = game.category.icon;
      els.revealCategoryName.textContent = game.category.name;

      els.revealSubtext.textContent =
        "Recordala bien. Da pistas sutiles para demostrar que la sabés sin avivar al impostor.";
    }

    const isLast = idx === total - 1;
    els.btnReadyLabel.textContent = isLast ? "Listo, ¡a jugar!" : "Listo, ocultar palabra";
  }

  function handleReadyClick() {
    vibrate(15);
    sfx.cardHide();
    // Clear immediately so the word never lingers during transition
    els.revealMainText.textContent = "";

    game.currentIndex += 1;
    if (game.currentIndex < game.players.length) {
      renderPassScreen();
      showScreen("pass");
    } else {
      renderPlayScreen();
      showScreen("play");
    }
  }

  function renderPlayScreen() {
    els.playStarterName.textContent = game.players[game.starterIndex];
    els.playCategory.textContent = `${game.category.icon} ${game.category.name}`;
    const count = game.impostorIndices.size;
    els.playImpostorCount.textContent = count === 1 ? "1 impostor" : `${count} impostores`;
    resetTimer();
  }

  function renderResultScreen() {
    const impostors = Array.from(game.impostorIndices)
      .sort((a, b) => a - b)
      .map((idx) => game.players[idx]);

    els.resultCategoryTag.textContent = `${game.category.icon} ${game.category.name}`;
    els.resultImpostorLabel.textContent =
      impostors.length === 1 ? "EL IMPOSTOR ERA" : "LOS IMPOSTORES ERAN";

    els.resultImpostorList.innerHTML = "";
    impostors.forEach((name) => {
      const pill = document.createElement("div");
      pill.className = "impostor-pill";
      pill.textContent = name;
      els.resultImpostorList.appendChild(pill);
    });

    els.resultSecretWord.textContent = game.word;
  }

  // ==================== TIMER ====================
  function formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function updateTimerUI() {
    els.timerDisplay.textContent = formatTime(timerRemaining);
    els.timerDisplay.classList.toggle("is-warning", timerRemaining <= 30 && timerRemaining > 0);
    els.btnTimerToggle.textContent = timerInterval ? "Pausar" : timerRemaining === 0 ? "Reiniciar" : "Iniciar";
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    updateTimerUI();
  }

  function resetTimer() {
    stopTimer();
    timerRemaining = timerDuration;
    updateTimerUI();
  }

  function toggleTimer() {
    if (timerRemaining === 0) {
      resetTimer();
      return;
    }
    if (timerInterval) {
      stopTimer();
      return;
    }
    timerInterval = setInterval(() => {
      timerRemaining = Math.max(0, timerRemaining - 1);
      updateTimerUI();
      if (timerRemaining > 0 && timerRemaining <= 3) {
        sfx.timerTick();
      } else if (timerRemaining === 0) {
        stopTimer();
        sfx.timerDone();
        vibrate([120, 80, 120]);
      }
    }, 1000);
    updateTimerUI();
  }

  // ==================== MODALS ====================
  function openConfirmModal({ title, desc, confirmLabel, onConfirm }) {
    els.modalTitle.textContent = title;
    els.modalDesc.textContent = desc;
    els.btnModalConfirm.textContent = confirmLabel;
    modalConfirmHandler = onConfirm;
    els.modalOverlay.hidden = false;
  }

  function closeConfirmModal() {
    els.modalOverlay.hidden = true;
    modalConfirmHandler = null;
  }

  function renderSoundButton() {
    const isMuted = sfx.isMuted();
    els.btnSound.classList.toggle("is-muted", isMuted);
    els.btnSound.setAttribute("aria-pressed", String(isMuted));
    els.btnSound.setAttribute("aria-label", isMuted ? "Activar sonidos" : "Silenciar sonidos");
    const onIcon = els.btnSound.querySelector(".icon-sound-on");
    const offIcon = els.btnSound.querySelector(".icon-sound-off");
    if (onIcon) onIcon.hidden = isMuted;
    if (offIcon) offIcon.hidden = !isMuted;
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    els.btnSound.addEventListener("click", () => {
      sfx.toggleMute();
      renderSoundButton();
      vibrate(10);
    });

    els.btnPlayersMinus.addEventListener("click", () => {
      if (settings.playerCount > MIN_PLAYERS) {
        settings.playerCount -= 1;
        renderSteppers();
        renderNameInputs();
        saveSettings();
        sfx.stepDown();
        vibrate(10);
      }
    });

    els.btnPlayersPlus.addEventListener("click", () => {
      if (settings.playerCount < MAX_PLAYERS) {
        settings.playerCount += 1;
        renderSteppers();
        renderNameInputs();
        saveSettings();
        sfx.stepUp();
        vibrate(10);
      }
    });

    els.btnImpostorsMinus.addEventListener("click", () => {
      if (settings.impostorCount > 1) {
        settings.impostorCount -= 1;
        renderSteppers();
        saveSettings();
        sfx.stepDown();
        vibrate(10);
      }
    });

    els.btnImpostorsPlus.addEventListener("click", () => {
      if (settings.impostorCount < getMaxImpostors(settings.playerCount)) {
        settings.impostorCount += 1;
        renderSteppers();
        saveSettings();
        sfx.stepUp();
        vibrate(10);
      }
    });

    els.btnToggleNames.addEventListener("click", () => {
      const expanded = els.btnToggleNames.getAttribute("aria-expanded") === "true";
      els.btnToggleNames.setAttribute("aria-expanded", String(!expanded));
      els.namesPanel.hidden = expanded;
      sfx.tap();
    });

    els.btnClearNames.addEventListener("click", () => {
      settings.customNames = [];
      renderNameInputs();
      saveSettings();
      sfx.stepDown();
    });

    els.categoryGrid.addEventListener("click", (e) => {
      const btn = e.target.closest(".cat-btn");
      if (!btn) return;
      settings.selectedCategory = btn.dataset.catId;
      updateCategorySelection();
      saveSettings();
      sfx.tap();
      vibrate(10);
    });

    els.toggleHint.addEventListener("change", () => {
      settings.showImpostorHint = els.toggleHint.checked;
      saveSettings();
      sfx.toggle(settings.showImpostorHint);
    });

    els.btnStartGame.addEventListener("click", () => {
      startNewRound();
    });

    // Pass & Reveal (strictly identical neutral sound for crew & impostor)
    els.btnReveal.addEventListener("click", () => {
      vibrate(20);
      sfx.cardFlip();
      renderRevealScreen();
      showScreen("reveal");
    });

    els.btnReady.addEventListener("click", handleReadyClick);

    const requestAbort = () => {
      sfx.tap();
      openConfirmModal({
        title: "¿Salir de la partida?",
        desc: "Volverás a la configuración inicial y se cancelará la ronda actual.",
        confirmLabel: "Sí, salir",
        onConfirm: () => {
          sfx.stepDown();
          showScreen("setup");
        }
      });
    };

    els.btnAbortPass.addEventListener("click", requestAbort);
    els.btnAbortPlay.addEventListener("click", requestAbort);

    // Play screen
    els.btnRerollStarter.addEventListener("click", () => {
      if (!game || game.players.length < 2) return;
      let nextIdx;
      do {
        nextIdx = randomInt(game.players.length);
      } while (nextIdx === game.starterIndex);
      game.starterIndex = nextIdx;
      els.playStarterName.textContent = game.players[nextIdx];
      sfx.tap();
      vibrate(12);
    });

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("is-selected"));
        btn.classList.add("is-selected");
        timerDuration = Number(btn.dataset.seconds) || 180;
        resetTimer();
        sfx.tap();
      });
    });

    els.btnTimerToggle.addEventListener("click", () => {
      sfx.tap();
      toggleTimer();
    });
    els.btnTimerReset.addEventListener("click", () => {
      sfx.stepDown();
      resetTimer();
    });

    els.btnRevealImpostor.addEventListener("click", () => {
      sfx.tap();
      openConfirmModal({
        title: "¿Revelar al impostor?",
        desc: "Se mostrará quién era el impostor y cuál era la palabra secreta.",
        confirmLabel: "Sí, revelar",
        onConfirm: () => {
          vibrate([25, 40, 25]);
          sfx.revealResult();
          renderResultScreen();
          showScreen("result");
        }
      });
    });

    // Results screen
    els.btnNewRound.addEventListener("click", startNewRound);
    els.btnBackSetup.addEventListener("click", () => {
      sfx.tap();
      showScreen("setup");
    });

    // Confirm modal
    els.btnModalConfirm.addEventListener("click", () => {
      const handler = modalConfirmHandler;
      closeConfirmModal();
      if (typeof handler === "function") handler();
    });

    els.btnModalCancel.addEventListener("click", () => {
      sfx.tap();
      closeConfirmModal();
    });
    els.modalOverlay.addEventListener("click", (e) => {
      if (e.target === els.modalOverlay) {
        sfx.tap();
        closeConfirmModal();
      }
    });

    // Rules modal
    els.btnRules.addEventListener("click", () => {
      sfx.tap();
      els.rulesOverlay.hidden = false;
    });
    els.btnRulesClose.addEventListener("click", () => {
      sfx.tap();
      els.rulesOverlay.hidden = true;
    });
    els.rulesOverlay.addEventListener("click", (e) => {
      if (e.target === els.rulesOverlay) {
        sfx.tap();
        els.rulesOverlay.hidden = true;
      }
    });
  }

  // ==================== INIT ====================
  function init() {
    loadSettings();
    els.toggleHint.checked = settings.showImpostorHint;
    renderSoundButton();
    renderSteppers();
    renderNameInputs();
    renderCategories();
    bindEvents();
    updateTimerUI();
  }

  init();
})();
