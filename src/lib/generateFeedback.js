import { requestApi } from './api'

export async function generateFeedback(questions, answers, jobDescription, resumeJSON, interviewPlan) {
  return requestApi('/interview/feedback', {
    method: 'POST',
    body: {
      questions,
      answers,
      job_description: jobDescription,
      resume_json: resumeJSON,
      interview_plan: interviewPlan,
    },
  })
}
