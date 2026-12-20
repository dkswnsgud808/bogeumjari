import React, { useState, useRef, useEffect, useMemo, useImperativeHandle } from 'react';
import { flushSync } from 'react-dom';
import {
  Mic,
  MicOff,
  Keyboard,
  Send,
  X,
  RotateCcw,
  Square,
  ArrowLeftRight,
  RefreshCw,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { parseNaturalInput } from '../../services/voiceParser.js';

const IOS_VOICE_PREF_KEY = 'bogeumjari_ios_voice_pref'; // 'dictation' | 'webspeech'

const SAMPLE_PHRASES = [
  '왼쪽 모유수유 시작해',
  '모유수유 끝났어',
  '왼쪽 모유 15분 먹었어',
  '분유 120미리 10분 동안 먹임',
  '방금 응가 많이 했어',
  '12월 21일부터 23일까지 아빠 스키캠프',
  '오늘 첫 뒤집기 성공',
];

const TIMER_SAMPLE_PHRASES = [
  '모유수유 끝났어',
  '오른쪽으로 바꿔',
  '왼쪽으로 바꿔',
  '모유 타이머 취소',
];

function getSpeechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isStandaloneWebApp() {
  if (typeof window === 'undefined') return false;
  const iosStandalone = Boolean(window.navigator?.standalone);
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return iosStandalone || mediaStandalone;
}

function loadInitialIOSDictationPref(isIOS) {
  if (!isIOS || typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage?.getItem(IOS_VOICE_PREF_KEY);
    if (saved === 'dictation') return true;
    if (saved === 'webspeech') return false;
  } catch {
    // ignore storage read error
  }
  // 아이폰 바탕화면 설치 웹앱(Chrome/Safari WebClip)은 Apple WebKit 제약으로
  // 웹 마이크가 매 실행 권한 팝업 + 2회차 무음 버그가 발생하므로 기본값을 끊김 없는 키보드 🎙️ 자동기록 모드로 설정
  return isStandaloneWebApp();
}

/**
 * Safari 16.4+ Audio Session API를 녹음·재생 겸용으로 한 번 고정해 오디오 라우팅 드롭을 줄입니다.
 */
function ensureIOSPlayAndRecordSession() {
  if (typeof navigator === 'undefined' || !('audioSession' in navigator)) return;
  try {
    if (navigator.audioSession.type !== 'play-and-record') {
      navigator.audioSession.type = 'play-and-record';
    }
  } catch {
    // ignore unsupported audioSession setter
  }
}

/**
 * 연속 인식 결과(fullText)에서 이미 처리한 앞부분(consumed)을 제거하고 새 발화 조각만 추출합니다.
 */
function extractDeltaText(fullText, consumedText) {
  const full = (fullText || '').trim();
  const consumed = (consumedText || '').trim();
  if (!full) return '';
  if (!consumed) return full;
  if (full === consumed) return '';
  if (full.startsWith(consumed)) {
    return full.slice(consumed.length).replace(/^[,.\s]+/, '').trim();
  }
  const fullWords = full.split(/\s+/);
  const consumedWords = consumed.split(/\s+/);
  if (fullWords.length <= consumedWords.length) return '';
  const normalizeWord = (w) => w.replace(/[,.!?~]/g, '');
  let matched = 0;
  while (
    matched < consumedWords.length &&
    matched < fullWords.length &&
    normalizeWord(consumedWords[matched]) === normalizeWord(fullWords[matched])
  ) {
    matched += 1;
  }
  if (matched >= Math.max(1, consumedWords.length - 1)) {
    return fullWords.slice(matched).join(' ').replace(/^[,.\s]+/, '').trim();
  }
  return full;
}

const VoiceOmnibar = React.forwardRef(function VoiceOmnibar(
  {
    onSubmitText,
    activeTimer = null,
    timerOverlayOpen = false,
    members = [],
    activeBabyName = '',
    onVoiceStateChange = null,
    onQuickStopTimer = null,
    onQuickSwitchTimer = null,
  },
  ref
) {
  const isIOS = useMemo(() => isIOSDevice(), []);
  const [mode, setMode] = useState('idle'); // 'idle' | 'listening' | 'text'
  const [listeningPhase, setListeningPhase] = useState('starting'); // 'starting' | 'listening' | 'hearing' | 'no-match' | 'stalled'
  const [transcript, setTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [lastErrorCode, setLastErrorCode] = useState('');
  const [showSlowStartHint, setShowSlowStartHint] = useState(false);

  // iOS 바탕화면 웹앱(PWA) 또는 2회차 무음 버퍼 버그(WebKit Bug #317741) 시 키보드 받아쓰기 자동기록 모드 사용
  const initialUseDictation = useMemo(() => loadInitialIOSDictationPref(isIOS), [isIOS]);
  const [dictationVoiceMode, setDictationVoiceMode] = useState(false);
  const [autoSubmitDictation, setAutoSubmitDictation] = useState(true);
  const [iosWebSpeechDead, setIosWebSpeechDead] = useState(initialUseDictation);

  const recognitionRef = useRef(null);
  const liveInstancesRef = useRef(new Set());
  const isRunningRef = useRef(false);
  const iosCallCountRef = useRef(0);
  const iosWebSpeechDeadRef = useRef(initialUseDictation);
  const timerModeRef = useRef(false);
  const consumedTextRef = useRef('');
  const lastChunkRef = useRef('');
  const transcriptRef = useRef('');
  const inputRef = useRef(null);
  const sessionIdRef = useRef(0);
  const submittedRef = useRef(false);
  const autoRestartCountRef = useRef(0);

  const silenceTimerRef = useRef(null);
  const postSpeechStopTimerRef = useRef(null);
  const autoRestartTimerRef = useRef(null);
  const stopFallbackTimerRef = useRef(null);
  const slowHintTimerRef = useRef(null);
  const iosDeadMicDetectorRef = useRef(null);
  const dictationAutoSaveTimerRef = useRef(null);

  const onSubmitTextRef = useRef(onSubmitText);
  const onVoiceStateChangeRef = useRef(onVoiceStateChange);
  const activeTimerRef = useRef(activeTimer);
  const membersRef = useRef(members);
  const activeBabyNameRef = useRef(activeBabyName);

  useEffect(() => {
    onSubmitTextRef.current = onSubmitText;
  }, [onSubmitText]);

  useEffect(() => {
    onVoiceStateChangeRef.current = onVoiceStateChange;
  }, [onVoiceStateChange]);

  useEffect(() => {
    activeTimerRef.current = activeTimer;
  }, [activeTimer]);

  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  useEffect(() => {
    activeBabyNameRef.current = activeBabyName;
  }, [activeBabyName]);

  useEffect(() => {
    if (mode === 'text') {
      const t = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [mode]);

  // 아이폰 받아쓰기(🎙️) 음성 모드: 말을 멈추면 인식된 명령어를 자동으로 즉시 기록
  useEffect(() => {
    if (dictationAutoSaveTimerRef.current) {
      window.clearTimeout(dictationAutoSaveTimerRef.current);
      dictationAutoSaveTimerRef.current = null;
    }
    if (mode !== 'text' || !dictationVoiceMode || !autoSubmitDictation) {
      return undefined;
    }
    const cleaned = textInput.trim();
    if (cleaned.length < 2) return undefined;

    const parsed = parseNaturalInput(cleaned, {
      now: new Date(),
      members: membersRef.current,
      activeBabyName: activeBabyNameRef.current,
      hasActiveTimer: Boolean(activeTimerRef.current),
    });

    if (parsed.intent === 'unknown' || !parsed.data) {
      return undefined;
    }

    const isFastTimerCmd =
      parsed.intent === 'timer_stop' ||
      parsed.intent === 'timer_start' ||
      parsed.intent === 'timer_switch' ||
      parsed.intent === 'timer_cancel';
    const waitMs = isFastTimerCmd ? 950 : 1650;

    dictationAutoSaveTimerRef.current = window.setTimeout(() => {
      const finalCleaned = textInput.trim();
      if (!finalCleaned) return;
      inputRef.current?.blur();
      onSubmitTextRef.current(finalCleaned, 'voice');
      setTextInput('');
      setVoiceError('');
      setMode('idle');
    }, waitMs);

    return () => {
      if (dictationAutoSaveTimerRef.current) {
        window.clearTimeout(dictationAutoSaveTimerRef.current);
        dictationAutoSaveTimerRef.current = null;
      }
    };
  }, [textInput, mode, dictationVoiceMode, autoSubmitDictation]);

  const saveIOSVoicePref = (pref) => {
    try {
      window.localStorage?.setItem(IOS_VOICE_PREF_KEY, pref);
    } catch {
      // ignore
    }
  };

  const openTextSheetSync = ({ asVoiceDictation = false, errorMsg = '' } = {}) => {
    try {
      flushSync(() => {
        setDictationVoiceMode(asVoiceDictation);
        setVoiceError(errorMsg);
        setMode('text');
      });
      inputRef.current?.focus();
    } catch {
      setDictationVoiceMode(asVoiceDictation);
      setVoiceError(errorMsg);
      setMode('text');
    }
  };

  const emitTimerVoice = (patch) => {
    onVoiceStateChangeRef.current?.({
      micStatus: 'paused',
      liveTranscript: '',
      micHint: '',
      ...patch,
    });
  };

  const clearTimers = () => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (postSpeechStopTimerRef.current) {
      window.clearTimeout(postSpeechStopTimerRef.current);
      postSpeechStopTimerRef.current = null;
    }
    if (autoRestartTimerRef.current) {
      window.clearTimeout(autoRestartTimerRef.current);
      autoRestartTimerRef.current = null;
    }
    if (stopFallbackTimerRef.current) {
      window.clearTimeout(stopFallbackTimerRef.current);
      stopFallbackTimerRef.current = null;
    }
    if (slowHintTimerRef.current) {
      window.clearTimeout(slowHintTimerRef.current);
      slowHintTimerRef.current = null;
    }
    if (iosDeadMicDetectorRef.current) {
      window.clearTimeout(iosDeadMicDetectorRef.current);
      iosDeadMicDetectorRef.current = null;
    }
  };

  const detachHandlers = (instance) => {
    if (!instance) return;
    instance.onstart = null;
    instance.onaudiostart = null;
    instance.onspeechstart = null;
    instance.onresult = null;
    instance.onnomatch = null;
    instance.onerror = null;
    instance.onend = null;
  };

  /**
   * 남아 있는 모든 SpeechRecognition 인스턴스를 Safari start/stop 플러시 및 abort()로 완전 해제합니다.
   */
  const forceReleaseAllRecognizers = () => {
    clearTimers();
    isRunningRef.current = false;
    const current = recognitionRef.current;
    recognitionRef.current = null;

    if (current) {
      liveInstancesRef.current.add(current);
    }

    for (const inst of liveInstancesRef.current) {
      detachHandlers(inst);
      if (isIOS) {
        try {
          inst.start();
        } catch {
          // Safari state flush trick
        }
        try {
          inst.stop();
        } catch {
          // ignore
        }
      }
      try {
        inst.abort();
      } catch {
        // ignore abort errors
      }
    }
    liveInstancesRef.current.clear();
  };

  const stopCleanForTimer = () => {
    sessionIdRef.current += 1;
    timerModeRef.current = false;
    submittedRef.current = true;
    consumedTextRef.current = '';
    lastChunkRef.current = '';
    transcriptRef.current = '';
    autoRestartCountRef.current = 0;
    forceReleaseAllRecognizers();
    emitTimerVoice({ micStatus: 'paused', liveTranscript: '', micHint: '' });
  };

  useEffect(() => {
    const handleHidden = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'hidden') return;
      if (!isRunningRef.current && !timerModeRef.current && liveInstancesRef.current.size === 0) return;
      sessionIdRef.current += 1;
      timerModeRef.current = false;
      submittedRef.current = true;
      transcriptRef.current = '';
      lastChunkRef.current = '';
      setTranscript('');
      setShowSlowStartHint(false);
      forceReleaseAllRecognizers();
      setMode((prev) => (prev === 'listening' ? 'idle' : prev));
      emitTimerVoice({ micStatus: 'paused', liveTranscript: '', micHint: '' });
    };

    document.addEventListener('visibilitychange', handleHidden);
    window.addEventListener('pagehide', handleHidden);
    return () => {
      document.removeEventListener('visibilitychange', handleHidden);
      window.removeEventListener('pagehide', handleHidden);
      sessionIdRef.current += 1;
      timerModeRef.current = false;
      forceReleaseAllRecognizers();
    };
  }, []);

  const createRecognizer = (SpeechRecognition) => {
    const rec = new SpeechRecognition();
    rec.lang = 'ko-KR';
    rec.interimResults = true;
    rec.continuous = !isIOS;
    rec.maxAlternatives = 1;
    liveInstancesRef.current.add(rec);
    return rec;
  };

  const finalizeNormalSession = (sessionId, { fromNaturalEnd = false } = {}) => {
    if (sessionId !== sessionIdRef.current || submittedRef.current) return;
    submittedRef.current = true;
    isRunningRef.current = false;
    clearTimers();

    if (fromNaturalEnd) {
      const current = recognitionRef.current;
      recognitionRef.current = null;
      if (current) {
        detachHandlers(current);
        liveInstancesRef.current.delete(current);
      }
    } else {
      forceReleaseAllRecognizers();
    }

    const captured = transcriptRef.current.trim();
    if (captured) {
      transcriptRef.current = '';
      setTranscript('');
      setMode('idle');
      onSubmitTextRef.current(captured, 'voice');
    } else {
      setListeningPhase('no-match');
    }
  };

  const finalizeIOSTimerSession = (sessionId, { fromNaturalEnd = false } = {}) => {
    if (sessionId !== sessionIdRef.current || submittedRef.current) return;
    submittedRef.current = true;
    isRunningRef.current = false;
    timerModeRef.current = false;
    clearTimers();

    if (fromNaturalEnd) {
      const current = recognitionRef.current;
      recognitionRef.current = null;
      if (current) {
        detachHandlers(current);
        liveInstancesRef.current.delete(current);
      }
    } else {
      forceReleaseAllRecognizers();
    }

    const captured = lastChunkRef.current.trim();
    lastChunkRef.current = '';
    if (!captured) {
      emitTimerVoice({
        micStatus: 'paused',
        liveTranscript: '',
        micHint: '음성이 들리지 않았어요 · 다시 눌러 말씀하거나 아래 큰 정지 버튼을 눌러 주세요',
      });
      return;
    }

    const parsed = parseNaturalInput(captured, {
      now: new Date(),
      members: membersRef.current,
      activeBabyName: activeBabyNameRef.current,
      hasActiveTimer: true,
    });

    if (parsed.intent !== 'unknown' && parsed.data) {
      emitTimerVoice({ micStatus: 'paused', liveTranscript: '', micHint: '' });
      onSubmitTextRef.current(captured, 'voice');
    } else {
      emitTimerVoice({
        micStatus: 'paused',
        liveTranscript: '',
        micHint: `"${captured}" · 종료하려면 "모유수유 끝났어"라고 말씀해 주세요`,
      });
    }
  };

  const handleContinuousChunk = (sessionId, fullText, chunk, { isFinalTrigger }) => {
    if (sessionId !== sessionIdRef.current) return;
    const cleaned = (chunk || '').trim();
    if (!cleaned) return;

    const parsed = parseNaturalInput(cleaned, {
      now: new Date(),
      members: membersRef.current,
      activeBabyName: activeBabyNameRef.current,
      hasActiveTimer: Boolean(activeTimerRef.current) || timerModeRef.current,
    });

    if (timerModeRef.current) {
      if (parsed.intent === 'timer_stop' || parsed.intent === 'timer_cancel') {
        consumedTextRef.current = fullText;
        lastChunkRef.current = '';
        stopCleanForTimer();
        onSubmitTextRef.current(cleaned, 'voice');
        return;
      }

      if (parsed.intent === 'timer_start' || parsed.intent === 'timer_switch') {
        consumedTextRef.current = fullText;
        lastChunkRef.current = '';
        emitTimerVoice({ micStatus: 'listening', liveTranscript: '', micHint: '' });
        onSubmitTextRef.current(cleaned, 'voice');
        return;
      }

      if (isFinalTrigger) {
        consumedTextRef.current = fullText;
        lastChunkRef.current = '';
        emitTimerVoice({ micStatus: 'listening', liveTranscript: '', micHint: '' });
        if (parsed.intent !== 'unknown' && parsed.data) {
          onSubmitTextRef.current(cleaned, 'voice');
        }
      }
      return;
    }

    if (parsed.intent === 'timer_start') {
      timerModeRef.current = true;
      consumedTextRef.current = fullText;
      lastChunkRef.current = '';
      transcriptRef.current = '';
      autoRestartCountRef.current = 0;
      clearTimers();
      setTranscript('');
      setShowSlowStartHint(false);
      setMode('idle');
      emitTimerVoice({ micStatus: 'listening', liveTranscript: '', micHint: '' });
      onSubmitTextRef.current(cleaned, 'voice');
      return;
    }

    if (isFinalTrigger) {
      submittedRef.current = true;
      transcriptRef.current = '';
      setTranscript('');
      setMode('idle');
      forceReleaseAllRecognizers();
      onSubmitTextRef.current(cleaned, 'voice');
    }
  };

  /**
   * 100% 동기(synchronous) 클릭 스택 안에서 SpeechRecognition.start()를 실행합니다.
   * iOS에서 2회차 이후 WebKit Bug #317741로 무음 버퍼 현상이 이미 확인된 세션에서는
   * 먹통 화면 대신 즉시 아이폰 키보드 받아쓰기(자동 저장) 창을 띄워 연속 음성 기록이 끊기지 않게 합니다.
   */
  const startRecognitionSession = ({ forTimer = false, isAutoRestart = false } = {}) => {
    // iOS에서 이번 앱 세션 중 이미 WebKit 2회차 무음 버그가 감지된 경우 -> 즉시 받아쓰기 자동기록 모드로 오픈
    if (isIOS && iosWebSpeechDeadRef.current && !isAutoRestart) {
      openTextSheetSync({
        asVoiceDictation: true,
        errorMsg: '',
      });
      return;
    }

    const SpeechRecognition = getSpeechRecognitionConstructor();
    forceReleaseAllRecognizers();

    sessionIdRef.current += 1;
    const sessionId = sessionIdRef.current;
    timerModeRef.current = forTimer;
    submittedRef.current = false;
    consumedTextRef.current = '';
    lastChunkRef.current = '';
    transcriptRef.current = '';

    if (!isAutoRestart) {
      autoRestartCountRef.current = 0;
    }

    setVoiceError('');
    setLastErrorCode('');
    setTranscript('');
    setShowSlowStartHint(false);

    if (!SpeechRecognition) {
      if (forTimer) {
        timerModeRef.current = false;
        emitTimerVoice({
          micStatus: 'unsupported',
          liveTranscript: '',
          micHint: '이 브라우저는 음성 인식을 지원하지 않아요. 큰 정지 버튼을 눌러 주세요.',
        });
      } else {
        openTextSheetSync({
          asVoiceDictation: isIOS,
          errorMsg: '이 브라우저는 웹 음성 인식을 지원하지 않아 입력창으로 열었어요.',
        });
      }
      return;
    }

    if (isIOS) {
      ensureIOSPlayAndRecordSession();
      iosCallCountRef.current += 1;
    }
    const currentIOSCallNumber = iosCallCountRef.current;

    if (forTimer) {
      setMode('idle');
      emitTimerVoice({ micStatus: 'starting', liveTranscript: '', micHint: '' });
    } else {
      setListeningPhase('starting');
      setMode('listening');
    }

    const recognition = createRecognizer(SpeechRecognition);

    // iOS 2회차 이상 호출에서 onstart만 켜지고 오디오 버퍼가 전혀 안 들어오는 WebKit Bug #317741 자동 감지 (3.0초)
    const armIOSDeadBufferDetector = () => {
      if (!isIOS || currentIOSCallNumber < 2 || iosDeadMicDetectorRef.current) return;
      iosDeadMicDetectorRef.current = window.setTimeout(() => {
        if (sessionId !== sessionIdRef.current || submittedRef.current) return;
        if (!transcriptRef.current.trim() && !lastChunkRef.current.trim()) {
          iosWebSpeechDeadRef.current = true;
          setIosWebSpeechDead(true);
          saveIOSVoicePref('dictation');
          submittedRef.current = true;
          const wasTimerMode = timerModeRef.current;
          timerModeRef.current = false;
          forceReleaseAllRecognizers();

          if (wasTimerMode) {
            emitTimerVoice({
              micStatus: 'paused',
              liveTranscript: '',
              micHint: '아이폰 연속 음성은 키보드 🎙️ 받아쓰기로 전환됐어요 · 다시 누르면 바로 열립니다',
            });
          }
          setDictationVoiceMode(true);
          setVoiceError(
            '아이폰 iOS 웹 마이크가 2회차 무음 버그에 걸려, 끊김 없는 "키보드 🎙️ 음성 자동기록 모드"로 전환했어요.'
          );
          setMode('text');
        }
      }, 3000);
    };

    const markReady = () => {
      if (sessionId !== sessionIdRef.current) return;
      if (slowHintTimerRef.current) {
        window.clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      setShowSlowStartHint(false);
      if (timerModeRef.current) {
        emitTimerVoice({ micStatus: 'listening', liveTranscript: lastChunkRef.current, micHint: '' });
      } else {
        setListeningPhase((prev) => (prev === 'hearing' ? 'hearing' : 'listening'));
      }
      armIOSDeadBufferDetector();
    };

    recognition.onstart = markReady;
    recognition.onaudiostart = markReady;

    recognition.onspeechstart = () => {
      if (sessionId !== sessionIdRef.current) return;
      if (slowHintTimerRef.current) {
        window.clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      if (iosDeadMicDetectorRef.current) {
        window.clearTimeout(iosDeadMicDetectorRef.current);
        iosDeadMicDetectorRef.current = null;
      }
      setShowSlowStartHint(false);
      if (timerModeRef.current) {
        emitTimerVoice({ micStatus: 'hearing', liveTranscript: lastChunkRef.current, micHint: '' });
      } else {
        setListeningPhase('hearing');
      }
    };

    recognition.onresult = (event) => {
      if (sessionId !== sessionIdRef.current) return;
      if (slowHintTimerRef.current) {
        window.clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      if (iosDeadMicDetectorRef.current) {
        window.clearTimeout(iosDeadMicDetectorRef.current);
        iosDeadMicDetectorRef.current = null;
      }
      setShowSlowStartHint(false);
      autoRestartCountRef.current = 0;

      const pieces = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = (event.results[i]?.[0]?.transcript || '').trim();
        if (piece) pieces.push(piece);
      }
      const fullText = pieces.join(' ').trim();
      if (!fullText) return;

      // 2회차에서도 실제 오디오 인식이 들어왔다면 정상 상태로 유지
      if (isIOS && currentIOSCallNumber >= 2) {
        iosWebSpeechDeadRef.current = false;
        setIosWebSpeechDead(false);
      }

      if (isIOS) {
        if (timerModeRef.current) {
          lastChunkRef.current = fullText;
          emitTimerVoice({ micStatus: 'hearing', liveTranscript: fullText, micHint: '' });
        } else {
          transcriptRef.current = fullText;
          setTranscript(fullText);
          setListeningPhase('hearing');
        }

        if (postSpeechStopTimerRef.current) {
          window.clearTimeout(postSpeechStopTimerRef.current);
        }
        postSpeechStopTimerRef.current = window.setTimeout(() => {
          if (sessionId !== sessionIdRef.current || submittedRef.current) return;
          if (recognitionRef.current && isRunningRef.current) {
            try {
              recognitionRef.current.stop();
            } catch {
              // ignore
            }
          }
          stopFallbackTimerRef.current = window.setTimeout(() => {
            if (sessionId !== sessionIdRef.current || submittedRef.current) return;
            if (timerModeRef.current) {
              finalizeIOSTimerSession(sessionId, { fromNaturalEnd: false });
            } else {
              finalizeNormalSession(sessionId, { fromNaturalEnd: false });
            }
          }, 900);
        }, 2200);
        return;
      }

      if (silenceTimerRef.current) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      const newChunk = extractDeltaText(fullText, consumedTextRef.current);
      const latestIsFinal = Boolean(event.results[event.results.length - 1]?.isFinal);
      if (!newChunk) return;
      lastChunkRef.current = newChunk;

      if (timerModeRef.current) {
        emitTimerVoice({ micStatus: 'hearing', liveTranscript: newChunk, micHint: '' });
      } else {
        transcriptRef.current = newChunk;
        setTranscript(newChunk);
        setListeningPhase('hearing');
      }

      if (latestIsFinal) {
        handleContinuousChunk(sessionId, fullText, newChunk, { isFinalTrigger: true });
        return;
      }

      const quickParsed = parseNaturalInput(newChunk, {
        now: new Date(),
        members: membersRef.current,
        activeBabyName: activeBabyNameRef.current,
        hasActiveTimer: Boolean(activeTimerRef.current) || timerModeRef.current,
      });
      const waitMs =
        quickParsed.intent === 'timer_stop' ||
        quickParsed.intent === 'timer_switch' ||
        quickParsed.intent === 'timer_cancel'
          ? 450
          : quickParsed.intent === 'timer_start' && !timerModeRef.current
          ? 500
          : 1100;

      silenceTimerRef.current = window.setTimeout(() => {
        handleContinuousChunk(sessionId, fullText, newChunk, { isFinalTrigger: true });
      }, waitMs);
    };

    recognition.onnomatch = () => {
      if (sessionId !== sessionIdRef.current) return;
      if (!timerModeRef.current && !transcriptRef.current.trim()) {
        setListeningPhase('no-match');
      }
    };

    recognition.onerror = (event) => {
      if (sessionId !== sessionIdRef.current) return;
      clearTimers();
      isRunningRef.current = false;
      const errCode = event?.error || 'unknown';

      if (timerModeRef.current) {
        if ((errCode === 'aborted' || errCode === 'no-speech') && lastChunkRef.current.trim()) {
          if (isIOS) {
            finalizeIOSTimerSession(sessionId, { fromNaturalEnd: false });
          } else {
            handleContinuousChunk(sessionId, lastChunkRef.current, lastChunkRef.current, {
              isFinalTrigger: true,
            });
          }
          return;
        }
        if (errCode === 'no-speech' && !isIOS) {
          return;
        }
        forceReleaseAllRecognizers();
        timerModeRef.current = false;
        submittedRef.current = true;
        emitTimerVoice({
          micStatus: 'paused',
          liveTranscript: '',
          micHint:
            errCode === 'not-allowed' || errCode === 'service-not-allowed'
              ? '마이크 권한이 차단됐어요. 아래 큰 정지 버튼으로 언제든 저장할 수 있어요.'
              : '여기를 눌러 음성 입력창을 열거나 아래 큰 정지 버튼을 눌러 주세요.',
        });
        return;
      }

      if ((errCode === 'aborted' || errCode === 'no-speech') && transcriptRef.current.trim()) {
        finalizeNormalSession(sessionId, { fromNaturalEnd: false });
        return;
      }

      forceReleaseAllRecognizers();
      submittedRef.current = true;

      if (errCode === 'no-speech') {
        if (isIOS && currentIOSCallNumber >= 2) {
          iosWebSpeechDeadRef.current = true;
          setIosWebSpeechDead(true);
          setDictationVoiceMode(true);
          setVoiceError('아이폰 2회차 마이크 무음 현상이 감지되어 키보드 🎙️ 음성 자동기록 모드로 열었어요.');
          setMode('text');
          return;
        }
        setListeningPhase('no-match');
        return;
      }

      if (errCode === 'aborted' || errCode === 'audio-capture') {
        if (isIOS && currentIOSCallNumber >= 2) {
          iosWebSpeechDeadRef.current = true;
          setIosWebSpeechDead(true);
          setDictationVoiceMode(true);
          setVoiceError('아이폰 마이크 충돌이 감지되어 키보드 🎙️ 음성 자동기록 모드로 열었어요.');
          setMode('text');
          return;
        }
        setLastErrorCode(errCode);
        setListeningPhase('stalled');
        return;
      }

      setLastErrorCode(errCode);
      const msg =
        errCode === 'not-allowed' || errCode === 'service-not-allowed'
          ? isIOS
            ? '마이크 권한이 차단되어 있어요. 아래 아이폰 키보드 🎙️ 마이크를 누르면 권한 없이 바로 자동 기록됩니다.'
            : '마이크 권한이 차단되어 있어요. 브라우저 설정에서 마이크를 허용하거나 텍스트로 입력해 주세요.'
          : errCode === 'network'
          ? '네트워크 문제로 음성 인식이 끊겼어요. 다시 시도하거나 텍스트로 입력해 주세요.'
          : `음성 인식 중 문제가 생겼어요 (${errCode}). 다시 말하거나 텍스트로 입력해 주세요.`;
      setDictationVoiceMode(isIOS);
      setVoiceError(msg);
      setMode('text');
    };

    recognition.onend = () => {
      liveInstancesRef.current.delete(recognition);
      if (sessionId !== sessionIdRef.current) return;
      isRunningRef.current = false;
      clearTimers();

      if (isIOS) {
        if (timerModeRef.current) {
          finalizeIOSTimerSession(sessionId, { fromNaturalEnd: true });
        } else {
          finalizeNormalSession(sessionId, { fromNaturalEnd: true });
        }
        return;
      }

      if (timerModeRef.current && activeTimerRef.current) {
        if (autoRestartCountRef.current < 2) {
          autoRestartCountRef.current += 1;
          autoRestartTimerRef.current = window.setTimeout(() => {
            if (!timerModeRef.current || !activeTimerRef.current) return;
            startRecognitionSession({ forTimer: true, isAutoRestart: true });
          }, 350);
        } else {
          timerModeRef.current = false;
          emitTimerVoice({
            micStatus: 'paused',
            liveTranscript: '',
            micHint: '마이크가 자동 절전됐어요 · 여기를 누르거나 아래 큰 종료 버튼을 사용하세요',
          });
        }
        return;
      }

      finalizeNormalSession(sessionId, { fromNaturalEnd: true });
    };

    try {
      recognitionRef.current = recognition;
      isRunningRef.current = true;
      recognition.start();
    } catch {
      forceReleaseAllRecognizers();
      if (forTimer) {
        timerModeRef.current = false;
        emitTimerVoice({
          micStatus: 'paused',
          liveTranscript: '',
          micHint: '여기를 눌러 마이크를 켜거나 아래 큰 종료 버튼을 사용하세요.',
        });
      } else if (isIOS) {
        iosWebSpeechDeadRef.current = true;
        setIosWebSpeechDead(true);
        openTextSheetSync({
          asVoiceDictation: true,
          errorMsg: '아이폰 키보드 🎙️ 마이크 자동기록 모드로 열었어요.',
        });
      } else {
        submittedRef.current = true;
        setListeningPhase('stalled');
      }
      return;
    }

    slowHintTimerRef.current = window.setTimeout(() => {
      if (sessionId !== sessionIdRef.current || submittedRef.current) return;
      if (!transcriptRef.current.trim() && !lastChunkRef.current.trim()) {
        if (timerModeRef.current) {
          emitTimerVoice({
            micStatus: 'starting',
            liveTranscript: '',
            micHint: '마이크 권한 팝업이 뜨면 "허용"을 눌러주세요.',
          });
        } else {
          setShowSlowStartHint(true);
        }
      }
    }, 3500);
  };

  useImperativeHandle(ref, () => ({
    startForTimer() {
      // 버튼으로 타이머를 시작할 때 이미 iOS 웹 마이크 2회차 버그 상태면 자동 팝업 대신 조용히 대기
      if (isIOS && iosWebSpeechDeadRef.current) {
        emitTimerVoice({
          micStatus: 'paused',
          liveTranscript: '',
          micHint: '여기를 누르면 아이폰 키보드 🎙️ 음성 자동기록 창이 열려요',
        });
        return;
      }
      startRecognitionSession({ forTimer: true, isAutoRestart: false });
    },
    stopTimerMic() {
      stopCleanForTimer();
    },
    toggleTimerMic() {
      if (isIOS && iosWebSpeechDeadRef.current) {
        openTextSheetSync({ asVoiceDictation: true, errorMsg: '' });
        return;
      }
      if (timerModeRef.current && isRunningRef.current) {
        stopCleanForTimer();
      } else {
        startRecognitionSession({ forTimer: true, isAutoRestart: false });
      }
    },
  }));

  const handleStartVoice = () => {
    startRecognitionSession({ forTimer: false, isAutoRestart: false });
  };

  const handleStopAndSubmitVoice = () => {
    if (listeningPhase === 'no-match' || listeningPhase === 'stalled') {
      handleStartVoice();
      return;
    }

    // iOS에서 글자가 안 뜨는 무음 상태일 때 가운데 마이크 원을 누르면 즉시 키보드 🎙️ 자동기록 창으로 전환
    if (isIOS && !transcriptRef.current.trim()) {
      sessionIdRef.current += 1;
      timerModeRef.current = false;
      submittedRef.current = true;
      forceReleaseAllRecognizers();
      iosWebSpeechDeadRef.current = true;
      setIosWebSpeechDead(true);
      openTextSheetSync({
        asVoiceDictation: true,
        errorMsg: '아이폰 키보드 오른쪽 아래 🎙️ 마이크를 눌러 말씀하시면 자동으로 기록됩니다.',
      });
      return;
    }

    const currentSessionId = sessionIdRef.current;
    if (recognitionRef.current && isRunningRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }

    if (stopFallbackTimerRef.current) {
      window.clearTimeout(stopFallbackTimerRef.current);
    }
    stopFallbackTimerRef.current = window.setTimeout(() => {
      finalizeNormalSession(currentSessionId, { fromNaturalEnd: false });
    }, 900);
  };

  const handleCancelListening = () => {
    sessionIdRef.current += 1;
    timerModeRef.current = false;
    submittedRef.current = true;
    transcriptRef.current = '';
    setTranscript('');
    setShowSlowStartHint(false);
    forceReleaseAllRecognizers();
    setMode('idle');
  };

  const handleSwitchToVoiceDictation = () => {
    sessionIdRef.current += 1;
    timerModeRef.current = false;
    submittedRef.current = true;
    transcriptRef.current = '';
    setTranscript('');
    setShowSlowStartHint(false);
    forceReleaseAllRecognizers();
    openTextSheetSync({ asVoiceDictation: isIOS, errorMsg: '' });
  };

  const handleReloadWebMic = () => {
    forceReleaseAllRecognizers();
    window.location.reload();
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    if (dictationAutoSaveTimerRef.current) {
      window.clearTimeout(dictationAutoSaveTimerRef.current);
      dictationAutoSaveTimerRef.current = null;
    }
    const cleaned = textInput.trim();
    if (!cleaned) return;
    onSubmitTextRef.current(cleaned, dictationVoiceMode ? 'voice' : 'text');
    setTextInput('');
    setVoiceError('');
    setMode('idle');
  };

  const liveDictationPreview = useMemo(() => {
    if (mode !== 'text' || !textInput.trim()) return null;
    const parsed = parseNaturalInput(textInput.trim(), {
      now: new Date(),
      members,
      activeBabyName,
      hasActiveTimer: Boolean(activeTimer),
    });
    if (parsed.intent === 'unknown' || !parsed.data) return null;
    return parsed;
  }, [mode, textInput, members, activeBabyName, activeTimer]);

  const isTimerLeft = activeTimer?.type === 'breast_left';
  const phaseLabel =
    listeningPhase === 'starting'
      ? '마이크 연결 중...'
      : listeningPhase === 'hearing'
      ? '음성 인식 중...'
      : listeningPhase === 'no-match'
      ? '음성이 잘 들리지 않았어요'
      : listeningPhase === 'stalled'
      ? '마이크가 잠시 중단됐어요'
      : '듣고 있어요 · 지금 말씀하세요';

  const isRetryNeeded = listeningPhase === 'no-match' || listeningPhase === 'stalled';
  const displayPhrases = activeTimer
    ? [...TIMER_SAMPLE_PHRASES, ...SAMPLE_PHRASES.filter((p) => !TIMER_SAMPLE_PHRASES.includes(p))]
    : SAMPLE_PHRASES;

  return (
    <>
      {/* Listening Overlay Sheet */}
      {mode === 'listening' && (
        <div className="fixed inset-0 z-[60] bg-ink-900/35 backdrop-blur-[2px] flex items-end justify-center">
          <div className="w-full max-w-md bg-white dark:bg-[#241F1D] rounded-t-[32px] px-5 pt-5 pb-10 shadow-2xl animate-sheet-up">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full ${
                    isRetryNeeded
                      ? 'text-butter-600 dark:text-butter-300 bg-butter-50 dark:bg-[#332C1E]'
                      : 'text-peach-600 dark:text-peach-300 bg-peach-50 dark:bg-[#352623]'
                  }`}
                >
                  {phaseLabel}
                </span>
                {activeTimer && (
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                      isTimerLeft
                        ? 'bg-peach-100/80 dark:bg-[#3F2925] text-peach-600 dark:text-peach-300'
                        : 'bg-sky-100/80 dark:bg-[#1E2E3D] text-sky-600 dark:text-sky-300'
                    }`}
                  >
                    {isTimerLeft ? '왼쪽 모유 측정 중' : '오른쪽 모유 측정 중'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleCancelListening}
                className="p-2 rounded-full text-ink-400 hover:bg-cream dark:hover:bg-[#322A27] shrink-0"
                aria-label="음성 입력 취소"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center py-4">
              <div className="relative inline-flex items-center justify-center mb-5">
                {!isRetryNeeded && (
                  <>
                    <span className="absolute w-20 h-20 rounded-full bg-peach-400/40 animate-mic-ripple" />
                    <span className="absolute w-20 h-20 rounded-full bg-peach-400/30 animate-mic-ripple-delayed" />
                  </>
                )}
                <button
                  type="button"
                  onClick={handleStopAndSubmitVoice}
                  className={`relative w-20 h-20 rounded-full text-white flex items-center justify-center shadow-lg active:scale-95 transition ${
                    isRetryNeeded
                      ? 'bg-gradient-to-br from-butter-400 to-peach-500'
                      : 'bg-gradient-to-br from-peach-400 to-peach-600'
                  }`}
                  aria-label={isRetryNeeded ? '다시 말하기' : '말하기 완료'}
                >
                  {isRetryNeeded ? <RotateCcw className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
                </button>
              </div>
              <p className="text-base font-bold text-ink-900 dark:text-[#F5ECE7] min-h-[28px] px-2">
                {transcript
                  ? transcript
                  : listeningPhase === 'starting'
                  ? showSlowStartHint
                    ? '마이크 권한 팝업이 뜨면 "허용"을 눌러주세요.'
                    : '잠시만요, 마이크를 켜고 있어요...'
                  : listeningPhase === 'stalled'
                  ? `마이크가 응답하지 않았어요${lastErrorCode ? ` (${lastErrorCode})` : ''}. 아래 키보드 🎙️ 모드를 이용해 보세요.`
                  : listeningPhase === 'no-match'
                  ? '인식된 음성이 없어요. 다시 말하거나 키보드 🎙️ 모드를 이용해 보세요.'
                  : activeTimer
                  ? '지금 말씀하세요! (예: "모유수유 끝났어")'
                  : '편하게 말씀해 주세요...'}
              </p>
              <p className="text-[11px] text-ink-400 dark:text-[#8E7F79] mt-1.5">
                {activeTimer
                  ? '예: "모유수유 끝났어", "다 먹었어", "오른쪽으로 바꿔"'
                  : '예: "왼쪽 모유수유 시작해", "분유 120미리", "방금 응가했어"'}
              </p>
            </div>

            {activeTimer && onQuickStopTimer && (
              <div className="flex gap-2 mb-2.5">
                <button
                  type="button"
                  onClick={() => {
                    handleCancelListening();
                    onQuickStopTimer();
                  }}
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-peach-500 to-peach-600 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                  <span>{isTimerLeft ? '왼쪽 모유' : '오른쪽 모유'} 종료·저장</span>
                </button>
                {onQuickSwitchTimer && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCancelListening();
                      onQuickSwitchTimer();
                    }}
                    className={`px-3.5 py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1 border active:scale-[0.98] transition shrink-0 ${
                      isTimerLeft
                        ? 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-200 dark:border-[#34506A] text-sky-600 dark:text-sky-300'
                        : 'bg-peach-50 dark:bg-[#382623] border-peach-200 dark:border-[#5A3A33] text-peach-600 dark:text-peach-300'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>반대쪽 전환</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex gap-2 mt-1">
              {isRetryNeeded ? (
                <button
                  type="button"
                  onClick={handleStartVoice}
                  className="flex-1 py-3 rounded-2xl bg-peach-500 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition"
                >
                  <Mic className="w-4 h-4" />
                  <span>다시 말하기</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCancelListening}
                  className="px-5 py-3 rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] text-sm font-bold text-ink-600 dark:text-[#C9BBB4]"
                >
                  취소
                </button>
              )}
              <button
                type="button"
                onClick={handleSwitchToVoiceDictation}
                className="flex-1 py-3 px-3 rounded-2xl bg-peach-50 dark:bg-[#352623] text-xs font-bold text-peach-600 dark:text-peach-300 leading-tight"
              >
                {isIOS || isRetryNeeded ? '키보드 🎙️ 음성 자동기록 모드' : '직접 입력하기'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Text & iPhone Dictation Auto-Save Sheet */}
      {mode === 'text' && (
        <div className="fixed inset-0 z-[60] bg-ink-900/35 backdrop-blur-[2px] flex items-end justify-center">
          <div className="w-full max-w-md bg-white dark:bg-[#241F1D] rounded-t-[32px] px-5 pt-4 pb-8 shadow-2xl animate-sheet-up">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                  {dictationVoiceMode ? '🎙️ 아이폰 음성 받아쓰기' : '한 줄 퀵 입력'}
                </span>
                {dictationVoiceMode && (
                  <button
                    type="button"
                    onClick={() => setAutoSubmitDictation((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition ${
                      autoSubmitDictation
                        ? 'bg-peach-100 dark:bg-[#3F2925] text-peach-600 dark:text-peach-300'
                        : 'bg-cream dark:bg-[#1C1817] text-ink-400 dark:text-[#8E7F79]'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{autoSubmitDictation ? '말 멈추면 자동 기록 ON' : '자동 기록 OFF'}</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('idle');
                  setVoiceError('');
                }}
                className="p-1.5 rounded-full text-ink-400 hover:bg-cream dark:hover:bg-[#322A27]"
                aria-label="입력 창 닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {voiceError && (
              <div className="mb-2.5 rounded-2xl bg-butter-50 dark:bg-[#332C1E] border border-butter-400/50 px-3.5 py-2.5 text-[11px] font-medium text-ink-600 dark:text-[#D9CCAD] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MicOff className="w-4 h-4 text-butter-600 shrink-0" />
                  <span className="leading-snug">{voiceError}</span>
                </div>
                {isIOS && iosWebSpeechDead ? (
                  <button
                    type="button"
                    onClick={handleReloadWebMic}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#2A2422] border border-butter-400/50 text-[11px] font-bold text-peach-600 dark:text-peach-300 active:scale-95 transition"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>웹 마이크 리셋</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      iosWebSpeechDeadRef.current = false;
                      setIosWebSpeechDead(false);
                      handleStartVoice();
                    }}
                    className="shrink-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#2A2422] border border-butter-400/50 text-[11px] font-bold text-peach-600 dark:text-peach-300 active:scale-95 transition"
                  >
                    다시 말하기
                  </button>
                )}
              </div>
            )}

            {isIOS && (
              <div className="mb-2.5 px-3 py-2 rounded-xl bg-sky-50 dark:bg-[#1E2E3D] flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 leading-snug">
                  키보드 오른쪽 아래 <strong>🎙️ 마이크</strong>를 눌러 말씀하세요!
                  {dictationVoiceMode && autoSubmitDictation
                    ? ' 말을 멈추면 전송 버튼 없이 자동 저장돼요.'
                    : ' 권한 팝업 없이 몇 번이든 연속 인식돼요.'}
                </p>
                {iosWebSpeechDead && (
                  <button
                    type="button"
                    onClick={() => {
                      iosWebSpeechDeadRef.current = false;
                      setIosWebSpeechDead(false);
                      saveIOSVoicePref('webspeech');
                      handleStartVoice();
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/90 dark:bg-[#263849] text-[10px] font-bold text-sky-700 dark:text-sky-200"
                  >
                    <Mic className="w-3 h-3" />
                    <span>웹 마이크</span>
                  </button>
                )}
              </div>
            )}

            {liveDictationPreview && (
              <div className="mb-2.5 px-3 py-2 rounded-xl bg-sage-50 dark:bg-[#1C2C25] border border-sage-200 dark:border-[#2F4A3E] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-sage-600 dark:text-sage-400 shrink-0" />
                <p className="text-xs font-bold text-sage-700 dark:text-sage-300 truncate">
                  {liveDictationPreview.summary}
                  {dictationVoiceMode && autoSubmitDictation ? ' · 자동 기록 중...' : ''}
                </p>
              </div>
            )}

            <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                inputMode="text"
                enterKeyHint="send"
                autoComplete="off"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={
                  dictationVoiceMode
                    ? '키보드 🎙️ 마이크를 눌러 바로 말씀하세요'
                    : activeTimer
                    ? '예: 모유수유 끝났어 (키보드 🎙️ 가능)'
                    : '예: 왼쪽 모유 15분 먹었어'
                }
                className="flex-1 rounded-2xl border border-peach-200 dark:border-[#4A3B36] bg-cream dark:bg-[#1C1817] px-4 py-3 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-peach-400"
              />
              <button
                type="submit"
                className="w-12 h-12 rounded-2xl bg-gradient-to-br from-peach-400 to-peach-500 text-white flex items-center justify-center shadow-md active:scale-95 transition shrink-0"
                aria-label="기록하기"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>

            <div className="mt-3">
              <p className="text-[10px] font-semibold text-ink-400 dark:text-[#8E7F79] mb-1.5">
                눌러서 바로 실행하기
              </p>
              <div className="flex flex-wrap gap-1.5">
                {displayPhrases.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      onSubmitTextRef.current(phrase, 'text');
                      setTextInput('');
                      setVoiceError('');
                      setMode('idle');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] text-[11px] font-medium text-ink-600 dark:text-[#C9BBB4] hover:bg-peach-50 hover:border-peach-300 hover:text-peach-600 transition"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Floating Center Mic Button (큰 타이머 화면이 열려 있을 때는 숨김) */}
      {!timerOverlayOpen && (
        <div className="fixed bottom-[calc(78px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-[35] w-full max-w-md pointer-events-none px-4">
          <div className="relative flex items-center justify-center">
            <button
              type="button"
              onClick={handleStartVoice}
              className="pointer-events-auto w-[62px] h-[62px] rounded-full bg-gradient-to-br from-peach-400 to-peach-600 text-white shadow-[0_8px_24px_rgba(244,140,114,0.45)] border-4 border-cream dark:border-[#1C1817] flex items-center justify-center active:scale-95 transition hover:brightness-105"
              aria-label="음성으로 기록하기"
              title="음성으로 기록하기"
            >
              <Mic className="w-7 h-7" strokeWidth={2.3} />
            </button>

            <button
              type="button"
              onClick={() => openTextSheetSync({ asVoiceDictation: false, errorMsg: '' })}
              className="pointer-events-auto absolute right-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/95 dark:bg-[#2A2422]/95 border border-peach-100 dark:border-[#3D3330] shadow-md text-xs font-bold text-ink-600 dark:text-[#E8DDD8] hover:text-peach-600 active:scale-95 transition"
              aria-label="텍스트로 입력하기"
            >
              <Keyboard className="w-4 h-4" />
              <span>입력</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
});

export default VoiceOmnibar;
