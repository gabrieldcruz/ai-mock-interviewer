import { useState, useEffect, useRef, useCallback } from 'react'
import { useResume } from '../lib/useResume'
import { fetchJobDescriptionFromUrl, generateQuestions } from '../lib/generateQuestions'
import { generateFeedback } from '../lib/generateFeedback'
import { speakWithElevenLabs, stopSpeaking } from '../lib/elevenlabs'

function getQuestionText(entry) {
  if (!entry) return ''
  return typeof entry === 'string' ? entry : entry.question || ''
}

const QUESTION_STOP_WORDS = new Set([
  'a', 'an', 'and', 'about', 'are', 'best', 'can', 'could', 'describe', 'did', 'do', 'for',
  'from', 'how', 'in', 'into', 'is', 'me', 'of', 'on', 'or', 'role', 'tell', 'that', 'the',
  'this', 'through', 'time', 'to', 'what', 'when', 'where', 'which', 'why', 'with', 'would',
  'you', 'your',
])

const INTERVIEW_DURATION_OPTIONS = [5, 10, 12]

const UNCERTAIN_ANSWER_RE = /\b(i don't know|i do not know|not sure|i'?m confused|confused|no idea|not really|as i said before|like i said|yeah i don't know)\b/i
const VERY_SHORT_ANSWER_RE = /^\s*(?:uh|um|hmm|yeah|no|maybe|idk)\s*$/i

function normalizeQuestionTokens(question) {
  return (question || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(token => token && !QUESTION_STOP_WORDS.has(token))
}

function getQuestionSimilarity(a, b) {
  const aTokens = new Set(normalizeQuestionTokens(a))
  const bTokens = new Set(normalizeQuestionTokens(b))

  if (!aTokens.size || !bTokens.size) {
    return a.trim().toLowerCase() === b.trim().toLowerCase() ? 1 : 0
  }

  let overlap = 0
  aTokens.forEach((token) => {
    if (bTokens.has(token)) overlap += 1
  })

  return overlap / Math.max(aTokens.size, bTokens.size)
}

function detectFocusCategory(focusArea) {
  const lower = (focusArea || '').toLowerCase()

  if (/(motivat|interest|why)/.test(lower)) return 'motivation'
  if (/(experience|background|fit)/.test(lower)) return 'experience'
  if (/(technical|system|architecture|ml|machine learning|debug|learning)/.test(lower)) return 'technical'
  if (/(team|stakeholder|collabor|conflict)/.test(lower)) return 'collaboration'
  if (/(priorit|deadline)/.test(lower)) return 'prioritization'
  if (/(growth|feedback|improve)/.test(lower)) return 'growth'
  if (/(impact|result|metric)/.test(lower)) return 'impact'
  if (/(ambigu|tradeoff)/.test(lower)) return 'ambiguity'

  return ''
}

function detectQuestionCategory(question, focusArea = '') {
  const focusCategory = detectFocusCategory(focusArea)
  if (focusCategory) return focusCategory

  const lower = (question || '').toLowerCase()

  if (/(interested|interest|why now|why this|motivat|drew you|draws you|appeal)/.test(lower)) return 'motivation'
  if (/(experience|background|prepare|fit)/.test(lower)) return 'experience'
  if (/(technical|system|tool|learn|architecture|debug)/.test(lower)) return 'technical'
  if (/(team|stakeholder|collabor|conflict|disagree)/.test(lower)) return 'collaboration'
  if (/(priorit|deadline|multiple tasks|competing)/.test(lower)) return 'prioritization'
  if (/(feedback|grow|improve|weakness|stretch)/.test(lower)) return 'growth'
  if (/(metric|impact|measure|result)/.test(lower)) return 'impact'
  if (/(ambigu|tradeoff|uncertain)/.test(lower)) return 'ambiguity'

  return 'general'
}

function isSimilarQuestion(a, b) {
  const similarity = getQuestionSimilarity(a, b)
  if (similarity >= 0.32) return true

  const aStem = normalizeQuestionTokens(a).slice(0, 4).join(' ')
  const bStem = normalizeQuestionTokens(b).slice(0, 4).join(' ')
  return Boolean(aStem && bStem && aStem === bStem)
}

function extractCleanEvidenceLabel(evidence) {
  const clean = (evidence || '')
    .replace(/\s+/g, ' ')
    .replace(/\s*:\s*.*/, '')
    .replace(/\s+using\s+.+$/i, '')
    .trim()

  return clean.length > 70 ? `${clean.slice(0, 67).trim()}...` : clean
}

function buildSimplifiedFallbackQuestion(lastQuestion, roleTitle = 'this role') {
  const category = detectQuestionCategory(lastQuestion)

  switch (category) {
    case 'motivation':
      return {
        question: `Let's make that simpler. Why does ${roleTitle} appeal to you more than a typical software internship?`,
        focusArea: 'Role Motivation',
        category,
      }
    case 'experience':
      return {
        question: "Let's simplify that. Pick one internship, project, or class experience and tell me exactly what you owned.",
        focusArea: 'Relevant Experience',
        category,
      }
    case 'technical':
      return {
        question: "Let's make that more concrete. What is one technical tool or system you had to learn recently, and what did you do to get good at it?",
        focusArea: 'Technical Learning',
        category,
      }
    case 'collaboration':
      return {
        question: "Let's simplify it. Tell me about one disagreement on a team and what you personally did to move the work forward.",
        focusArea: 'Collaboration',
        category,
      }
    case 'prioritization':
      return {
        question: 'When two tasks both feel urgent, what is the first thing you do to decide what comes first?',
        focusArea: 'Prioritization',
        category,
      }
    case 'growth':
      return {
        question: 'What is one piece of feedback you received that actually changed how you work?',
        focusArea: 'Growth',
        category,
      }
    case 'impact':
      return {
        question: 'What result, metric, or outcome would tell you your work was successful?',
        focusArea: 'Impact',
        category,
      }
    case 'ambiguity':
      return {
        question: 'Tell me about a time requirements were unclear. What was your first step to create clarity?',
        focusArea: 'Ambiguity',
        category,
      }
    default:
      return {
        question: `Let's make that simpler. What is one concrete example from your background that shows you could succeed in ${roleTitle}?`,
        focusArea: 'Relevant Experience',
        category: 'experience',
      }
  }
}

function buildFallbackQuestionPool(plan) {
  const roleTitle = plan?.roleTitle || 'this role'
  const focusAreas = Array.isArray(plan?.focusAreas) ? plan.focusAreas : []
  const openingQuestions = Array.isArray(plan?.openingQuestions) ? plan.openingQuestions : []

  const pool = openingQuestions.map((entry) => ({
    question: getQuestionText(entry),
    focusArea: entry?.focusArea || '',
    category: detectQuestionCategory(getQuestionText(entry), entry?.focusArea || ''),
  }))

  const genericPool = [
    {
      question: `What specifically about ${roleTitle} interests you most, and why now?`,
      focusArea: 'Role Motivation',
      category: 'motivation',
    },
    {
      question: 'Which experience from your background best matches the core responsibilities of this role, and what did you personally own?',
      focusArea: 'Relevant Experience',
      category: 'experience',
    },
    {
      question: 'Tell me about a technical concept, tool, or system you had to learn quickly and how you became effective with it.',
      focusArea: 'Technical Learning',
      category: 'technical',
    },
    {
      question: 'Describe a time you had to collaborate with teammates or stakeholders who disagreed on the right approach.',
      focusArea: 'Collaboration',
      category: 'collaboration',
    },
    {
      question: 'How do you prioritize when multiple deadlines or tasks compete for your attention?',
      focusArea: 'Prioritization',
      category: 'prioritization',
    },
    {
      question: 'Tell me about a piece of constructive feedback you received and what changed afterward.',
      focusArea: 'Growth',
      category: 'growth',
    },
    {
      question: 'How do you usually measure whether your work actually made an impact?',
      focusArea: 'Impact',
      category: 'impact',
    },
    {
      question: 'Describe a time you were given an ambiguous problem and how you created structure around it.',
      focusArea: 'Ambiguity',
      category: 'ambiguity',
    },
  ]

  focusAreas.forEach((area) => {
    const title = area?.title || 'Relevant Area'
    const evidence = extractCleanEvidenceLabel(area?.resumeEvidence || 'your background')
    pool.push({
      question: evidence
        ? `Let's talk about ${title.toLowerCase()}. Which part of your ${evidence} experience best prepared you for that area?`
        : `Let's talk about ${title.toLowerCase()}. What experience best prepared you for that part of the role?`,
      focusArea: title,
      category: detectQuestionCategory('', title),
    })
  })

  return [...pool, ...genericPool].filter(entry => entry.question)
}

function pickFallbackQuestion(plan, askedQuestions, answerText, lastQuestion) {
  const roleTitle = plan?.roleTitle || 'this role'
  const normalizedAnswer = (answerText || '').trim()
  const shouldRephrase =
    VERY_SHORT_ANSWER_RE.test(normalizedAnswer)
    || UNCERTAIN_ANSWER_RE.test(normalizedAnswer)
    || normalizedAnswer.split(/\s+/).filter(Boolean).length < 10

  if (shouldRephrase && lastQuestion) {
    const rephrase = buildSimplifiedFallbackQuestion(lastQuestion, roleTitle)
    if (!askedQuestions.some(prev => isSimilarQuestion(prev, rephrase.question))) {
      return rephrase
    }
  }

  const pool = buildFallbackQuestionPool(plan)
  const asked = (askedQuestions || []).filter(Boolean)
  const usedCategories = new Set(asked.map(question => detectQuestionCategory(question)))

  const unseenDifferentCategory = pool.find((entry) => (
    !asked.some(prev => isSimilarQuestion(prev, entry.question))
    && !usedCategories.has(entry.category)
  ))
  if (unseenDifferentCategory) return unseenDifferentCategory

  const unseenQuestion = pool.find((entry) => !asked.some(prev => isSimilarQuestion(prev, entry.question)))
  if (unseenQuestion) return unseenQuestion

  return {
    question: 'What part of this role would stretch you the most, and how would you work to get up to speed quickly?',
    focusArea: 'Growth',
    category: 'growth',
  }
}

function clampScore(value, min, max, fallback) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, Math.round(numeric)))
}

function getWordCount(text) {
  return (text || '').trim().split(/\s+/).filter(Boolean).length
}

function hasQuantifiedDetail(text) {
  return /\b\d+(?:\.\d+)?%?\b/.test(text || '')
}

function buildLocalQuestionFeedback(question, answer, index) {
  const safeQuestion = question || `Question ${index + 1}`
  const safeAnswer = (answer || '').trim()
  const wordCount = getWordCount(safeAnswer)
  const uncertain = UNCERTAIN_ANSWER_RE.test(safeAnswer) || VERY_SHORT_ANSWER_RE.test(safeAnswer)
  const quantified = hasQuantifiedDetail(safeAnswer)

  let score = 2
  if (safeAnswer) score = 4
  if (wordCount >= 20) score = 6
  if (wordCount >= 45) score = 7
  if (wordCount >= 80) score = 8
  if (quantified) score += 1
  if (uncertain) score -= 2
  score = clampScore(score, 1, 10, 5)

  const whatWentWell = !safeAnswer
    ? 'The question was captured so you can review it before the next round.'
    : quantified
      ? 'You included concrete detail and at least one measurable signal, which makes the answer more credible.'
      : wordCount >= 35
        ? 'You gave enough context to show your thinking instead of answering in only one sentence.'
        : 'You addressed the prompt directly and kept the answer focused.'

  const whatWentWrong = !safeAnswer
    ? 'No spoken answer was captured for this question, so Bryant could not evaluate your response depth.'
    : uncertain
      ? 'The answer sounded hesitant, which weakens confidence even when your underlying experience may fit.'
      : !quantified
        ? 'The answer would be stronger with a specific outcome, metric, or clearer ownership statement.'
        : wordCount < 25
          ? 'The answer likely ended before you fully explained the action you took and the result you created.'
          : 'The structure can still be sharper so your strongest point lands faster.'

  const improvementTip = !safeAnswer
    ? 'Practice a 30-60 second version of your answer so you can respond even if you feel put on the spot.'
    : 'Use a quick STAR flow: set the context, name the task, explain your actions, and close with a result tied to the role.'

  const betterAnswer = !safeAnswer
    ? 'Start with the situation, state what you personally owned, and finish with the impact or lesson learned.'
    : quantified
      ? 'Keep the same example, but make your ownership the first sentence and end with why that result matters for this role.'
      : 'Keep the same example, but add one clear metric, stakeholder result, or concrete outcome to show real impact.'

  return {
    question: safeQuestion,
    score,
    whatWentWell,
    whatWentWrong,
    improvementTip,
    betterAnswer,
  }
}

function buildFallbackFeedback(questions, answers, plan, resumeName = '') {
  const safeQuestions = Array.isArray(questions) ? questions : []
  const safeAnswers = Array.isArray(answers) ? answers : []
  const questionFeedback = safeQuestions.map((question, index) => (
    buildLocalQuestionFeedback(question, safeAnswers[index], index)
  ))

  const answeredCount = safeAnswers.filter(answer => (answer || '').trim()).length
  const quantifiedCount = safeAnswers.filter(hasQuantifiedDetail).length
  const uncertainCount = safeAnswers.filter(answer => UNCERTAIN_ANSWER_RE.test(answer || '')).length
  const averageWords = answeredCount
    ? Math.round(safeAnswers.reduce((sum, answer) => sum + getWordCount(answer), 0) / answeredCount)
    : 0
  const averageQuestionScore = questionFeedback.length
    ? Math.round(questionFeedback.reduce((sum, entry) => sum + entry.score, 0) / questionFeedback.length)
    : 4
  const contentScore = clampScore(
    35 + averageQuestionScore * 6 + quantifiedCount * 5,
    1,
    100,
    55,
  )
  const communicationScore = clampScore(
    40 + Math.min(averageWords, 90) / 2 - uncertainCount * 8,
    1,
    100,
    55,
  )
  const confidenceScore = clampScore(
    42 + averageQuestionScore * 5 - uncertainCount * 10,
    1,
    100,
    55,
  )
  const overallScore = clampScore(
    Math.round((contentScore + communicationScore + confidenceScore) / 3),
    1,
    100,
    55,
  )

  const roleLabel = plan?.roleTitle || 'the target role'
  const companyLabel = plan?.companyName ? ` at ${plan.companyName}` : ''
  const namePrefix = resumeName ? `${resumeName}, ` : ''

  const strengths = [
    answeredCount > 0
      ? `${namePrefix}you completed ${answeredCount} response${answeredCount === 1 ? '' : 's'}, which gives you a real base of interview material to improve from.`
      : `${namePrefix}the interview captured the questions cleanly, so you have a clear practice outline for the next round.`,
    quantifiedCount > 0
      ? `You used measurable detail in ${quantifiedCount} answer${quantifiedCount === 1 ? '' : 's'}, which helps Bryant connect your experience to business impact.`
      : `Your examples appear relevant to ${roleLabel}${companyLabel}, even though they still need stronger metrics and outcomes.`,
    averageWords >= 35
      ? 'Several answers had enough detail to show your thought process instead of sounding overly brief.'
      : 'Your answers stayed concise, which is a good base once you layer in more specifics and outcomes.',
  ]

  const improvements = [
    quantifiedCount === 0
      ? 'Add metrics, outcomes, or scale to more answers so your impact is easier to trust.'
      : 'Keep adding metrics, but make your personal ownership clearer in the first sentence of each answer.',
    uncertainCount > 0
      ? 'Reduce hesitant phrasing like “I’m not sure” so your delivery sounds more confident.'
      : 'Make the opening of each answer more decisive so your strongest point lands earlier.',
    averageWords < 30
      ? `For ${roleLabel}${companyLabel}, most answers need one more layer of detail about actions taken and results achieved.`
      : `For ${roleLabel}${companyLabel}, focus on tightening structure so detailed answers still feel crisp and role-aligned.`,
  ]

  const topTakeaway = quantifiedCount === 0
    ? 'Before your next interview, turn your best stories into STAR answers with at least one measurable result.'
    : uncertainCount > 0
      ? 'Your biggest gain will come from sounding more certain while keeping the same underlying examples.'
      : 'Your next step is sharpening answer structure so each example quickly shows ownership, action, and impact.'

  const summary = answeredCount
    ? `${namePrefix}your interview for ${roleLabel}${companyLabel} showed relevant experience, but your answers will land better if you state your ownership faster and close with clearer results.`
    : `${namePrefix}this session ended before Bryant captured full spoken answers, so the best next step is a shorter practice round where you answer each question out loud from start to finish.`

  return {
    overallScore,
    communicationScore,
    contentScore,
    confidenceScore,
    summary,
    strengths,
    improvements,
    topTakeaway,
    questionFeedback,
  }
}

function normalizeFeedback(feedback, questions, answers, plan, resumeName = '') {
  const fallback = buildFallbackFeedback(questions, answers, plan, resumeName)
  if (!feedback || typeof feedback !== 'object') {
    return fallback
  }

  const fallbackQuestionFeedback = fallback.questionFeedback
  const safeQuestionFeedback = (Array.isArray(questions) ? questions : []).map((question, index) => {
    const source = Array.isArray(feedback.questionFeedback) ? feedback.questionFeedback[index] : null
    const fallbackEntry = fallbackQuestionFeedback[index] || buildLocalQuestionFeedback(question, answers?.[index], index)

    return {
      question: source?.question || question || fallbackEntry.question,
      score: clampScore(source?.score, 1, 10, fallbackEntry.score),
      whatWentWell: source?.whatWentWell || fallbackEntry.whatWentWell,
      whatWentWrong: source?.whatWentWrong || fallbackEntry.whatWentWrong,
      improvementTip: source?.improvementTip || fallbackEntry.improvementTip,
      betterAnswer: source?.betterAnswer || fallbackEntry.betterAnswer,
    }
  })

  return {
    overallScore: clampScore(feedback.overallScore, 1, 100, fallback.overallScore),
    communicationScore: clampScore(feedback.communicationScore, 1, 100, fallback.communicationScore),
    contentScore: clampScore(feedback.contentScore, 1, 100, fallback.contentScore),
    confidenceScore: clampScore(feedback.confidenceScore, 1, 100, fallback.confidenceScore),
    summary: feedback.summary || fallback.summary,
    strengths: Array.isArray(feedback.strengths) && feedback.strengths.length ? feedback.strengths.slice(0, 5) : fallback.strengths,
    improvements: Array.isArray(feedback.improvements) && feedback.improvements.length ? feedback.improvements.slice(0, 5) : fallback.improvements,
    topTakeaway: feedback.topTakeaway || fallback.topTakeaway,
    questionFeedback: safeQuestionFeedback.length ? safeQuestionFeedback : fallbackQuestionFeedback,
  }
}

export default function InterviewTab() {
  const [phase, setPhase] = useState('setup') // 'setup' | 'interview' | 'feedback'
  const [jobDescription, setJobDescription] = useState('')
  const [jobUrl, setJobUrl] = useState('')
  const [interviewDurationMinutes, setInterviewDurationMinutes] = useState(10)
  const [error, setError] = useState('')
  const [interviewError, setInterviewError] = useState('')
  const [interviewPlan, setInterviewPlan] = useState(null)
  const [currentFocusArea, setCurrentFocusArea] = useState('')
  const [importingJob, setImportingJob] = useState(false)
  const [jobSourceLabel, setJobSourceLabel] = useState('')

  // Interview
  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState([])
  const [chatLog, setChatLog] = useState([])
  const [aiSpeaking, setAiSpeaking] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [liveTranscript, setLiveTranscript] = useState('')
  const [turnState, setTurnState] = useState('idle')
  const [preparing, setPreparing] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [timerActive, setTimerActive] = useState(false)
  const [questionsAsked, setQuestionsAsked] = useState(0)
  const [liveShellHeight, setLiveShellHeight] = useState(0)

  // Feedback
  const [feedback, setFeedback] = useState(null)
  const [feedbackLoading, setFeedbackLoading] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')

  // Refs
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const timerRef = useRef(null)
  const recognitionRef = useRef(null)
  const chatEndRef = useRef(null)
  const liveShellRef = useRef(null)
  const chatLogRef = useRef([])
  const questionsRef = useRef([])
  const answersRef = useRef([])
  const questionsAskedRef = useRef(0)
  const interviewPlanRef = useRef(null)
  const isWrappingUpRef = useRef(false)
  const suppressRecognitionEndRef = useRef(false)
  const { resume, loading: resumeLoading } = useResume()

  // Keep refs in sync
  useEffect(() => { chatLogRef.current = chatLog }, [chatLog])
  useEffect(() => { questionsRef.current = questions }, [questions])
  useEffect(() => { answersRef.current = answers }, [answers])
  useEffect(() => { questionsAskedRef.current = questionsAsked }, [questionsAsked])
  useEffect(() => { interviewPlanRef.current = interviewPlan }, [interviewPlan])

  // Auto-scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatLog, liveTranscript])

  useEffect(() => {
    if (phase !== 'interview') {
      setLiveShellHeight(0)
      return
    }

    let frameId = 0
    const footer = document.querySelector('.app-footer')

    function syncLiveShellHeight() {
      const shell = liveShellRef.current
      if (!shell) return

      const shellTop = shell.getBoundingClientRect().top
      const footerHeight = footer?.getBoundingClientRect().height || 0
      const nextHeight = Math.max(480, Math.floor(window.innerHeight - shellTop - footerHeight - 10))

      setLiveShellHeight((current) => (
        Math.abs(current - nextHeight) < 2 ? current : nextHeight
      ))
    }

    function requestSync() {
      cancelAnimationFrame(frameId)
      frameId = requestAnimationFrame(syncLiveShellHeight)
    }

    requestSync()
    window.addEventListener('resize', requestSync)

    let resizeObserver = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(requestSync)
      if (liveShellRef.current) resizeObserver.observe(liveShellRef.current)
      if (footer) resizeObserver.observe(footer)
    }

    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', requestSync)
      resizeObserver?.disconnect()
    }
  }, [phase])

  // Timer
  useEffect(() => {
    if (phase !== 'interview' || !timerActive) return
    timerRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timerRef.current)
  }, [phase, timerActive])

  const formatTime = useCallback((s) => {
    const m = Math.floor(s / 60)
    const sec = s % 60
    return `${m}:${sec.toString().padStart(2, '0')}`
  }, [])

  // ── Camera ──
  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
    } catch (err) {
      console.error('Camera access denied:', err)
    }
  }
  function stopCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
  }

  // ── Bryant speaks ──
  async function bryantSpeak(text) {
    setAiSpeaking(true)
    setChatLog(prev => {
      const next = [...prev, { role: 'bryant', text }]
      chatLogRef.current = next
      return next
    })
    try {
      await speakWithElevenLabs(text)
    } catch (err) {
      console.error('ElevenLabs failed, fallback:', err)
      await new Promise(resolve => {
        const u = new SpeechSynthesisUtterance(text)
        u.rate = 0.95
        u.onend = resolve
        u.onerror = resolve
        window.speechSynthesis.speak(u)
      })
    }
    setAiSpeaking(false)
  }

  // ── Start the interview conversation ──
  async function beginInterview(allQuestions, plan) {
    const firstQuestion = getQuestionText(allQuestions[0])
    const roleLabel = plan?.roleTitle?.trim()
    const companyLabel = plan?.companyName?.trim()
    const intro = roleLabel
      ? `Hi, I'm Bryant and I'll be your interviewer today. We'll focus on your fit for this ${roleLabel}${companyLabel ? ` role at ${companyLabel}` : ' role'}. Let's get started.`
      : "Hi, I'm Bryant and I'll be your interviewer today. Let's get started."

    setTurnState('asking')
    setCurrentFocusArea(typeof allQuestions[0] === 'object' ? allQuestions[0]?.focusArea || '' : '')
    await bryantSpeak(intro)
    await bryantSpeak(firstQuestion || 'Tell me about yourself and why you are interested in this role.')
    setQuestionsAsked(1)
    questionsAskedRef.current = 1
    setTimerActive(true)
    setTurnState('listening')
  }

  // ── After user answers, ask the next pre-generated question ──
  async function handleAnswerComplete(answerText) {
    setChatLog(prev => {
      const next = [...prev, { role: 'you', text: answerText }]
      chatLogRef.current = next
      return next
    })
    setAnswers(prev => {
      const next = [...prev, answerText]
      answersRef.current = next
      return next
    })
    setLiveTranscript('')
    setIsRecording(false)

    // Check if time is up or all questions asked
    const plan = interviewPlanRef.current
    const allQuestions = plan?.openingQuestions || []
    const nextIndex = questionsAskedRef.current // 0-based index for next question

    if (secondsLeft <= 0 || nextIndex >= allQuestions.length) {
      await endInterviewAndShowFeedback()
      return
    }

    // Ask the next pre-generated question
    setTurnState('asking')
    const nextEntry = allQuestions[nextIndex]
    const nextQuestion = getQuestionText(nextEntry)

    setQuestions(prev => {
      const next = [...prev, nextQuestion]
      questionsRef.current = next
      return next
    })
    if (nextEntry?.focusArea) {
      setCurrentFocusArea(nextEntry.focusArea)
    }
    setQuestionsAsked(prev => {
      const next = prev + 1
      questionsAskedRef.current = next
      return next
    })
    await bryantSpeak(nextQuestion)
    setTurnState('listening')
  }

  async function endInterviewAndShowFeedback() {
    if (isWrappingUpRef.current) return
    isWrappingUpRef.current = true
    suppressRecognitionEndRef.current = true

    const partialAnswer = liveTranscript.trim()
    const capturedQuestions = [...questionsRef.current]
    let capturedAnswers = [...answersRef.current]

    if (partialAnswer) {
      capturedAnswers = [...capturedAnswers, partialAnswer]
      setAnswers(capturedAnswers)
      answersRef.current = capturedAnswers
      setChatLog((prev) => {
        const next = [...prev, { role: 'you', text: partialAnswer }]
        chatLogRef.current = next
        return next
      })
    }

    const activePlan = interviewPlanRef.current
    const resumeName = resume?.name || ''

    setTurnState('done')
    setTimerActive(false)
    setIsRecording(false)
    setAiSpeaking(false)
    setLiveTranscript('')
    setInterviewError('')
    setFeedback(null)
    setFeedbackError('')
    setFeedbackLoading(true)
    setPhase('feedback')

    try {
      recognitionRef.current?.stop()
      recognitionRef.current = null
      stopSpeaking?.()
      window.speechSynthesis.cancel()
      stopCamera()
      clearInterval(timerRef.current)

      if (!capturedQuestions.length) {
        setFeedback(buildFallbackFeedback(capturedQuestions, capturedAnswers, activePlan, resumeName))
        setFeedbackError('No interview questions were captured, so Bryant generated a fallback review from the session state.')
        return
      }

      const generatedFeedback = await generateFeedback(
        capturedQuestions,
        capturedAnswers,
        jobDescription,
        resume,
        activePlan,
      )

      setFeedback(normalizeFeedback(generatedFeedback, capturedQuestions, capturedAnswers, activePlan, resumeName))
    } catch (error) {
      console.error('Interview feedback generation failed:', error)
      setFeedback(buildFallbackFeedback(capturedQuestions, capturedAnswers, activePlan, resumeName))
      setFeedbackError(error?.message || 'Bryant could not reach the full feedback model, so a local personalized review is shown instead.')
    } finally {
      setFeedbackLoading(false)
      suppressRecognitionEndRef.current = false
      isWrappingUpRef.current = false
    }
  }

  async function importJobDescription(urlOverride) {
    const targetUrl = (urlOverride ?? jobUrl).trim()
    if (!targetUrl) {
      throw new Error('Please paste a job posting link first.')
    }

    setImportingJob(true)
    try {
      const result = await fetchJobDescriptionFromUrl(targetUrl)
      const importedDescription = (result?.job_description || '').trim()
      if (!importedDescription) {
        throw new Error('The job page did not return a usable description.')
      }

      setJobDescription(importedDescription)
      setJobSourceLabel(result?.title || targetUrl)
      setError('')
      return importedDescription
    } finally {
      setImportingJob(false)
    }
  }

  // ── Mic: user presses to record, presses again to stop ──
  function toggleMic() {
    if (isRecording) {
      recognitionRef.current?.stop()
      return
    }
    if (turnState !== 'listening') return

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return

    const recognition = new SR()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'
    let finalTranscript = ''

    recognition.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript
        if (event.results[i].isFinal) finalTranscript += t + ' '
        else interim += t
      }
      setLiveTranscript(finalTranscript + interim)
    }

    recognition.onend = () => {
      setIsRecording(false)
      if (suppressRecognitionEndRef.current || isWrappingUpRef.current) {
        suppressRecognitionEndRef.current = false
        setLiveTranscript('')
        return
      }
      const answer = finalTranscript.trim()
      if (answer) {
        setTimeout(() => handleAnswerComplete(answer), 300)
      } else {
        setLiveTranscript('')
      }
    }

    recognition.onerror = (event) => {
      console.error('Speech error:', event.error)
      setIsRecording(false)
    }

    recognitionRef.current = recognition
    recognition.start()
    setIsRecording(true)
    setLiveTranscript('')
  }

  // ── Start ──
  async function handleStart() {
    if (resumeLoading) {
      setError('Your parsed resume is still loading. Please try again in a moment.')
      return
    }
    if (!resume) {
      setError('Please upload and parse your resume in Resume Helper before starting the interview.')
      return
    }
    let effectiveJobDescription = jobDescription.trim()
    if (!effectiveJobDescription && jobUrl.trim()) {
      try {
        effectiveJobDescription = await importJobDescription(jobUrl)
      } catch (err) {
        setError(err.message || 'Unable to import the job description from that link.')
        return
      }
    }
    if (!effectiveJobDescription) {
      setError('Please paste a job description or import one from a job link before starting.')
      return
    }
    setJobDescription(effectiveJobDescription)
    setError('')
    setInterviewError('')
    setPhase('interview')
    setSecondsLeft(interviewDurationMinutes * 60)
    setTimerActive(false)
    setAnswers([])
    answersRef.current = []
    setQuestions([])
    questionsRef.current = []
    setChatLog([])
    chatLogRef.current = []
    setQuestionsAsked(0)
    questionsAskedRef.current = 0
    setInterviewPlan(null)
    interviewPlanRef.current = null
    suppressRecognitionEndRef.current = false
    setCurrentFocusArea('')
    setTurnState('idle')
    setPreparing(true)
    setFeedback(null)
    setFeedbackLoading(false)
    setFeedbackError('')

    await startCamera()

    try {
      const plan = await generateQuestions(resume, effectiveJobDescription)
      const openingQuestions = Array.isArray(plan?.openingQuestions) && plan.openingQuestions.length
        ? plan.openingQuestions
        : [{ question: 'Tell me about yourself and why you are interested in this role.', focusArea: 'Background' }]
      const firstQuestionText = getQuestionText(openingQuestions[0]) || 'Tell me about yourself and why you are interested in this role.'

      setInterviewPlan(plan)
      interviewPlanRef.current = plan
      setCurrentFocusArea(typeof openingQuestions[0] === 'object' ? openingQuestions[0]?.focusArea || '' : '')
      setQuestions([firstQuestionText])
      questionsRef.current = [firstQuestionText]
      setPreparing(false)
      await beginInterview(openingQuestions, plan)
    } catch (err) {
      console.error('Question generation failed:', err)
      stopCamera()
      setPreparing(false)
      setPhase('setup')
      setTurnState('idle')
      setInterviewPlan(null)
      interviewPlanRef.current = null
      setQuestions([])
      questionsRef.current = []
      setCurrentFocusArea('')
      setError(err.message || 'Unable to prepare the interview.')
    }
  }

  // ── End early ──
  async function handleEnd() {
    await endInterviewAndShowFeedback()
  }

  function handleNewInterview() {
    setPhase('setup')
    setFeedback(null)
    setFeedbackLoading(false)
    setJobDescription('')
    setJobUrl('')
    setJobSourceLabel('')
    setQuestions([])
    questionsRef.current = []
    setAnswers([])
    answersRef.current = []
    setChatLog([])
    chatLogRef.current = []
    setQuestionsAsked(0)
    questionsAskedRef.current = 0
    setInterviewPlan(null)
    interviewPlanRef.current = null
    setCurrentFocusArea('')
    setTurnState('idle')
    setError('')
    setInterviewError('')
    setFeedbackError('')
    isWrappingUpRef.current = false
    suppressRecognitionEndRef.current = false
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // SETUP
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  if (phase === 'setup') {
    return (
      <>
        <div className="split-heading">
          <div className="tab-page-heading">
            <p className="eyebrow">AI Mock Interview</p>
            <h2 className="tab-page-title">Practice rounds tailored to your resume and target roles.</h2>
          </div>
        </div>

        <div className="interview-setup-layout">
          <div className="interview-avatar-panel">
            <img src="/bryant-avatar.svg" alt="Bryant — AI Interviewer" />
            <div className="interview-avatar-info">
              <strong>Bryant</strong>
              <span>AI Interviewer</span>
            </div>
          </div>

          <article className="interview-setup-card">
            <div className="interview-setup-header">
              <div className="interview-bryant-icon">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"
                  strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="23" />
                  <line x1="8" y1="23" x2="16" y2="23" />
                </svg>
              </div>
              <div>
                <h3>Meet Bryant, your AI Interviewer</h3>
                <p>He will tailor the interview to your parsed resume, your target role, and the details in the job description.</p>
              </div>
            </div>

            <div className="interview-context-banner">
              <p className="eyebrow">Interview Context</p>
              <p>
                {resumeLoading
                  ? 'Loading your parsed resume...'
                  : resume
                    ? resume.name
                      ? `Hi, ${resume.name}. Bryant will use it to ask role-specific follow-ups tied to your experience.`
                      : 'Bryant will use it to ask role-specific follow-ups tied to your experience.'
                    : 'Upload and parse your resume in Resume Helper before starting so Bryant can ask questions grounded in your background.'}
              </p>
            </div>

            <label className="interview-field-label">Interview Length</label>
            <select
              value={interviewDurationMinutes}
              onChange={e => setInterviewDurationMinutes(Number(e.target.value))}
              style={{ marginBottom: '22px' }}
            >
              {INTERVIEW_DURATION_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>{minutes} minutes</option>
              ))}
            </select>

            <label className="interview-field-label">Job Link</label>
            <div className="interview-url-row">
              <input
                type="url"
                value={jobUrl}
                onChange={e => {
                  setJobUrl(e.target.value)
                  if (error) setError('')
                }}
                placeholder="Paste a public job posting URL..."
                style={error ? { borderColor: 'var(--rose)' } : undefined}
              />
              <button
                type="button"
                className="secondary-btn"
                onClick={async () => {
                  try {
                    await importJobDescription()
                  } catch (err) {
                    setError(err.message || 'Unable to import the job description from that link.')
                  }
                }}
                disabled={importingJob || preparing}
              >
                {importingJob ? 'Importing...' : 'Import Link'}
              </button>
            </div>
            {jobSourceLabel && (
              <p className="interview-import-note">Imported job details from {jobSourceLabel}.</p>
            )}

            <label className="interview-field-label">Job Description</label>
            <textarea
              rows={8}
              value={jobDescription}
              onChange={e => { setJobDescription(e.target.value); if (error) setError('') }}
              placeholder="Paste the full job description here, or import it from a link above..."
              style={error ? { borderColor: 'var(--rose)' } : undefined}
            />
            {error && <p style={{ color: 'var(--rose)', fontSize: '0.82rem', marginTop: '6px' }}>{error}</p>}

            <button
              className="primary-btn full"
              onClick={handleStart}
              disabled={resumeLoading || preparing || importingJob}
              style={{ marginTop: '20px' }}
            >
              {preparing ? 'Preparing Interview...' : importingJob ? 'Importing Job...' : resumeLoading ? 'Loading Resume...' : 'Start Interview'}
            </button>
          </article>
        </div>
      </>
    )
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // FEEDBACK
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  if (phase === 'feedback') {
    const safeFeedback = feedback
      ? normalizeFeedback(feedback, questions, answers, interviewPlan, resume?.name || '')
      : null

    return (
      <div className="feedback-screen">
        <div className="feedback-container">
          <div className="feedback-hero">
            <div className="feedback-check-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h2>Thanks for doing a mock interview with us!</h2>
            <p>Here is your personalized performance review.</p>
          </div>

          {feedbackError && (
            <div className="feedback-error-banner">
              {feedbackError}
            </div>
          )}

          {feedbackLoading ? (
            <div className="feedback-loading">
              <div className="feedback-spinner" />
              <p>Analyzing your interview performance...</p>
            </div>
          ) : safeFeedback ? (
            <>
              <div className="feedback-scores-row">
                <div className="feedback-score-card">
                  <strong className={`feedback-score ${
                    safeFeedback.overallScore >= 70 ? 'high' :
                    safeFeedback.overallScore >= 50 ? 'mid' : 'low'
                  }`}>{safeFeedback.overallScore}</strong>
                  <span className="eyebrow">Overall</span>
                </div>
                <div className="feedback-score-card">
                  <strong className={`feedback-score ${
                    safeFeedback.contentScore >= 70 ? 'high' :
                    safeFeedback.contentScore >= 50 ? 'mid' : 'low'
                  }`}>{safeFeedback.contentScore}</strong>
                  <span className="eyebrow">Content</span>
                </div>
                <div className="feedback-score-card">
                  <strong className={`feedback-score ${
                    safeFeedback.communicationScore >= 70 ? 'high' :
                    safeFeedback.communicationScore >= 50 ? 'mid' : 'low'
                  }`}>{safeFeedback.communicationScore}</strong>
                  <span className="eyebrow">Communication</span>
                </div>
                <div className="feedback-score-card">
                  <strong className={`feedback-score ${
                    safeFeedback.confidenceScore >= 70 ? 'high' :
                    safeFeedback.confidenceScore >= 50 ? 'mid' : 'low'
                  }`}>{safeFeedback.confidenceScore}</strong>
                  <span className="eyebrow">Confidence</span>
                </div>
              </div>

              <article className="feedback-summary">{safeFeedback.summary}</article>

              {safeFeedback.topTakeaway && (
                <div className="feedback-takeaway">
                  <strong>Top Takeaway</strong>
                  <p>{safeFeedback.topTakeaway}</p>
                </div>
              )}

              <div className="feedback-split">
                <article>
                  <h3>What Went Well</h3>
                  <div className="resume-feedback-list">
                    {safeFeedback.strengths?.length ? safeFeedback.strengths.map((s, i) => (
                      <div key={i} className="resume-feedback-item success">{s}</div>
                    )) : <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>No strengths data available.</p>}
                  </div>
                </article>
                <article>
                  <h3>Where to Improve</h3>
                  <div className="resume-feedback-list">
                    {safeFeedback.improvements?.length ? safeFeedback.improvements.map((s, i) => (
                      <div key={i} className="resume-feedback-item warning">{s}</div>
                    )) : <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>No improvement data available.</p>}
                  </div>
                </article>
              </div>

              <h3 style={{ marginBottom: '14px' }}>Question-by-Question Breakdown</h3>
              <div className="feedback-questions">
                {safeFeedback.questionFeedback?.map((qf, i) => (
                  <article key={i} className="feedback-question-card">
                    <div className="feedback-question-header">
                      <p className="feedback-question-text">Q{i + 1}. {qf.question}</p>
                      <span className={`feedback-question-score ${
                        qf.score >= 7 ? 'high' : qf.score >= 5 ? 'mid' : 'low'
                      }`}>{qf.score}/10</span>
                    </div>
                    {answers[i] && (
                      <div className="feedback-your-answer">
                        <span>Your answer:</span> {answers[i]}
                      </div>
                    )}
                    <div className="feedback-question-details">
                      {qf.whatWentWell && (
                        <div className="feedback-detail-block well">
                          <span className="feedback-detail-label">What went well</span>
                          <p>{qf.whatWentWell}</p>
                        </div>
                      )}
                      {qf.whatWentWrong && (
                        <div className="feedback-detail-block wrong">
                          <span className="feedback-detail-label">What went wrong</span>
                          <p>{qf.whatWentWrong}</p>
                        </div>
                      )}
                      {qf.improvementTip && (
                        <div className="feedback-detail-block tip">
                          <span className="feedback-detail-label">How to improve</span>
                          <p>{qf.improvementTip}</p>
                        </div>
                      )}
                    </div>
                    {qf.betterAnswer && (
                      <div className="feedback-better-answer">
                        <span>Stronger answer:</span> {qf.betterAnswer}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              <div style={{ textAlign: 'center', marginTop: '28px' }}>
                <button className="primary-btn" onClick={handleNewInterview}>
                  Start Another Interview
                </button>
              </div>
            </>
          ) : (
            <>
              <h3 style={{ marginBottom: '14px' }}>Your Interview Transcript</h3>
              <div className="feedback-questions">
                {questions.map((q, i) => (
                  <article key={i} className="feedback-question-card">
                    <p className="feedback-question-text" style={{ marginBottom: '8px' }}>Q{i + 1}. {q}</p>
                    {answers[i] && (
                      <div className="feedback-your-answer">
                        <span>Your answer:</span> {answers[i]}
                      </div>
                    )}
                  </article>
                ))}
              </div>
              <div style={{ textAlign: 'center', marginTop: '28px' }}>
                <button className="primary-btn" onClick={handleNewInterview}>
                  Start Another Interview
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // INTERVIEW — full screen, user camera + mic + transcript
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const timerWarning = secondsLeft <= 60 && secondsLeft > 0
  const liveStatusText = isRecording
    ? 'Tap mic to finish'
    : aiSpeaking
      ? 'Listen to the question...'
      : turnState === 'listening'
        ? 'Tap mic to answer'
        : preparing
          ? 'Setting up...'
          : 'Waiting for the next turn'

  return (
    <div
      ref={liveShellRef}
      className="interview-live-shell"
      style={liveShellHeight ? { height: `${liveShellHeight}px` } : undefined}
    >
      <header className="interview-live-header">
        <div className="interview-live-session">
          <span className="interview-live-session-dot" />
          <div>
            <strong>Interview with Bryant</strong>
            <div className="interview-live-session-meta">
              <span>Q{questionsAsked}</span>
              {currentFocusArea && <span>Focus: {currentFocusArea}</span>}
            </div>
          </div>
        </div>

        <div className="interview-live-actions">
          <span className={`interview-live-timer ${timerWarning ? 'warning' : ''}`}>
            {formatTime(secondsLeft)}
          </span>
          <button
            onClick={handleEnd}
            className="secondary-btn interview-live-end-btn"
          >
            End Interview
          </button>
        </div>
      </header>

      <div className="interview-live-layout">
        <section className="interview-live-stage-card">
          <div className="interview-live-bryant-pane">
            <span className="interview-live-pane-label">Bryant</span>
            <img
              src="/bryant-avatar.svg"
              alt="Bryant — AI Interviewer"
              className="interview-live-bryant-avatar"
            />
            <div className="interview-live-bryant-copy">
              <strong>Bryant</strong>
              <span>AI Interviewer</span>
            </div>

            {(aiSpeaking || preparing) && (
              <div className={`interview-live-speaking-pill ${preparing ? 'preparing' : ''}`}>
                <div className={`interview-live-speaking-bars ${preparing ? 'loading' : ''}`}>
                  {[0, 1, 2, 3, 4].map((bar) => (
                    <span key={bar}></span>
                  ))}
                </div>
                <span>{preparing ? 'Preparing questions...' : 'Bryant is speaking...'}</span>
              </div>
            )}
          </div>

          <div className="interview-live-user-pane">
            <div className="interview-live-user-top">
              <span className="interview-live-pane-label">You</span>
              <span className="interview-live-recording-pill">
                <span className="interview-live-recording-dot" />
                Camera Live
              </span>
            </div>

            <div className="interview-live-video-frame">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="interview-live-video"
              />
            </div>

            <div className="interview-live-controls">
              <span className={`interview-live-turn-pill ${isRecording ? 'recording' : turnState === 'listening' ? 'listening' : ''}`}>
                {liveStatusText}
              </span>

              <button
                onClick={toggleMic}
                disabled={turnState !== 'listening' && !isRecording}
                className={`interview-live-mic-btn ${isRecording ? 'recording' : ''}`}
              >
                {isRecording ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff">
                    <rect x="6" y="6" width="12" height="12" rx="2" />
                  </svg>
                ) : (
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#0a0e14"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </section>

        <aside className="interview-live-chat-card">
          <div className="interview-live-chat-header">
            <div>
              <p className="eyebrow">Conversation</p>
              <h3>Interview Transcript</h3>
            </div>

            {currentFocusArea && (
              <span className="interview-live-focus-chip">{currentFocusArea}</span>
            )}
          </div>

          {interviewError && (
            <div className="interview-live-error">
              {interviewError}
            </div>
          )}

          {interviewPlan && (
            <div className="interview-live-context">
              <div>
                <p className="eyebrow">Role Focus</p>
                <h4>
                  {interviewPlan.roleTitle}
                  {interviewPlan.companyName ? ` · ${interviewPlan.companyName}` : ''}
                </h4>
                {interviewPlan.candidateSummary && (
                  <p>{interviewPlan.candidateSummary}</p>
                )}
              </div>

              {interviewPlan.focusAreas?.length > 0 && (
                <div className="interview-live-focus-list">
                  {interviewPlan.focusAreas.slice(0, 4).map((area) => {
                    const isActive = area.title === currentFocusArea

                    return (
                      <span
                        key={area.title}
                        className={`interview-live-focus-tag ${isActive ? 'active' : ''}`}
                      >
                        {area.title}
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <div className="interview-live-chat-log">
            {chatLog.map((msg, i) => (
              <div
                key={i}
                className={`interview-live-message ${msg.role === 'you' ? 'you' : 'bryant'}`}
              >
                <div className="interview-live-message-avatar">
                  {msg.role === 'bryant' ? 'B' : 'Y'}
                </div>
                <div className="interview-live-message-bubble">
                  <p className="interview-live-message-label">
                    {msg.role === 'bryant' ? 'Bryant' : 'You'}
                  </p>
                  <p className="interview-live-message-text">{msg.text}</p>
                </div>
              </div>
            ))}

            {isRecording && liveTranscript && (
              <div className="interview-live-message you live">
                <div className="interview-live-message-avatar">Y</div>
                <div className="interview-live-message-bubble">
                  <p className="interview-live-message-label">You (live)</p>
                  <p className="interview-live-message-text">{liveTranscript}</p>
                </div>
              </div>
            )}

            {aiSpeaking && (
              <div className="interview-live-bryant-typing">
                {[0, 1, 2].map((dot) => (
                  <span key={dot}></span>
                ))}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        </aside>
      </div>
    </div>
  )
}
