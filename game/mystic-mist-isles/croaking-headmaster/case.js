(function () {
  "use strict";

  var KEY = "mmi-croaking-preview-v1";
  var PLAYERS = {
    oliver: "../art/players/oliver.png?v=3",
    mia: "../art/players/mia.png?v=4",
    felix: "../art/players/felix.png?v=3",
    clara: "../art/players/clara.png?v=3"
  };
  var FACES = {
    emma: { src: "art/emma.png" },
    leon: { src: "art/leon.png" },
    sophie: { src: "art/sophie.png" },
    toby: { src: "art/toby.png" },
    headmaster: { src: "art/headmaster.png" }
  };
  var PLACES = {
    corridor: {
      name: "The 3rd-Floor Corridor & Headmaster’s Office",
      art: "art/corridor-dialogue.png",
      intro: "The Headmaster’s door is closed. He cannot speak. A note on the door asks The Misty Mystery Club for help.",
      people: ["emma", "leon"],
      spots: [
        { id: "C1", label: "Look by the plant pot", x: "8%", y: "90%", art: "art/c1-empty-glass-bottle.png" },
        { id: "C5", label: "Read the timetable", x: "90%", y: "18%", art: "art/notice-board.png" },
        { id: "note", label: "Read the Headmaster’s note", x: "48%", y: "52%", art: "art/headmaster-help-note.png", note: true },
        { id: "study", label: "Look at the Headmaster’s door", x: "48%", y: "46%", art: "art/headmaster-study.png", study: true },
        { id: "mirror", label: "Look at the tall mirror", x: "20%", y: "46%", art: "art/tall-mirror.png", mirror: true }
      ]
    },
    lab: {
      name: "The Alchemy Laboratory",
      art: "art/alchemy-workshop.png",
      intro: "The laboratory is quiet. A potions book is open on the table.",
      people: [],
      spots: [
        { id: "C2", label: "Read the potions textbook", x: "34%", y: "64%", art: "art/c2-potions-textbook.png" },
        { id: "C6", label: "Look for Leon’s practice note", x: "68%", y: "66%", art: "art/c6-leon-practice-note.png", hideUntil: "C6" }
      ]
    },
    conservatory: {
      name: "The Botanical Conservatory Entrance",
      art: "art/greenhouse-dialogue.png",
      intro: "You can walk up to the greenhouse door, but you cannot go inside.",
      people: ["toby"],
      spots: [
        { id: "C3", label: "Look by the stone pillar", x: "16%", y: "78%", art: "art/c3-mint-cookie-crumbs.png" },
        { id: "door", label: "Try the greenhouse door", x: "50%", y: "46%", action: "door" },
        { id: "C7", label: "Look through the door or window", x: "62%", y: "40%", art: "art/c7-dry-watering-can.jpeg", hideUntil: "door" }
      ]
    },
    library: {
      name: "The Library & The Owl’s Secret Attic",
      art: "art/library-dialogue.png",
      intro: "The library is open. The Owl’s Secret Attic is further inside.",
      people: ["sophie"],
      spots: [
        { id: "attic", label: "Go to Owl’s Secret Attic", x: "84%", y: "52%", action: "attic" }
      ]
    },
    attic: {
      name: "Owl’s Secret Attic",
      art: "art/owls-attic.png",
      intro: "This is Owl’s Secret Attic. The Archive Room is further inside.",
      people: [],
      spots: [
        { id: "archive", label: "Go to the Archive Room", x: "78%", y: "58%", action: "archive", art: "art/archive-room.png" }
      ]
    }
  };

  var playerId = "";
  try {
    var saved = JSON.parse(localStorage.getItem("mmi-player-v1") || "null");
    if (saved && saved.seen && PLAYERS[saved.id]) playerId = saved.id;
  } catch (e) {}
  if (!playerId) {
    location.replace(new URL("../", location.href).href);
    return;
  }

  var state = loadState();
  var tab = "clues";
  var placeId = "";
  var talking = "";
  var accuseWho = "";

  var intro = document.getElementById("intro");
  var mapScreen = document.getElementById("map-screen");
  var scene = document.getElementById("scene");
  var solve = document.getElementById("solve");
  var ending = document.getElementById("ending");
  var notebook = document.getElementById("notebook");
  var zoomPop = document.getElementById("zoom-pop");

  function loadState() {
    try {
      var data = JSON.parse(localStorage.getItem(KEY) || "null");
      if (data && data.talked && data.asked && data.clues) return data;
    } catch (e) {}
    return CroakingCase.createCase();
  }

  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function faceStyle(id) {
    return "object-position:center bottom";
  }

  function faceSrc(id) {
    return (FACES[id] || FACES.headmaster).src;
  }

  function setStep(text) {
    document.getElementById("step-label").textContent = text;
  }

  function showOnly(name) {
    intro.hidden = name !== "intro";
    mapScreen.hidden = name !== "map";
    scene.hidden = name !== "scene";
    solve.hidden = name !== "solve";
    ending.hidden = name !== "ending";
    notebook.hidden = name === "intro";
  }

  function renderProgress() {
    var row = document.getElementById("progress-row");
    var info = CroakingCase.progress(state);
    row.innerHTML = "";
    info.people.forEach(function (person) {
      var mark = document.createElement("span");
      mark.className = "progress-face" + (person.talked ? " is-on" : "");
      mark.title = person.talked ? "Talked to " + person.name : person.name;
      var img = document.createElement("img");
      img.src = faceSrc(person.id);
      img.alt = person.name;
      img.style.cssText = faceStyle(person.id);
      mark.appendChild(img);
      row.appendChild(mark);
    });
    info.clues.forEach(function (clue) {
      var mark = document.createElement("span");
      mark.className = "progress-clue" + (clue.found ? " is-on" : "");
      mark.title = clue.found ? clue.name : "A clue";
      mark.textContent = clue.found ? clue.id : "?";
      row.appendChild(mark);
    });
    var nudge = document.getElementById("map-nudge");
    if (info.nudge) {
      nudge.hidden = false;
      nudge.textContent = info.nudge;
    } else {
      nudge.hidden = true;
      nudge.textContent = "";
    }
  }

  function renderNotebook() {
    var book = CroakingCase.notebook(state);
    var cards = document.getElementById("notebook-cards");
    var purpose = document.getElementById("notebook-purpose");
    var list = tab === "statements" ? book.statements : tab === "timeline" ? book.timeline : book.clues;
    cards.innerHTML = "";
    purpose.hidden = list.length > 0;
    list.forEach(function (item) {
      var article = document.createElement("article");
      article.className = "clue-card";
      var title = document.createElement("strong");
      var body = document.createElement("p");
      if (tab === "timeline") {
        title.textContent = item.time;
        body.textContent = item.text;
      } else if (tab === "statements") {
        title.textContent = item.title;
        body.textContent = item.text;
      } else {
        title.textContent = item.name;
        body.textContent = item.text;
      }
      article.appendChild(title);
      article.appendChild(body);
      cards.appendChild(article);
    });
    document.getElementById("open-solve").disabled = !!state.solved;
  }

  function openZoom(title, art, reply) {
    document.getElementById("zoom-title").textContent = title;
    document.getElementById("zoom-reply").textContent = reply;
    var img = document.getElementById("zoom-art");
    if (art) {
      img.hidden = false;
      img.src = art;
      img.alt = title;
    } else {
      img.hidden = true;
      img.removeAttribute("src");
    }
    zoomPop.hidden = false;
  }

  function closeZoom() {
    zoomPop.hidden = true;
  }

  function showMap() {
    if (state.solved) {
      showEnding();
      return;
    }
    talking = "";
    placeId = "";
    showOnly("map");
    setStep("Walk the academy");
    renderProgress();
    renderNotebook();
  }

  function showEnding() {
    showOnly("ending");
    document.getElementById("ending-copy").textContent = "Toby: “" + CroakingCase.CONFESSION + "”";
    setStep("Case closed");
    renderNotebook();
  }

  function talkLine(who, text) {
    var row = document.createElement("div");
    row.className = "talk-line";
    var img = document.createElement("img");
    img.className = "person-avatar";
    if (who === "you") {
      img.src = PLAYERS[playerId];
      img.alt = "You";
    } else {
      img.src = faceSrc(who);
      img.alt = CroakingCase.PEOPLE[who].name;
      img.style.cssText = faceStyle(who);
    }
    var copy = document.createElement("div");
    var name = document.createElement("span");
    name.className = "talk-name";
    name.textContent = who === "you" ? "You" : CroakingCase.PEOPLE[who].name;
    var body = document.createElement("p");
    body.textContent = text;
    copy.appendChild(name);
    copy.appendChild(body);
    row.appendChild(img);
    row.appendChild(copy);
    return row;
  }

  function renderTalk(personId) {
    talking = personId;
    var card = document.getElementById("talk-card");
    var thread = document.getElementById("talk-thread");
    var choices = document.getElementById("talk-choices");
    card.hidden = false;
    thread.innerHTML = "";
    choices.innerHTML = "";
    var opened = CroakingCase.talk(state, personId);
    state = opened.state;
    saveState();
    thread.appendChild(talkLine(personId, opened.reply));
    CroakingCase.askedQuestions(state, personId).forEach(function (question) {
      thread.appendChild(talkLine("you", question.text));
      thread.appendChild(talkLine(personId, question.reply));
    });
    CroakingCase.visibleQuestions(state, personId).forEach(function (question) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.textContent = question.text;
      btn.addEventListener("click", function () {
        var result = CroakingCase.ask(state, question.id);
        if (!result.ok) return;
        state = result.state;
        saveState();
        renderTalk(personId);
        renderNotebook();
        renderProgress();
        if (placeId === "lab") renderScene(placeId);
      });
      choices.appendChild(btn);
    });
    CroakingCase.askedQuestions(state, personId).forEach(function (question) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.textContent = "Ask again: " + question.text;
      btn.addEventListener("click", function () {
        thread.appendChild(talkLine("you", question.text));
        thread.appendChild(talkLine(personId, question.reply));
      });
      choices.appendChild(btn);
    });
    renderNotebook();
  }

  function takeClue(id, title, art) {
    var result = CroakingCase.search(state, id);
    state = result.state;
    saveState();
    var reply = result.blocked ? result.text : result.text;
    if (result.added) reply = result.text + " New clue added to your notebook.";
    openZoom(title, art, reply);
    renderNotebook();
    renderProgress();
    if (placeId) renderScene(placeId);
  }

  function renderScene(id) {
    var place = PLACES[id];
    placeId = id;
    showOnly("scene");
    document.getElementById("scene-kicker").textContent = "Look and talk";
    document.getElementById("scene-title").textContent = place.name;
    document.getElementById("scene-art").src = place.art;
    document.getElementById("scene-art").alt = place.name;
    document.getElementById("scene-reply").textContent = place.intro;
    var spots = document.getElementById("scene-spots");
    var actions = document.getElementById("scene-actions");
    var people = document.getElementById("people-row");
    spots.innerHTML = "";
    actions.innerHTML = "";
    people.innerHTML = "";
    document.getElementById("talk-card").hidden = !talking;
    place.people.forEach(function (personId) {
      var person = CroakingCase.PEOPLE[personId];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "who-pick";
      var img = document.createElement("img");
      img.src = faceSrc(personId);
      img.alt = "";
      img.style.cssText = faceStyle(personId);
      btn.appendChild(img);
      btn.appendChild(document.createTextNode(person.name));
      btn.addEventListener("click", function () { renderTalk(personId); });
      people.appendChild(btn);
    });
    place.spots.forEach(function (spot) {
      if (spot.hideUntil === "C6" && !CroakingCase.canTake(state, "C6")) return;
      if (spot.hideUntil === "door" && !state.triedDoor) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scene-spot";
      btn.style.left = spot.x;
      btn.style.top = spot.y;
      btn.setAttribute("aria-label", spot.label);
      var icon = document.createElement("img");
      icon.src = "../../illust/intro/glass.png?v=3";
      icon.alt = "";
      btn.appendChild(icon);
      btn.addEventListener("click", function () {
        if (spot.note) {
          openZoom("Headmaster’s note", spot.art, "Urgent! Please help me. Someone put a potion in my tea, and now I can only croak. — Headmaster");
          return;
        }
        if (spot.study) {
          openZoom("Headmaster’s Study", spot.art, "The Headmaster’s door is closed. He cannot speak.");
          return;
        }
        if (spot.mirror) {
          openZoom("The tall mirror", spot.art, "Emma was standing near this mirror.");
          return;
        }
        if (spot.action === "door") {
          var tried = CroakingCase.tryDoor(state);
          state = tried.state;
          saveState();
          openZoom("Greenhouse door", "art/c7-dry-watering-can.jpeg", tried.reply);
          renderScene(id);
          return;
        }
        if (spot.action === "attic") {
          talking = "";
          renderScene("attic");
          return;
        }
        if (spot.action === "archive") {
          if (!CroakingCase.archiveOpen(state)) {
            openZoom("Archive Room", "art/archive-room.png", "The Archive Room is closed.");
            return;
          }
          takeClue("C4", "Magic Ledger", "art/c4-magic-ledger.png");
          return;
        }
        if (spot.id === "C7") {
          var looked = CroakingCase.lookInside(state);
          state = looked.state;
          saveState();
          var text = looked.blocked ? looked.text : looked.text;
          if (looked.added) text = looked.text + " New clue added to your notebook.";
          openZoom("Through the locked door", spot.art, text);
          renderNotebook();
          renderProgress();
          renderScene(id);
          return;
        }
        takeClue(spot.id, CroakingCase.CLUES[spot.id].name, spot.art);
      });
      spots.appendChild(btn);
    });
    setStep(place.name);
    renderNotebook();
    if (talking) renderTalk(talking);
  }

  function renderSolve() {
    showOnly("solve");
    accuseWho = "";
    document.getElementById("evidence-box").hidden = true;
    document.getElementById("solve-feedback").hidden = true;
    var who = document.getElementById("who-choices");
    who.innerHTML = "";
    ["Leon", "Emma", "Toby", "Sophie"].forEach(function (name) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.textContent = name;
      btn.addEventListener("click", function () {
        accuseWho = name.toLowerCase();
        Array.prototype.forEach.call(who.children, function (el) { el.classList.remove("selected"); });
        btn.classList.add("selected");
        renderEvidence();
      });
      who.appendChild(btn);
    });
    setStep("Solve the case");
    renderNotebook();
  }

  function renderEvidence() {
    var box = document.getElementById("evidence-box");
    var list = document.getElementById("evidence-list");
    var clues = CroakingCase.notebook(state).clues;
    box.hidden = false;
    list.innerHTML = "";
    if (!clues.length) {
      list.textContent = "You have no clues in your notebook yet.";
      return;
    }
    clues.forEach(function (clue) {
      var label = document.createElement("label");
      var input = document.createElement("input");
      input.type = "checkbox";
      input.value = clue.id;
      label.appendChild(input);
      label.appendChild(document.createTextNode(clue.name + ": " + clue.text));
      list.appendChild(label);
    });
  }

  document.getElementById("start-case").addEventListener("click", function () {
    state.started = true;
    saveState();
    showMap();
  });
  document.getElementById("back-map").addEventListener("click", function () {
    if (placeId === "attic") {
      talking = "";
      renderScene("library");
      return;
    }
    showMap();
  });
  document.getElementById("solve-back").addEventListener("click", showMap);
  document.getElementById("open-solve").addEventListener("click", function () {
    if (state.solved) return;
    renderSolve();
  });
  document.getElementById("hint-btn").addEventListener("click", function () {
    var result = CroakingCase.useHint(state);
    state = result.state;
    saveState();
    var hint = document.getElementById("hint-text");
    hint.hidden = false;
    hint.textContent = result.text;
  });
  document.getElementById("accuse-btn").addEventListener("click", function () {
    if (!accuseWho) return;
    var picked = [];
    Array.prototype.forEach.call(document.querySelectorAll("#evidence-list input:checked"), function (input) {
      picked.push(input.value);
    });
    var result = CroakingCase.accuse(state, accuseWho, picked);
    state = result.state;
    saveState();
    var feedback = document.getElementById("solve-feedback");
    if (result.correct) {
      showEnding();
      return;
    }
    feedback.hidden = false;
    feedback.textContent = result.hint;
  });
  document.querySelectorAll("[data-place]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      talking = "";
      renderScene(btn.getAttribute("data-place"));
    });
  });
  document.querySelectorAll("[data-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      tab = btn.getAttribute("data-tab");
      document.querySelectorAll("[data-tab]").forEach(function (other) {
        other.setAttribute("aria-selected", other === btn ? "true" : "false");
      });
      renderNotebook();
    });
  });
  document.getElementById("zoom-close").addEventListener("click", closeZoom);
  zoomPop.addEventListener("click", function (event) {
    if (event.target === zoomPop) closeZoom();
  });

  if (state.solved) showEnding();
  else if (state.started) showMap();
  else showOnly("intro");
  renderNotebook();
})();
