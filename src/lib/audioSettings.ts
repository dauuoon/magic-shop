export type AudioKind = 'music' | 'sfx'
export type AudioSettings = Record<AudioKind, { volume: number; muted: boolean }>

const STORAGE_KEY = 'spiria.audio-settings.v1'
const LEGACY_BGM_KEY = 'spiria.bgm-enabled.v1'

function readChannel(value: unknown, mutedByDefault = false) {
  const channel = (value ?? {}) as Partial<AudioSettings[AudioKind]>
  return {
    volume: typeof channel.volume === 'number' && channel.volume >= 0 && channel.volume <= 1 ? channel.volume : 1,
    muted: typeof channel.muted === 'boolean' ? channel.muted : mutedByDefault,
  }
}

function loadSettings(): AudioSettings {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? 'null')
    const legacyMusicMuted = !saved && globalThis.localStorage?.getItem(LEGACY_BGM_KEY) === 'false'
    return { music: readChannel(saved?.music, legacyMusicMuted), sfx: readChannel(saved?.sfx) }
  } catch (error) {
    console.error('소리 설정을 읽지 못했습니다.', error)
    return { music: readChannel(null), sfx: readChannel(null) }
  }
}

let settings = loadSettings()
const listeners = new Set<() => void>()
const playing = new Set<() => void>()
const effectGains = new Set<GainNode>()
const contextGains = new WeakMap<BaseAudioContext, GainNode>()
let mediaContext: AudioContext | null = null

export const getAudioSettings = () => settings
export const getAudioLevel = (kind: AudioKind) => settings[kind].muted ? 0 : settings[kind].volume

export function subscribeAudioSettings(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

let volumeLocked: boolean | undefined

// iOS Safari ignores HTMLMediaElement.volume, so volume needs a Web Audio gain node there.
function isElementVolumeLocked() {
  if (volumeLocked === undefined) {
    const probe = globalThis.document?.createElement?.('audio')
    if (probe) probe.volume = .5
    volumeLocked = probe ? probe.volume !== .5 : false
  }
  return volumeLocked
}

function refresh() {
  playing.forEach(apply => apply())
  effectGains.forEach(gain => {
    if (gain.context.state === 'closed') effectGains.delete(gain)
    else gain.gain.value = getAudioLevel('sfx')
  })
}

function resumeMediaContext() {
  if (!mediaContext || mediaContext.state === 'running' || mediaContext.state === 'closed') return
  void mediaContext.resume().then(refresh).catch(error => console.warn('소리를 다시 활성화하지 못했습니다.', error))
}

function prepareMediaContext() {
  const needsGain = (['music', 'sfx'] as const).some(kind => getAudioLevel(kind) > 0 && getAudioLevel(kind) < 1)
  if (typeof window === 'undefined' || !window.AudioContext || !needsGain || !isElementVolumeLocked()) return
  if (!mediaContext) {
    // Keep sounds audible with the iPhone silent switch, as plain audio elements are.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    mediaContext = new AudioContext()
    window.addEventListener('pointerdown', resumeMediaContext, { capture: true })
  }
  resumeMediaContext()
}

if (typeof window !== 'undefined') window.addEventListener?.('pointerdown', prepareMediaContext, { capture: true, once: true })

export function updateAudioSettings(kind: AudioKind, change: Partial<AudioSettings[AudioKind]>) {
  settings = { ...settings, [kind]: { ...settings[kind], ...change } }
  try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(settings)) } catch (error) {
    console.error('소리 설정을 저장하지 못했습니다.', error)
  }
  prepareMediaContext()
  refresh()
  listeners.forEach(listener => listener())
}

function findVolumeSetter(target: object) {
  for (let node: object | null = target; node; node = Object.getPrototypeOf(node)) {
    const descriptor = Object.getOwnPropertyDescriptor(node, 'volume')
    if (descriptor) return descriptor.set?.bind(target)
  }
}

const audioKinds = new WeakMap<HTMLAudioElement, (kind: AudioKind) => void>()

/**
 * Makes an element follow the music or effect setting. Its `volume` stays the per-sound mix level.
 * Calling it again only changes the kind.
 */
export function controlAudio(audio: HTMLAudioElement, initialKind: AudioKind): HTMLAudioElement {
  const change = audioKinds.get(audio)
  if (change) {
    change(initialKind)
    return audio
  }
  const setNativeVolume = findVolumeSetter(audio)
  let kind = initialKind
  let mix = audio.volume ?? 1
  let gain: GainNode | null = null

  const apply = () => {
    const level = getAudioLevel(kind)
    audio.muted = level === 0
    if (!isElementVolumeLocked()) setNativeVolume?.(mix * level)
    else if (gain) gain.gain.value = level
    else if (level > 0 && level < 1 && mediaContext?.state === 'running') {
      try {
        gain = mediaContext.createGain()
        gain.gain.value = level
        mediaContext.createMediaElementSource(audio).connect(gain).connect(mediaContext.destination)
      } catch (error) {
        gain = null
        console.warn('음량을 적용하지 못했습니다.', error)
      }
    }
  }
  audioKinds.set(audio, next => { kind = next; apply() })
  Object.defineProperty(audio, 'volume', {
    configurable: true, enumerable: true,
    get: () => mix,
    set: (value: number) => { mix = value; apply() },
  })

  const play = audio.play?.bind(audio)
  if (play) audio.play = () => {
    playing.add(apply)
    apply()
    return play()
  }
  const release = () => { playing.delete(apply) }
  audio.addEventListener?.('ended', release)
  audio.addEventListener?.('pause', release)
  apply()
  return audio
}

/** Registers every `new Audio()` as an effect; the background music player opts into the music setting. */
export function installAudioSettings() {
  const NativeAudio = window.Audio
  const SettingsAudio = function (src?: string) {
    return controlAudio(src === undefined ? new NativeAudio() : new NativeAudio(src), 'sfx')
  } as unknown as typeof Audio
  SettingsAudio.prototype = NativeAudio.prototype
  window.Audio = SettingsAudio
}

/** Destination for synthesized or buffered effects so they follow the effect setting. */
export function effectsOutput(context: AudioContext): AudioNode {
  effectGains.forEach(node => { if (node.context.state === 'closed') effectGains.delete(node) })
  let gain = contextGains.get(context)
  if (!gain) {
    gain = context.createGain()
    gain.connect(context.destination)
    contextGains.set(context, gain)
    effectGains.add(gain)
  }
  gain.gain.value = getAudioLevel('sfx')
  return gain
}
