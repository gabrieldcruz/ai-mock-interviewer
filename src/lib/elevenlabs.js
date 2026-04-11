const ELEVENLABS_API_KEY = import.meta.env.VITE_ELEVENLABS_API_KEY
// Default voice — you can swap this for any ElevenLabs voice ID
const VOICE_ID = import.meta.env.VITE_ELEVENLABS_VOICE_ID || 'pNInz6obpgDQGcFmaJgB' // "Adam" male voice

let currentAudio = null

export async function speakWithElevenLabs(text) {
  // Stop any currently playing audio
  stopSpeaking()

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'xi-api-key': ELEVENLABS_API_KEY,
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_turbo_v2',
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
        style: 0.0,
        use_speaker_boost: true,
      },
    }),
  })

  if (!res.ok) {
    throw new Error(`ElevenLabs API error: ${res.status}`)
  }

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)

  return new Promise((resolve, reject) => {
    const audio = new Audio(url)
    currentAudio = audio
    audio.onended = () => {
      URL.revokeObjectURL(url)
      currentAudio = null
      resolve()
    }
    audio.onerror = (err) => {
      URL.revokeObjectURL(url)
      currentAudio = null
      reject(err)
    }
    audio.play()
  })
}

export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause()
    currentAudio.currentTime = 0
    currentAudio = null
  }
}
