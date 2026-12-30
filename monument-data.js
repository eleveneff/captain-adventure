/* Static monument metadata, quiz/passage copy, battle map coordinates,
   and shared geometry constants (pure-move extract from monuments.js; JOH-37). */
(function () {
  const IX = 9200;
  const IZ = 9200;
  const DECK_Y = 58;
  const PAY_PERFECT = 20;
  const PAY_RETRY = 10;
  const STAMPS_FOR_BOAT = 4;
  const BOAT_ID = "constitution";

  const PASSAGE = [
    "The Washington Monument is a tall stone tower on the National Mall in Washington, D.C. It honors George Washington. He led the Continental Army in the Revolutionary War, and he was the first president. Workers finished the tower in 1884. It stands about 555 feet tall. From the outside it is an obelisk: a four-sided pillar that narrows to a point.",
    "The Revolutionary War was the fight that separated the thirteen colonies from Great Britain. In April 1775, the first shots were fired at Lexington and Concord, two towns in Massachusetts. In June 1775, the armies fought at Bunker Hill, near Boston. The colonists left the hill, but they showed they would stand their ground. On July 4, 1776, Congress approved the Declaration of Independence. The document said the colonies were free states. The war did not end on that day.",
    "Washington kept the army together through hard winters. In December 1776 he led a surprise crossing of the icy Delaware River, and his soldiers won a battle at Trenton. In 1777 the Americans won at Saratoga, in New York. That victory helped persuade France to join the war. The last great battle was at Yorktown, Virginia, in 1781. American and French troops trapped a British army there. People were wounded and killed in these battles. This room names the places and the years. It does not show the fighting.",
    "A wide table in the map room lights up those five places. The map's scale is printed in the corner: 1 inch stands for 100 miles. The line from Saratoga to Yorktown measures 3 inches. The guide asks you to turn that scale into miles, and to keep the years in order: 1775, then 1776, then 1777, then 1781. The stone monument came later, in 1884, so visitors would remember the general.",
    "When the questions are finished, a bell in the hall rings once. The ring means the lesson is complete. It does not add coins. An elevator then goes to a high deck. The windows show a picture saved before you came inside."
  ].join(" ");

  const QUESTIONS = [
    {
      fact: "The passage is about George Washington, the Revolutionary War, and the monument raised for him.",
      question: "What is this passage mostly about?",
      choices: [
        "George Washington, the Revolutionary War, and the monument raised for him",
        "How to sail a tall ship across the ocean",
        "The rules of a baseball game",
        "A gold mine in California"
      ],
      answer: 0,
      explanation: "The passage tells Washington's part in the Revolutionary War and why the monument honors him."
    },
    {
      fact: "On the map, 1 inch stands for 100 miles, and the line from Saratoga to Yorktown is 3 inches. 3 × 100 = 300.",
      question: "The map uses 1 inch for 100 miles. The line from Saratoga to Yorktown is 3 inches. How many miles is that line?",
      choices: ["300 miles", "30 miles", "103 miles", "1,000 miles"],
      answer: 0,
      explanation: "Three inches times 100 miles per inch is 300 miles."
    },
    {
      fact: "In this passage, an obelisk is a four-sided pillar that narrows to a point.",
      question: "In this passage, what is an obelisk?",
      choices: [
        "A four-sided pillar that narrows to a point",
        "A kind of coin",
        "A sailing ship",
        "A battle on a hill"
      ],
      answer: 0,
      explanation: "The passage says an obelisk is a four-sided pillar that narrows to a point."
    }
  ];

  const BATTLES = [
    { name: "Lexington and Concord", year: "1775", x: 0.58, y: 0.18 },
    { name: "Bunker Hill", year: "1775", x: 0.30, y: 0.30 },
    { name: "Saratoga", year: "1777", x: 0.62, y: 0.42 },
    { name: "Trenton", year: "1776", x: 0.28, y: 0.58 },
    { name: "Yorktown", year: "1781", x: 0.50, y: 0.80 }
  ];

  QUESTIONS.forEach((q) => {
    if (Array.isArray(q.choices)) Object.freeze(q.choices);
    Object.freeze(q);
  });
  Object.freeze(QUESTIONS);
  const PRACTICE_DISTRACTORS = [
    [
      "The passage mainly describes the monument's opening in 1884 as the start of the Revolutionary War.",
      "The passage mainly describes how the Declaration of Independence ended the Revolutionary War in 1776.",
      "The passage mainly describes how French sailors carried Washington's army across the Delaware River.",
    ],
    [
      "Three inches times 10 miles per inch is 30 miles.",
      "Three inches plus 100 miles per inch is 103 miles.",
      "The distance is 555 miles, like the tower's height.",
    ],
    [
      "The passage says an obelisk is a four-sided flat roof above a river crossing.",
      "The passage says an obelisk is a tall brick arch that marks historic Bunker Hill.",
      "The passage says an obelisk is a round stone bell tower finished after Yorktown.",
    ],
  ];

  BATTLES.forEach((b) => Object.freeze(b));
  Object.freeze(BATTLES);
  PRACTICE_DISTRACTORS.forEach((list) => Object.freeze(list));
  Object.freeze(PRACTICE_DISTRACTORS);

  window.MonumentData = Object.freeze({
    IX,
    IZ,
    DECK_Y,
    PAY_PERFECT,
    PAY_RETRY,
    STAMPS_FOR_BOAT,
    BOAT_ID,
    PASSAGE,
    QUESTIONS,
    BATTLES,
    PRACTICE_DISTRACTORS
  });
})();
