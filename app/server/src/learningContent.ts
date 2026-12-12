/**
 * Version of the assessed curriculum. Increase it whenever lessons or questions change:
 * progress is stored per version, so learners re-qualify on the new material.
 */
export const LEARNING_VERSION = 1;

/** The five lessons: [title, explanation, example, prompt, choices, index of the correct choice]. */
export const lessons = [
  ['Mental health literacy', 'Take changes seriously without guessing what caused them.', 'A groupmate stops joining meetings. Ask how they are doing in private.', 'What can you say?', ['I noticed you missed the meetings. How are you doing?', 'I know what condition you have.'], 0],
  ['Active listening', 'Reflect what you heard before asking questions or offering ideas.', 'A friend says their workload feels impossible. Reflect what feels hard.', 'Which reply shows you listened?', ['Everyone has work to do.', 'It sounds like there is a lot on your plate.'], 1],
  ['Empathy without judgement', 'Acknowledge feelings and ask before giving advice.', 'A friend is upset after an exam. Ask what kind of support would help.', 'What could you offer?', ['Would you like me to listen or help think through options?', 'Here is exactly what you need to do.'], 0],
  ['Respecting boundaries', 'Ask whether someone wants to talk. Give them space when they ask for it.', 'Your friend tells you they are not ready to talk.', 'How should you respond?', ['Keep asking until they tell you.', 'Respect their decision and offer to check in later.'], 1],
  ['Connecting someone to support', 'Listen calmly, ask what help they want and offer to find appropriate professional support together.', 'A friend asks for more help than you can offer. Use Find Support to explore options with them.', 'What is an appropriate next step?', ['Take sole responsibility for helping them.', 'Ask whether they would like help finding a support service.'], 1],
] as const;

// Public prompts and options. The answer key is omitted from the API response.
/** Assessment questions: [prompt, choices, index of the correct choice]. Pass mark is 80%. */
export const assessment = [
  ['A classmate has gone quiet lately. What is a good first step?', ['Check in privately and describe what you noticed.', 'Tell the classmate why you think they have changed.'], 0],
  ['A friend says they feel left out. What shows you heard them?', ['You should join a different group.', 'It sounds like being excluded was painful.'], 1],
  ['A friend vents about a bad week. When should you offer advice?', ['After checking whether they want ideas.', 'As soon as you think of a solution.'], 0],
  ['Someone says they would rather be alone for now. What do you do?', ['Ask them to explain before leaving.', 'Respect their choice and let them know you are available.'], 1],
  ['A friend wants support beyond what you can offer. What can you do?', ['Suggest exploring professional support together, with their permission.', 'Promise to resolve the problem yourself.'], 0],
] as const;

/** Rules the learner agrees to when submitting the assessment. */
export const safetyAgreement = [
  'Use fictional names and situations in practice. Keep real personal details private.',
  'Respect your partner’s boundaries. Either person can end practice at any time.',
  'Use Find Support if you need help beyond practice. For a safeguarding concern, use Report and avoid adding identifying details.',
];
/** Optional before- and after-practice self-checks, in the same shape as assessment questions. */
export const measurementForms = {
  before: [
    ['A teammate has missed two meetings. Where should you check in?', ['Privately, when they have time.', 'In the group chat.'], 0],
    ['A friend says the workload is exhausting. Which reply reflects what you heard?', ['It sounds like the workload has been wearing you down.', 'You need a better schedule.'], 0],
    ['Someone says they felt excluded. What comes first?', ['Explain why the others probably did it.', 'Acknowledge how it felt and let them lead.'], 1],
    ['Your friend says they need some space. How do you respond?', ['Give them space and say they can reach out later.', 'Ask for their reasons before leaving.'], 0],
    ['Before offering advice, what can you ask?', ['Why haven’t you fixed it yet?', 'Would you prefer that I listen or help think through options?'], 1],
    ['A classmate asks where to find professional help. What can you offer?', ['Look through the support directory together if they want.', 'Tell them to rely on you for all their support.'], 0],
  ],
  after: [
    ['A friend seems withdrawn after class. How could you start?', ['Ask them about it in front of the class.', 'Ask in private whether they want to talk.'], 1],
    ['A classmate is worried about a result. What reflects what they said?', ['Waiting to find out sounds stressful.', 'I’m sure you passed.'], 0],
    ['A teammate describes being left out of a meal. What is a helpful first response?', ['Tell them it was probably an accident.', 'Say that sounds hurtful and let them tell you more if they want.'], 1],
    ['Someone says they would rather talk tomorrow. What is a respectful next step?', ['Accept that and let them choose when to reach out.', 'Keep asking because you need to know what happened.'], 0],
    ['A friend is venting after a difficult day. What could you say before suggesting solutions?', ['Here’s what you need to do.', 'Would it help to talk it through, or would ideas be useful?'], 1],
    ['Someone wants help beyond what you can give. How can you respond?', ['Offer to help them find a suitable service if they want.', 'Promise you can handle the whole situation.'], 0],
  ],
} as const;
