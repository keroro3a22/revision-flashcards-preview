(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.CroakingCase = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var OPENING = {
    title: "Case #01: The Case of the Croaking Headmaster",
    paragraphs: [
      "It is Friday afternoon at St. Elmo’s Magic Academy. At 4:15 p.m., Headmaster Barnaby drank his favourite hot tea. Suddenly, he started croaking like a frog: “Ribbit! Ribbit!”",
      "Someone put a forbidden Frog-Voice Potion into his cup. The Headmaster cannot speak, so he wrote a note asking you, the founder of The Misty Mystery Club, for help. Four pupils were near the corridor at that time. Question them, search for clues, and uncover the truth."
    ]
  };

  var CLUES = {
    C1: {
      id: "C1",
      name: "Empty Glass Bottle",
      text: "A small glass bottle with a drop of bright green liquid inside. It smells very sweet."
    },
    C2: {
      id: "C2",
      name: "Potions Textbook",
      text: "“The Frog-Voice Potion is bright green. When it touches hot tea, it turns invisible and makes the drinker croak for 24 hours.”"
    },
    C3: {
      id: "C3",
      name: "Mint Cookie Crumbs",
      text: "Some green crumbs from a mint chocolate cookie. They smell fresh and have a bite mark."
    },
    C4: {
      id: "C4",
      name: "Magic Ledger",
      text: "“Greenhouse Door Sensor: Last opened at 2:00 p.m. Status between 4:00 p.m. and 4:30 p.m. — 0 entries, 0 exits.”"
    },
    C5: {
      id: "C5",
      name: "Afternoon Timetable",
      text: "The afternoon timetable shows that Leon, Emma, Toby and Sophie had no lessons between 4:00 p.m. and 4:30 p.m."
    },
    C6: {
      id: "C6",
      name: "Leon’s Practice Note",
      text: "“Broomstick practice — 4:00 p.m. to 4:10 p.m.”"
    },
    C7: {
      id: "C7",
      name: "Dry Watering Can",
      text: "Through the locked door (or the window beside it), the watering can is dry, and the soil around the plants does not look freshly watered."
    }
  };

  var PEOPLE = {
    sophie: {
      id: "sophie",
      name: "Sophie",
      place: "library",
      initial: "At 4:15 p.m., I walked past the Headmaster’s office. The door was closed, and I heard a frog sound inside. I also smelled sweet mint in the air.",
      mains: ["sophie-check", "sophie-anyone"]
    },
    toby: {
      id: "toby",
      name: "Toby",
      place: "conservatory",
      initial: "I was inside the Greenhouse taking care of my plants from 4:00 p.m. to 4:30 p.m. I only came out when I heard the Headmaster croaking.",
      mains: ["toby-leave", "toby-doing", "toby-look"]
    },
    leon: {
      id: "leon",
      name: "Leon",
      place: "corridor",
      initial: "At 4:00 p.m., I made a cup of tea for the Headmaster and left it on the hallway table. Then I went to the Broomstick Field to practise flying. I came back at about 4:10 p.m.",
      mains: ["leon-anyone", "leon-tea", "leon-seen"]
    },
    emma: {
      id: "emma",
      name: "Emma",
      place: "corridor",
      initial: "I was standing near the corridor mirror from 4:00 p.m. to 4:30 p.m. I was just checking my hair and my Magic Glasses.",
      mains: ["emma-anyone", "emma-glasses", "emma-hear"]
    }
  };

  var QUESTIONS = {
    "sophie-check": {
      id: "sophie-check",
      person: "sophie",
      kind: "main",
      text: "How can I check who entered a room?",
      reply: "Looking at the door is not enough. According to school rules, you must check the Head Caretaker’s Magic Ledger."
    },
    "sophie-where": {
      id: "sophie-where",
      person: "sophie",
      kind: "follow",
      after: "sophie-check",
      text: "Where is the Magic Ledger?",
      reply: "It is kept in the Archive Room, inside the Owl’s Secret Attic in the library."
    },
    "sophie-anyone": {
      id: "sophie-anyone",
      person: "sophie",
      kind: "main",
      text: "Did you see anyone else near the office?",
      reply: "I only saw the closed door. I didn’t see any pupils outside at that moment."
    },
    "toby-leave": {
      id: "toby-leave",
      person: "toby",
      kind: "main",
      text: "Did you leave the Greenhouse at all?",
      reply: "No, I stayed inside the whole time. I didn’t go anywhere else."
    },
    "toby-dry": {
      id: "toby-dry",
      person: "toby",
      kind: "follow",
      after: "toby-leave",
      needsClue: "C7",
      text: "The watering can is dry. How were you watering the plants?",
      reply: "I… I did water them. Maybe it dried quickly."
    },
    "toby-ledger": {
      id: "toby-ledger",
      person: "toby",
      kind: "follow",
      after: "toby-leave",
      needsClue: "C4",
      text: "The Magic Ledger shows no one entered the Greenhouse. Why did you say you were inside the whole time?",
      reply: "I… I was inside. The ledger must be wrong."
    },
    "toby-doing": {
      id: "toby-doing",
      person: "toby",
      kind: "main",
      text: "What were you doing inside?",
      reply: "I was watering my dancing cacti. They need water every afternoon."
    },
    "toby-look": {
      id: "toby-look",
      person: "toby",
      kind: "main",
      text: "Can I go inside and look?",
      reply: "Y-yes… You can go inside and look if you like."
    },
    "toby-locked": {
      id: "toby-locked",
      person: "toby",
      kind: "follow",
      after: "toby-look",
      needsAction: "triedDoor",
      text: "The door seems locked. Is there another way in?",
      reply: "I… I don’t know. I just use the normal door."
    },
    "leon-anyone": {
      id: "leon-anyone",
      person: "leon",
      kind: "main",
      text: "Did you see anyone near the table when you left?",
      reply: "I didn’t see anyone when I left. The corridor was quiet."
    },
    "leon-tea": {
      id: "leon-tea",
      person: "leon",
      kind: "main",
      text: "Was the tea still in the same place when you came back?",
      reply: "Yes, it was still on the table. So I took it straight to the Headmaster."
    },
    "leon-seen": {
      id: "leon-seen",
      person: "leon",
      kind: "main",
      text: "Did anyone see you at the Broomstick Field?",
      reply: "I left a practice note in the Alchemy Laboratory. You can check it if you want."
    },
    "emma-anyone": {
      id: "emma-anyone",
      person: "emma",
      kind: "main",
      text: "Did you see anyone else in the corridor?",
      reply: "I saw Leon leave with a broomstick, and later I saw him come back. I was facing the mirror, so I could not clearly see who was at the table."
    },
    "emma-glasses": {
      id: "emma-glasses",
      person: "emma",
      kind: "main",
      text: "Did your Magic Glasses show anything special?",
      reply: "Well… they are just normal glasses. I bought them at a night market."
    },
    "emma-mirror": {
      id: "emma-mirror",
      person: "emma",
      kind: "follow",
      after: "emma-glasses",
      text: "So you were only looking in the mirror?",
      reply: "Yes, I was mostly looking at myself."
    },
    "emma-hear": {
      id: "emma-hear",
      person: "emma",
      kind: "main",
      text: "Did you hear or smell anything unusual?",
      reply: "At about 4:05 p.m., I heard footsteps behind me, and I smelled something sweet, like mint."
    }
  };

  var HINTS = [
    "Talk to the four pupils, and look around the corridor, the laboratory, the greenhouse door, and the library.",
    "When you find a new clue, talk to the pupils again. A new question may appear."
  ];

  var CONFESSION = "Okay, okay, I admit it! I didn’t go inside the Greenhouse. I wanted to play a trick on Leon because he broke my cactus earlier. I poured the green potion into the cup on the table. I had no idea it was the Headmaster’s tea!";

  var HINT_LEON = "Look again at the ten minutes when Leon was away. What else happened in the corridor?";
  var HINT_TOBY = "You still need to find out how the tea was changed, and whether Toby was really inside the greenhouse the whole time.";
  var HINT_OTHER = "The evidence you have now is not enough to accuse this person.";

  function createCase() {
    return {
      started: false,
      talked: {},
      asked: {},
      clues: {},
      triedDoor: false,
      lookedIn: false,
      hintsUsed: 0,
      solved: false,
      nudge: ""
    };
  }

  function clone(state) {
    return JSON.parse(JSON.stringify(state || createCase()));
  }

  function hasClue(state, id) {
    return !!(state && state.clues && state.clues[id]);
  }

  function asked(state, id) {
    return !!(state && state.asked && state.asked[id]);
  }

  function leonMainCount(state) {
    var n = 0;
    PEOPLE.leon.mains.forEach(function (id) {
      if (asked(state, id)) n += 1;
    });
    return n;
  }

  function archiveOpen(state) {
    return asked(state, "sophie-check") && asked(state, "sophie-where");
  }

  function questionReady(state, question) {
    if (!question) return false;
    if (question.kind === "follow") {
      if (!asked(state, question.after)) return false;
      if (question.needsClue && !hasClue(state, question.needsClue)) return false;
      if (question.needsAction === "triedDoor" && !state.triedDoor) return false;
    }
    return true;
  }

  function visibleQuestions(state, personId) {
    var person = PEOPLE[personId];
    if (!person) return [];
    var list = [];
    Object.keys(QUESTIONS).forEach(function (id) {
      var question = QUESTIONS[id];
      if (question.person !== personId) return;
      if (asked(state, id)) return;
      if (!questionReady(state, question)) return;
      list.push(question);
    });
    return list;
  }

  function askedQuestions(state, personId) {
    var list = [];
    Object.keys(QUESTIONS).forEach(function (id) {
      var question = QUESTIONS[id];
      if (question.person === personId && asked(state, id)) list.push(question);
    });
    return list;
  }

  function newlyUnlocked(before, after, personId) {
    var oldIds = {};
    visibleQuestions(before, personId).forEach(function (q) { oldIds[q.id] = true; });
    askedQuestions(before, personId).forEach(function (q) { oldIds[q.id] = true; });
    return visibleQuestions(after, personId).filter(function (q) { return !oldIds[q.id]; });
  }

  function nudgeFor(before, after) {
    var names = [];
    Object.keys(PEOPLE).forEach(function (id) {
      if (!after.talked[id]) return;
      if (newlyUnlocked(before, after, id).length) names.push(PEOPLE[id].name);
    });
    if (!names.length) return "";
    if (names.length === 1) return "You may want to talk to " + names[0] + " again.";
    return "You may want to talk to " + names.slice(0, -1).join(", ") + " and " + names[names.length - 1] + " again.";
  }

  function talk(state, personId) {
    var next = clone(state);
    var person = PEOPLE[personId];
    if (!person) return { state: next, reply: "", first: false };
    var first = !next.talked[personId];
    next.talked[personId] = true;
    return { state: next, reply: person.initial, first: first, name: person.name };
  }

  function ask(state, questionId) {
    var next = clone(state);
    var before = clone(state);
    var question = QUESTIONS[questionId];
    if (!question) return { state: next, reply: "", ok: false };
    if (!next.talked[question.person]) next.talked[question.person] = true;
    if (asked(next, questionId)) {
      return { state: next, reply: question.reply, ok: true, again: true, question: question };
    }
    if (!questionReady(next, question)) return { state: next, reply: "", ok: false };
    next.asked[questionId] = true;
    next.nudge = nudgeFor(before, next);
    return { state: next, reply: question.reply, ok: true, again: false, question: question };
  }

  function addClue(state, id) {
    var next = clone(state);
    var before = clone(state);
    if (!CLUES[id] || hasClue(next, id)) {
      return { state: next, added: false, text: CLUES[id] ? CLUES[id].text : "" };
    }
    next.clues[id] = true;
    next.nudge = nudgeFor(before, next);
    return { state: next, added: true, text: CLUES[id].text, name: CLUES[id].name };
  }

  function canTake(state, id) {
    if (id === "C1" || id === "C2" || id === "C3" || id === "C5") return true;
    if (id === "C6") return leonMainCount(state) >= 1;
    if (id === "C4") return archiveOpen(state);
    if (id === "C7") return !!state.triedDoor;
    return false;
  }

  function search(state, id) {
    if (!canTake(state, id)) {
      return { state: clone(state), added: false, blocked: true, text: blockedText(state, id) };
    }
    return addClue(state, id);
  }

  function blockedText(state, id) {
    if (id === "C6") return "You do not see a practice note here yet.";
    if (id === "C4") return "The Archive Room is closed.";
    if (id === "C7") return "The greenhouse door is locked. You cannot look inside yet.";
    return "You cannot take this yet.";
  }

  function tryDoor(state) {
    var next = clone(state);
    next.triedDoor = true;
    return {
      state: next,
      reply: "The greenhouse door is locked. It does not open."
    };
  }

  function lookInside(state) {
    var next = clone(state);
    if (!next.triedDoor) {
      return { state: next, added: false, blocked: true, text: "The greenhouse door is locked. You cannot look inside yet." };
    }
    next.lookedIn = true;
    var found = addClue(next, "C7");
    found.state.lookedIn = true;
    found.state.triedDoor = true;
    return found;
  }

  function useHint(state) {
    var next = clone(state);
    if (next.hintsUsed >= HINTS.length) {
      return { state: next, text: "You have used both hints.", used: false };
    }
    var text = HINTS[next.hintsUsed];
    next.hintsUsed += 1;
    return { state: next, text: text, used: true };
  }

  function hasMethod(ids) {
    return ids.indexOf("C1") !== -1 || ids.indexOf("C2") !== -1;
  }

  function accuse(state, who, evidence) {
    var next = clone(state);
    var ids = (evidence || []).slice();
    var person = String(who || "").toLowerCase();
    if (person === "leon") {
      return { state: next, correct: false, hint: HINT_LEON };
    }
    if (person === "emma" || person === "sophie") {
      return { state: next, correct: false, hint: HINT_OTHER };
    }
    if (person !== "toby") {
      return { state: next, correct: false, hint: HINT_OTHER };
    }
    var ready = ids.indexOf("C4") !== -1 && ids.indexOf("C7") !== -1 && hasMethod(ids);
    var holding = hasClue(next, "C4") && hasClue(next, "C7") && (hasClue(next, "C1") || hasClue(next, "C2"));
    if (!ready || !holding) {
      return { state: next, correct: false, hint: HINT_TOBY };
    }
    next.solved = true;
    return { state: next, correct: true, confession: CONFESSION };
  }

  function notebook(state) {
    var clues = [];
    Object.keys(CLUES).forEach(function (id) {
      if (hasClue(state, id)) clues.push(CLUES[id]);
    });
    var statements = [];
    Object.keys(PEOPLE).forEach(function (id) {
      var person = PEOPLE[id];
      if (!state.talked[id]) return;
      statements.push({
        id: id + "-initial",
        title: person.name,
        text: person.initial
      });
      Object.keys(QUESTIONS).forEach(function (qid) {
        var question = QUESTIONS[qid];
        if (question.person !== id || !asked(state, qid)) return;
        statements.push({
          id: qid,
          title: person.name + ": " + question.text,
          text: question.reply
        });
      });
    });
    var timeline = [
      { time: "4:15 p.m.", text: "Headmaster Barnaby drank his favourite hot tea and started croaking like a frog." }
    ];
    if (state.talked.leon) {
      timeline.push({ time: "4:00 p.m.", text: "Leon made a cup of tea for the Headmaster, left it on the hallway table, and went to practise flying." });
      timeline.push({ time: "4:10 p.m.", text: "Leon came back at about 4:10 p.m." });
    }
    if (asked(state, "leon-tea")) {
      timeline.push({ time: "4:10 p.m.", text: "Leon said the tea was still on the table, so he took it straight to the Headmaster." });
    }
    if (state.talked.emma) {
      timeline.push({ time: "4:00 p.m. to 4:30 p.m.", text: "Emma said she was standing near the corridor mirror." });
    }
    if (asked(state, "emma-hear")) {
      timeline.push({ time: "4:05 p.m.", text: "Emma heard footsteps behind her and smelled something sweet, like mint." });
    }
    if (state.talked.toby) {
      timeline.push({ time: "4:00 p.m. to 4:30 p.m.", text: "Toby said he was inside the Greenhouse taking care of his plants." });
    }
    if (state.talked.sophie) {
      timeline.push({ time: "4:15 p.m.", text: "Sophie walked past the Headmaster’s office, heard a frog sound, and smelled sweet mint." });
    }
    if (hasClue(state, "C5")) {
      timeline.push({ time: "4:00 p.m. to 4:30 p.m.", text: "Leon, Emma, Toby and Sophie had no lessons." });
    }
    if (hasClue(state, "C6")) {
      timeline.push({ time: "4:00 p.m. to 4:10 p.m.", text: "Leon’s practice note says broomstick practice." });
    }
    if (hasClue(state, "C4")) {
      timeline.push({ time: "2:00 p.m.", text: "The Magic Ledger says the greenhouse door was last opened at 2:00 p.m." });
      timeline.push({ time: "4:00 p.m. to 4:30 p.m.", text: "The Magic Ledger shows 0 entries and 0 exits at the greenhouse door." });
    }
    return { clues: clues, statements: statements, timeline: timeline };
  }

  function progress(state) {
    var people = Object.keys(PEOPLE).map(function (id) {
      return { id: id, name: PEOPLE[id].name, talked: !!state.talked[id] };
    });
    var clues = Object.keys(CLUES).map(function (id) {
      return { id: id, name: CLUES[id].name, found: hasClue(state, id) };
    });
    return { people: people, clues: clues, nudge: state.nudge || "" };
  }

  return {
    OPENING: OPENING,
    CLUES: CLUES,
    PEOPLE: PEOPLE,
    QUESTIONS: QUESTIONS,
    HINTS: HINTS,
    CONFESSION: CONFESSION,
    createCase: createCase,
    visibleQuestions: visibleQuestions,
    askedQuestions: askedQuestions,
    talk: talk,
    ask: ask,
    search: search,
    canTake: canTake,
    tryDoor: tryDoor,
    lookInside: lookInside,
    useHint: useHint,
    accuse: accuse,
    notebook: notebook,
    progress: progress,
    archiveOpen: archiveOpen,
    leonMainCount: leonMainCount,
    hasClue: hasClue
  };
});
