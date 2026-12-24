/* Captain Adventure — Explorer Banks & Deck Rotation Engine
   4th–6th grade Geography (32 unique) and History (32 unique) question banks
   with persistent non-repeating deck rotation and choice shuffling. */
(function (root) {
  "use strict";

  const DECK_KEY = "captain-adventure-deck-v1";
  const BANK_VER = 1;

  function makeQ(id, bank, category, prompt, choices, answer_index, explanation) {
    return Object.freeze({
      id,
      bank,
      category,
      prompt,
      choices: Object.freeze(choices.slice()),
      answer_index,
      explanation,
    });
  }

  const GEO_QUESTIONS = Object.freeze([
    makeQ("geo-01", "geography", "US Capitals", "What is the capital city of Texas?",
      ["Houston", "Austin", "Dallas", "San Antonio"], 1,
      "Austin became the capital of Texas in 1839, even though Houston and Dallas are larger cities."),
    makeQ("geo-02", "geography", "US Capitals", "Which city is the capital of New York State?",
      ["New York City", "Buffalo", "Albany", "Syracuse"], 2,
      "Albany sits along the Hudson River and has been New York's state capital since 1797."),
    makeQ("geo-03", "geography", "US Capitals", "What is the capital of California?",
      ["Los Angeles", "San Diego", "San Francisco", "Sacramento"], 3,
      "Sacramento is located in the Central Valley where the Sacramento and American rivers meet."),
    makeQ("geo-04", "geography", "US Capitals", "Which city serves as the capital of Colorado?",
      ["Denver", "Boulder", "Aspen", "Colorado Springs"], 0,
      "Denver is known as the Mile High City because it sits about one mile above sea level."),
    makeQ("geo-05", "geography", "US Capitals", "What is the capital of Illinois?",
      ["Chicago", "Springfield", "Peoria", "Rockford"], 1,
      "Springfield is in central Illinois and was the home of President Abraham Lincoln."),
    makeQ("geo-06", "geography", "US Capitals", "Which city is the capital of Florida?",
      ["Miami", "Orlando", "Tallahassee", "Tampa"], 2,
      "Tallahassee was chosen as Florida's capital because it sits between St. Augustine and Pensacola."),
    makeQ("geo-07", "geography", "US Regions", "Which U.S. region includes Maine, Vermont, Massachusetts, and Rhode Island?",
      ["Midwest", "Southeast", "Southwest", "New England"], 3,
      "New England is the northeasternmost corner of the United States and includes six states."),
    makeQ("geo-08", "geography", "US Regions", "States like Kansas, Iowa, Ohio, and Michigan belong to which U.S. region?",
      ["Midwest", "Pacific Coast", "Mountain West", "New England"], 0,
      "The Midwest is often called America's Heartland because of its wide farmland and Great Lakes."),
    makeQ("geo-09", "geography", "US Regions", "Which desert region state is famous for the Grand Canyon?",
      ["Nevada", "Arizona", "Oregon", "Montana"], 1,
      "The Grand Canyon was carved over millions of years by the Colorado River in northern Arizona."),
    makeQ("geo-10", "geography", "US Regions", "Which state is NOT part of the contiguous (lower 48) United States?",
      ["Maine", "Wyoming", "Alaska", "Idaho"], 2,
      "Alaska and Hawaii are the two U.S. states that do not touch any of the lower 48 states."),
    makeQ("geo-11", "geography", "Rivers & Ranges", "Which river is the longest in the United States, flowing from Montana into the Mississippi?",
      ["Colorado River", "Hudson River", "Rio Grande", "Missouri River"], 3,
      "The Missouri River stretches over 2,300 miles before joining the Mississippi near St. Louis."),
    makeQ("geo-12", "geography", "Rivers & Ranges", "Which major mountain range runs along the eastern side of the United States?",
      ["Appalachian Mountains", "Rocky Mountains", "Sierra Nevada", "Cascade Range"], 0,
      "The Appalachians stretch from Canada down to Alabama and are much older than the Rockies."),
    makeQ("geo-13", "geography", "Rivers & Ranges", "Which mountain range forms the Continental Divide in western North America?",
      ["Adirondacks", "Rocky Mountains", "Ozarks", "Blue Ridge"], 1,
      "Water falling west of the Continental Divide flows toward the Pacific Ocean; east flows toward the Atlantic."),
    makeQ("geo-14", "geography", "Rivers & Ranges", "Which river forms a natural border between Texas and Mexico?",
      ["Ohio River", "Snake River", "Rio Grande", "Columbia River"], 2,
      "The Rio Grande separates Texas from Mexico for more than 1,200 miles."),
    makeQ("geo-15", "geography", "Rivers & Ranges", "Where does the Mississippi River empty into a larger body of water?",
      ["Atlantic Ocean", "Lake Superior", "Pacific Ocean", "Gulf of Mexico"], 3,
      "The Mississippi ends in a wide delta in southern Louisiana that pours into the Gulf of Mexico."),
    makeQ("geo-16", "geography", "Great Lakes", "Which Great Lake is the largest by surface area?",
      ["Lake Superior", "Lake Michigan", "Lake Erie", "Lake Ontario"], 0,
      "Lake Superior is the largest freshwater lake in the world by surface area."),
    makeQ("geo-17", "geography", "Great Lakes", "Which Great Lake lies completely inside the United States?",
      ["Lake Huron", "Lake Michigan", "Lake Erie", "Lake Superior"], 1,
      "Lake Michigan is the only one of the five Great Lakes that does not border Canada."),
    makeQ("geo-18", "geography", "Great Lakes", "What easy memory word helps you remember all five Great Lakes?",
      ["PEACE", "RIVER", "HOMES", "COAST"], 2,
      "HOMES stands for Huron, Ontario, Michigan, Erie, and Superior."),
    makeQ("geo-19", "geography", "Great Lakes", "Which famous waterfall sits between Lake Erie and Lake Ontario?",
      ["Yosemite Falls", "Victoria Falls", "Angel Falls", "Niagara Falls"], 3,
      "Niagara Falls sits on the Niagara River, right on the border between New York and Ontario, Canada."),
    makeQ("geo-20", "geography", "Borders", "Which country shares the longest land border with the United States?",
      ["Canada", "Mexico", "Cuba", "Greenland"], 0,
      "The U.S.–Canada border is over 5,500 miles long, the longest land border between two countries."),
    makeQ("geo-21", "geography", "Borders", "Which state is the only one that touches four other states at a single point called Four Corners?",
      ["Nevada", "Colorado", "Texas", "Nebraska"], 1,
      "Colorado, Utah, Arizona, and New Mexico all meet at the famous Four Corners Monument."),
    makeQ("geo-22", "geography", "Borders", "Which ocean borders the East Coast of the United States?",
      ["Pacific Ocean", "Indian Ocean", "Atlantic Ocean", "Arctic Ocean"], 2,
      "The Atlantic Ocean lies between North America and Europe/Africa."),
    makeQ("geo-23", "geography", "Lat & Lon", "What is the imaginary line at 0° latitude that divides Earth into Northern and Southern Hemispheres?",
      ["Prime Meridian", "International Date Line", "Tropic of Cancer", "Equator"], 3,
      "The Equator circles Earth's middle, halfway between the North Pole and South Pole."),
    makeQ("geo-24", "geography", "Lat & Lon", "What is the imaginary line at 0° longitude that passes through Greenwich, England?",
      ["Prime Meridian", "Equator", "Arctic Circle", "Tropic of Capricorn"], 0,
      "Lines of longitude measure distance east or west from the Prime Meridian."),
    makeQ("geo-25", "geography", "Lat & Lon", "Which direction do lines of latitude run across a map or globe?",
      ["North to south", "East to west", "Diagonally", "In spirals"], 1,
      "Latitude lines are parallel rings running east to west, measuring how far north or south a place is."),
    makeQ("geo-26", "geography", "Continents & Oceans", "Which continent is the largest by both land area and population?",
      ["Africa", "North America", "Asia", "Europe"], 2,
      "Asia covers about 30% of Earth's land and is home to more than half of the world's people."),
    makeQ("geo-27", "geography", "Continents & Oceans", "Which ocean is the largest and deepest on Earth?",
      ["Atlantic Ocean", "Indian Ocean", "Arctic Ocean", "Pacific Ocean"], 3,
      "The Pacific Ocean is bigger than all of Earth's continents combined."),
    makeQ("geo-28", "geography", "Continents & Oceans", "Which continent lies directly south of Europe across the Mediterranean Sea?",
      ["Africa", "South America", "Australia", "Antarctica"], 0,
      "Africa is separated from Europe by the Mediterranean Sea."),
    makeQ("geo-29", "geography", "Continents & Oceans", "Which continent is a cold, icy landmass surrounding the South Pole?",
      ["Europe", "Antarctica", "Australia", "Asia"], 1,
      "Antarctica has no permanent countries and is mostly used for scientific research."),
    makeQ("geo-30", "geography", "Time Zones", "How many main time zones cover the contiguous (lower 48) United States?",
      ["Two", "Three", "Four", "Six"], 2,
      "The lower 48 states use Eastern, Central, Mountain, and Pacific time zones."),
    makeQ("geo-31", "geography", "Time Zones", "When it is 12:00 noon in New York (Eastern Time), what time is it in Los Angeles (Pacific Time)?",
      ["3:00 PM", "11:00 AM", "10:00 AM", "9:00 AM"], 3,
      "Pacific Time is three hours behind Eastern Time, so 12:00 noon in New York is 9:00 AM in Los Angeles."),
    makeQ("geo-32", "geography", "Maps & Compass", "On a standard map where north points up, which direction is directly to the right?",
      ["East", "West", "South", "Northwest"], 0,
      "A compass rose reads clockwise as North, East, South, West—you can remember 'Never Eat Soggy Waffles.'"),
  ]);

  const HIST_QUESTIONS = Object.freeze([
    makeQ("hist-01", "history", "Colonial Era", "How many original American colonies declared independence from Great Britain in 1776?",
      ["10", "13", "15", "20"], 1,
      "The 13 original colonies stretched along the Atlantic coast from New Hampshire to Georgia."),
    makeQ("hist-02", "history", "Colonial Era", "What famous 1773 protest saw colonists dump crates of British tea into Boston Harbor?",
      ["Boston Massacre", "Stamp Act March", "Boston Tea Party", "Tea Tariff Walk"], 2,
      "Colonists protested taxes they had no vote on during the Boston Tea Party."),
    makeQ("hist-03", "history", "Colonial Era", "What was the name of the ship that carried the Pilgrims to Plymouth in 1620?",
      ["Santa Maria", "Endeavour", "Victory", "Mayflower"], 3,
      "The Mayflower carried about 102 passengers across the Atlantic to what is now Massachusetts."),
    makeQ("hist-04", "history", "Revolutionary War", "Who led the Continental Army and later became the first U.S. President?",
      ["George Washington", "Benjamin Franklin", "Paul Revere", "Samuel Adams"], 0,
      "George Washington commanded American forces throughout the Revolutionary War."),
    makeQ("hist-05", "history", "Revolutionary War", "Who was the main writer of the Declaration of Independence?",
      ["George Washington", "Thomas Jefferson", "John Hancock", "Alexander Hamilton"], 1,
      "Thomas Jefferson drafted the Declaration in June 1776, and Congress adopted it on July 4."),
    makeQ("hist-06", "history", "Revolutionary War", "Which pair of Massachusetts towns saw the first battles of the Revolutionary War in April 1775?",
      ["Boston and Salem", "Yorktown and Jamestown", "Lexington and Concord", "Saratoga and Albany"], 2,
      "The opening shot at Lexington and Concord is remembered as 'the shot heard round the world.'"),
    makeQ("hist-07", "history", "Revolutionary War", "Which French ally helped General Washington trap British forces at Yorktown in 1781?",
      ["Spain", "Portugal", "Netherlands", "France"], 3,
      "French ships and soldiers joined the Americans at Yorktown, leading to the final British surrender."),
    makeQ("hist-08", "history", "Revolutionary War", "On what date did the Continental Congress adopt the Declaration of Independence?",
      ["July 4, 1776", "May 1, 1775", "September 17, 1787", "November 11, 1783"], 0,
      "Americans celebrate Independence Day every year on July 4."),
    makeQ("hist-09", "history", "Constitution", "What are the three branches of the U.S. federal government?",
      ["Local, State, and Federal", "Legislative, Executive, Judicial", "Senate, Courts, and Mayors", "Army, Navy, and Congress"], 1,
      "The three branches share power through checks and balances so no single branch grows too strong."),
    makeQ("hist-10", "history", "Constitution", "Which branch of government makes the nation's laws?",
      ["Executive branch", "Judicial branch", "Legislative branch", "Advisory cabinet"], 2,
      "Congress is made up of the Senate and the House of Representatives."),
    makeQ("hist-11", "history", "Constitution", "Which branch of government is led by the President and enforces the laws?",
      ["Judicial branch", "Legislative branch", "Supreme Court", "Executive branch"], 3,
      "The President leads the executive branch, along with the Vice President and Cabinet."),
    makeQ("hist-12", "history", "Constitution", "What are the first ten amendments to the U.S. Constitution called?",
      ["The Bill of Rights", "The Federalist Papers", "The Articles", "The Magna Carta"], 0,
      "The Bill of Rights protects freedoms like speech, religion, and the right to a fair trial."),
    makeQ("hist-13", "history", "Constitution", "Which city hosted the Constitutional Convention of 1787?",
      ["New York", "Philadelphia", "Boston", "Richmond"], 1,
      "Delegates met at Independence Hall in Philadelphia to write the U.S. Constitution."),
    makeQ("hist-14", "history", "Constitution", "Which court is the highest in the United States?",
      ["District Court", "Court of Appeals", "Supreme Court", "Federal Tax Court"], 2,
      "The Supreme Court is led by nine justices and decides whether laws follow the Constitution."),
    makeQ("hist-15", "history", "Westward Expansion", "Which 1803 land deal doubled the size of the United States?",
      ["Oregon Treaty", "Gadsden Purchase", "Alaska Purchase", "Louisiana Purchase"], 3,
      "President Thomas Jefferson bought the huge territory from France for 15 million dollars."),
    makeQ("hist-16", "history", "Westward Expansion", "Which Shoshone woman guided and helped interpret for the Lewis and Clark expedition?",
      ["Sacagawea", "Harriet Tubman", "Clara Barton", "Pocahontas"], 0,
      "Sacagawea traveled thousands of miles with the Corps of Discovery while carrying her baby son."),
    makeQ("hist-17", "history", "Westward Expansion", "What was the main goal of the Lewis and Clark expedition (1804–1806)?",
      ["Build a canal across Florida", "Map Louisiana to the Pacific", "Mine gold across California", "Sign a peace treaty in Spain"], 1,
      "They mapped rivers, studied plants and animals, and met many Native American nations along the way."),
    makeQ("hist-18", "history", "Westward Expansion", "What event drew hundreds of thousands of prospectors to California in 1849?",
      ["The Nevada Silver Boom", "The Oregon Fur Trade", "The California Gold Rush", "The Pacific Timber Rush"], 2,
      "People who rushed west in 1849 to search for gold were nicknamed 'forty-niners.'"),
    makeQ("hist-19", "history", "Transcontinental RR", "In which state was the Golden Spike driven in 1869 to complete the first Transcontinental Railroad?",
      ["California", "Nevada", "Nebraska", "Utah"], 3,
      "At Promontory Summit, Utah, the Union Pacific and Central Pacific railroads finally met."),
    makeQ("hist-20", "history", "Transcontinental RR", "How did the Transcontinental Railroad change travel across America?",
      ["Cut coast-to-coast trips to a week", "Replaced steamships on the Atlantic", "Only ran during the winter months", "Connected just two eastern cities"], 0,
      "Before 1869, crossing the country by wagon or ship could take four to six months."),
    makeQ("hist-21", "history", "Transcontinental RR", "Which two railroad companies raced to build the first Transcontinental Railroad?",
      ["Baltimore & Ohio and Erie lines", "Union Pacific and Central Pacific", "Santa Fe and Pennsylvania lines", "Northern and Southern Rail lines"], 1,
      "Union Pacific built west from Omaha while Central Pacific built east from Sacramento."),
    makeQ("hist-22", "history", "Inventors", "Which inventor is famous for developing a practical electric light bulb and the phonograph?",
      ["Nikola Tesla", "Samuel Morse", "Thomas Edison", "Henry Ford"], 2,
      "Thomas Edison and his Menlo Park team tested thousands of materials to make a long-lasting bulb."),
    makeQ("hist-23", "history", "Inventors", "Who patented the first practical telephone in 1876?",
      ["Guglielmo Marconi", "Eli Whitney", "Robert Fulton", "Alexander Graham Bell"], 3,
      "Bell's first famous phone call was to his assistant: 'Mr. Watson, come here, I want to see you.'"),
    makeQ("hist-24", "history", "Inventors", "Which two brothers made the first powered, controlled airplane flight in 1903?",
      ["Orville and Wilbur Wright", "Lewis and Clark", "James and John Adams", "Henry and Edsel Ford"], 0,
      "The Wright brothers flew near Kitty Hawk, North Carolina, where steady coastal winds helped lift their plane."),
    makeQ("hist-25", "history", "Inventors", "Who used moving assembly lines to make affordable cars like the Model T?",
      ["Andrew Carnegie", "Henry Ford", "Thomas Edison", "John D. Rockefeller"], 1,
      "Assembly lines sped up factory work so everyday families could buy automobiles."),
    makeQ("hist-26", "history", "Ellis Island", "From 1892 to 1954, Ellis Island in New York Harbor welcomed millions of what?",
      ["Western gold miners seeking land", "New England whaling ship crews", "Immigrants arriving in America", "Transcontinental rail builders"], 2,
      "About 12 million immigrants passed through Ellis Island to start new lives in the United States."),
    makeQ("hist-27", "history", "Ellis Island", "Which famous landmark stands near Ellis Island and greeted arriving ships in New York Harbor?",
      ["Golden Gate Bridge", "Lincoln Memorial", "Mount Rushmore", "Statue of Liberty"], 3,
      "The Statue of Liberty was a gift from France in 1886 and became a symbol of hope and freedom."),
    makeQ("hist-28", "history", "Landmarks", "Where can you see the giant carved faces of four U.S. presidents in South Dakota?",
      ["Mount Rushmore", "Stone Mountain", "Devil's Tower", "Grand Teton"], 0,
      "Mount Rushmore shows George Washington, Thomas Jefferson, Theodore Roosevelt, and Abraham Lincoln."),
    makeQ("hist-29", "history", "Landmarks", "What famous cracked bell in Philadelphia became a symbol of American freedom?",
      ["Big Ben", "The Liberty Bell", "The Freedom Chime", "The Union Bell"], 1,
      "The Liberty Bell hangs near Independence Hall and bears a quote about proclaiming liberty."),
    makeQ("hist-30", "history", "Landmarks", "Which tall white marble monument in Washington, D.C. honors America's first president?",
      ["Lincoln Memorial", "Jefferson Memorial", "Washington Monument", "Capitol Dome"], 2,
      "The Washington Monument is an obelisk standing 555 feet tall on the National Mall."),
    makeQ("hist-31", "history", "Landmarks", "Which bridge painted 'International Orange' connects San Francisco to Marin County?",
      ["Brooklyn Bridge", "George Washington Bridge", "London Bridge", "Golden Gate Bridge"], 3,
      "Opened in 1937, the Golden Gate Bridge spans the windy entrance to San Francisco Bay."),
    makeQ("hist-32", "history", "Industrial Age", "Who wrote the Gettysburg Address during the Civil War in 1863?",
      ["Abraham Lincoln", "Ulysses S. Grant", "George Washington", "Theodore Roosevelt"], 0,
      "President Lincoln's short speech honored fallen soldiers and called for a 'new birth of freedom.'"),
  ]);

  const BANKS = Object.freeze({
    geography: GEO_QUESTIONS,
    history: HIST_QUESTIONS,
  });

  function emptyDeckState() {
    return {
      ver: BANK_VER,
      banks: {
        geography: { seenIds: [], visits: 0, cycles: 0, completedSets: 0, totalCoins: 0 },
        history: { seenIds: [], visits: 0, cycles: 0, completedSets: 0, totalCoins: 0 },
      },
    };
  }

  function normalizeBankState(raw) {
    const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const seenIds = Array.isArray(src.seenIds)
      ? src.seenIds.filter((id) => typeof id === "string")
      : [];
    const visits = Number.isFinite(Number(src.visits)) && Number(src.visits) >= 0 ? Math.floor(Number(src.visits)) : 0;
    const cycles = Number.isFinite(Number(src.cycles)) && Number(src.cycles) >= 0 ? Math.floor(Number(src.cycles)) : 0;
    const completedSets = Number.isFinite(Number(src.completedSets)) && Number(src.completedSets) >= 0 ? Math.floor(Number(src.completedSets)) : 0;
    const totalCoins = Number.isFinite(Number(src.totalCoins)) && Number(src.totalCoins) >= 0 ? Math.floor(Number(src.totalCoins)) : 0;
    return { seenIds, visits, cycles, completedSets, totalCoins };
  }

  function normalizeDeckState(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyDeckState();
    const banks = raw.banks && typeof raw.banks === "object" && !Array.isArray(raw.banks) ? raw.banks : {};
    return {
      ver: BANK_VER,
      banks: {
        geography: normalizeBankState(banks.geography),
        history: normalizeBankState(banks.history),
      },
    };
  }

  function getDefaultStorage() {
    if (typeof root !== "undefined" && root && root.localStorage) return root.localStorage;
    if (typeof localStorage !== "undefined") return localStorage;
    return null;
  }

  function shuffleArray(arr, rng) {
    const copy = arr.slice();
    const rand = typeof rng === "function" ? rng : Math.random;
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function shuffleChoices(question, rng) {
    if (!question || !Array.isArray(question.choices) || question.choices.length !== 4) {
      throw new Error("Invalid question passed to shuffleChoices: expected 4 choices.");
    }
    const perm = shuffleArray([0, 1, 2, 3], rng);
    const choices = perm.map((idx) => question.choices[idx]);
    const answer_index = perm.indexOf(question.answer_index);
    if (answer_index < 0) {
      throw new Error("Invalid answer_index on question " + question.id);
    }
    return { choices, answer_index, perm };
  }

  function createDeckEngine(storage) {
    const store = storage || getDefaultStorage();

    function load() {
      if (!store || typeof store.getItem !== "function") return emptyDeckState();
      let rawText = null;
      try {
        rawText = store.getItem(DECK_KEY);
      } catch (err) {
        console.warn("[ExplorerBanks] Unable to read deck state from storage:", err);
        return emptyDeckState();
      }
      if (!rawText) return emptyDeckState();
      try {
        return normalizeDeckState(JSON.parse(rawText));
      } catch (err) {
        console.warn("[ExplorerBanks] Corrupt deck JSON in storage; resetting deck:", err);
        return emptyDeckState();
      }
    }

    function save(state) {
      if (!store || typeof store.setItem !== "function") return false;
      try {
        store.setItem(DECK_KEY, JSON.stringify(state));
        return true;
      } catch (err) {
        console.warn("[ExplorerBanks] Unable to save deck state to storage:", err);
        return false;
      }
    }

    function drawRound(bankId, count, rng) {
      const bank = BANKS[bankId];
      if (!bank) throw new Error("Unknown explorer question bank: " + bankId);
      const n = Math.max(1, Math.min(bank.length, Math.floor(Number(count) || 5)));
      const state = load();
      const bState = state.banks[bankId];
      const validIds = new Set(bank.map((q) => q.id));
      let seenSet = new Set(bState.seenIds.filter((id) => validIds.has(id)));
      let unseen = bank.filter((q) => !seenSet.has(q.id));
      const picked = [];
      let recycled = false;

      if (unseen.length > 0) {
        const take = shuffleArray(unseen, rng).slice(0, n);
        for (let i = 0; i < take.length; i++) picked.push(take[i]);
      }

      if (picked.length < n) {
        recycled = true;
        bState.cycles += 1;
        seenSet = new Set();
        const pickedIds = new Set(picked.map((q) => q.id));
        const refill = shuffleArray(bank.filter((q) => !pickedIds.has(q.id)), rng);
        for (let i = 0; i < refill.length && picked.length < n; i++) {
          picked.push(refill[i]);
        }
      }

      for (let i = 0; i < picked.length; i++) seenSet.add(picked[i].id);
      bState.seenIds = Array.from(seenSet);
      bState.visits += 1;
      save(state);

      return {
        bankId,
        visit: bState.visits,
        cycle: bState.cycles,
        recycled,
        seenCount: bState.seenIds.length,
        totalCount: bank.length,
        remainingUnseen: Math.max(0, bank.length - bState.seenIds.length),
        questions: picked,
      };
    }

    function drawMixedRound(count, rng) {
      const total = Math.max(2, Math.floor(Number(count) || 6));
      const geoCount = Math.ceil(total / 2);
      const histCount = Math.floor(total / 2);
      const geo = drawRound("geography", geoCount, rng);
      const hist = drawRound("history", histCount, rng);
      const questions = shuffleArray(geo.questions.concat(hist.questions), rng);
      return {
        bankId: "mixed",
        questions,
        geoMeta: geo,
        histMeta: hist,
      };
    }

    function recordCompletion(bankId, coinsEarned) {
      const state = load();
      const bState = state.banks[bankId];
      if (!bState) return null;
      const coins = Number.isFinite(Number(coinsEarned)) && Number(coinsEarned) > 0 ? Math.floor(Number(coinsEarned)) : 0;
      bState.completedSets += 1;
      bState.totalCoins += coins;
      save(state);
      return Object.assign({}, bState);
    }

    function getStatus(bankId) {
      const bank = BANKS[bankId];
      if (!bank) return null;
      const state = load();
      const bState = state.banks[bankId];
      const validIds = new Set(bank.map((q) => q.id));
      const seenCount = bState.seenIds.filter((id) => validIds.has(id)).length;
      return {
        bankId,
        totalCount: bank.length,
        seenCount,
        remainingUnseen: Math.max(0, bank.length - seenCount),
        visits: bState.visits,
        cycles: bState.cycles,
        completedSets: bState.completedSets,
        totalCoins: bState.totalCoins,
      };
    }

    function reset() {
      const fresh = emptyDeckState();
      save(fresh);
      return fresh;
    }

    return {
      DECK_KEY,
      load,
      save,
      drawRound,
      drawMixedRound,
      recordCompletion,
      getStatus,
      reset,
    };
  }

  const defaultEngine = createDeckEngine();

  const api = Object.freeze({
    DECK_KEY,
    BANKS,
    GEO_QUESTIONS,
    HIST_QUESTIONS,
    shuffleArray,
    shuffleChoices,
    createDeckEngine,
    drawRound: defaultEngine.drawRound,
    drawMixedRound: defaultEngine.drawMixedRound,
    recordCompletion: defaultEngine.recordCompletion,
    getStatus: defaultEngine.getStatus,
    reset: defaultEngine.reset,
  });

  if (root) root.ExplorerBanks = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
