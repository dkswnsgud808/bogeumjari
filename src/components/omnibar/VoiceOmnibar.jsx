import React, { useState, useRef, useEffect, useMemo, useImperativeHandle } from 'react';
import { flushSync } from 'react-dom';
import { Mic, MicOff, Keyboard, Send, X, RotateCcw, Square, ArrowLeftRight } from 'lucide-react';
import { parseNaturalInput } from '../../services/voiceParser.js';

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

/**
 * iOS Safari / 홈 화면 PWA(WebKit Bug #317741)에서 2회차 이후 webkitSpeechRecognition 호출 시
 * 주황색 마이크 표시만 켜지고 오디오 버퍼가 전달되지 않는 현상을 깨우기 위해
 * getUserMedia 오디오 스트림을 짧게 열었다가 즉시 모든 트랙을 닫아 AVAudioSession을 재활성화합니다.
 */
async function wakeIOSAudioSession() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return false;
  }
  let timeoutId = null;
  try {
    const stream = await Promise.race([
      navigator.mediaDevices.getUserMedia({ audio: true }),
      new Promise((_, reject) => {
        timeoutId = window.setTimeout(() => reject(new Error('gum-timeout')), 1500);
      }),
    ]);
    if (timeoutId) window.clearTimeout(timeoutId);
    if (stream && typeof stream.getTracks === 'function') {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop error
        }
      });
    }
    // CoreAudio가 getUserMedia 탭을 완전히 반환할 수 있도록 짧은 안정화 대기
    await new Promise((resolve) => {
      window.setTimeout(resolve, 90);
    });
    return true;
  } catch {
    if (timeoutId) window.clearTimeout(timeoutId);
    return false;
  }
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
  const [showReconnectHint, setShowReconnectHint] = useState(false);

  const recognitionRef = useRef(null);
  const liveInstancesRef = useRef(new Set());
  const isRunningRef = useRef(false);
  const hasUsedIOSMicOnceRef = useRef(false);
  const skipGumPrimeRef = useRef(false);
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
  const silentBufferHintTimerRef = useRef(null);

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

  const openTextModeWithFocus = () => {
    try {
      flushSync(() => {
        setVoiceError('');
        setMode('text');
      });
      inputRef.current?.focus();
    } catch {
      setVoiceError('');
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
    if (silentBufferHintTimerRef.current) {
      window.clearTimeout(silentBufferHintTimerRef.current);
      silentBufferHintTimerRef.current = null;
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
   * 아직 onend로 자연 종료되지 않고 남아 있는 모든 SpeechRecognition 인스턴스를
   * 빠짐없이 abort()하여 SFSpeechRecognizer 독점 마이크 락이 절대 남지 않게 합니다.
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

  // 아이폰 화면 잠금 / 앱 전환 시 오디오 세션 데드락 방지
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
      setShowReconnectHint(false);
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
      // 타임아웃 등 강제 종료 시에는 반드시 abort()까지 호출해 SFSpeechRecognizer 락 해제
      forceReleaseAllRecognizers();
    }

    const captured = transcriptRef.current.trim();
    if (captured) {
      transcriptRef.current = '';
      setTranscript('');
      setShowReconnectHint(false);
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

  // 비-iOS(안드로이드/데스크톱) 연속 모드 전용 발화 처리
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
      setShowReconnectHint(false);
      setMode('idle');
      emitTimerVoice({ micStatus: 'listening', liveTranscript: '', micHint: '' });
      onSubmitTextRef.current(cleaned, 'voice');
      return;
    }

    if (isFinalTrigger) {
      submittedRef.current = true;
      transcriptRef.current = '';
      setTranscript('');
      setShowReconnectHint(false);
      setMode('idle');
      forceReleaseAllRecognizers();
      onSubmitTextRef.current(cleaned, 'voice');
    }
  };

  const startRecognitionSession = async ({
    forTimer = false,
    isAutoRestart = false,
    forcePrime = false,
  } = {}) => {
    const SpeechRecognition = getSpeechRecognitionConstructor();
    // 이전 세션 잔여 인스턴스를 100% abort()해 SFSpeechRecognizer 락 완전 해제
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
    setShowReconnectHint(false);

    if (!SpeechRecognition) {
      if (forTimer) {
        timerModeRef.current = false;
        emitTimerVoice({
          micStatus: 'unsupported',
          liveTranscript: '',
          micHint: '이 브라우저는 음성 인식을 지원하지 않아요. 큰 정지 버튼을 눌러 주세요.',
        });
      } else {
        setVoiceError('이 브라우저는 음성 인식을 지원하지 않아 텍스트 입력으로 열었어요.');
        setMode('text');
      }
      return;
    }

    if (forTimer) {
      setMode('idle');
      emitTimerVoice({ micStatus: 'starting', liveTranscript: '', micHint: '' });
    } else {
      setListeningPhase('starting');
      setMode('listening');
    }

    // iOS 2회차 이후 호출 시 getUserMedia로 비활성화된 AVAudioSession 캡처 파이프라인을 먼저 깨움 (WebKit Bug #317741 대응)
    const shouldPrimeIOS =
      isIOS && !skipGumPrimeRef.current && (hasUsedIOSMicOnceRef.current || forcePrime);
    if (shouldPrimeIOS) {
      await wakeIOSAudioSession();
      if (sessionId !== sessionIdRef.current) return;
    }

    const recognition = createRecognizer(SpeechRecognition);
    const startedAtMs = Date.now();

    const scheduleIOSSilentBufferCheck = () => {
      if (!isIOS || silentBufferHintTimerRef.current) return;
      silentBufferHintTimerRef.current = window.setTimeout(() => {
        if (sessionId !== sessionIdRef.current || submittedRef.current) return;
        if (!transcriptRef.current.trim() && !lastChunkRef.current.trim()) {
          if (timerModeRef.current) {
            emitTimerVoice({
              micStatus: 'listening',
              liveTranscript: '',
              micHint: '말씀해도 반응이 없으면 여기를 한 번 더 눌러 마이크 신호를 재연결해 주세요',
            });
          } else {
            setShowReconnectHint(true);
          }
        }
      }, 4200);
    };

    const markReady = () => {
      if (sessionId !== sessionIdRef.current) return;
      hasUsedIOSMicOnceRef.current = true;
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
      scheduleIOSSilentBufferCheck();
    };

    recognition.onstart = markReady;
    recognition.onaudiostart = markReady;

    recognition.onspeechstart = () => {
      if (sessionId !== sessionIdRef.current) return;
      hasUsedIOSMicOnceRef.current = true;
      if (slowHintTimerRef.current) {
        window.clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      if (silentBufferHintTimerRef.current) {
        window.clearTimeout(silentBufferHintTimerRef.current);
        silentBufferHintTimerRef.current = null;
      }
      setShowSlowStartHint(false);
      setShowReconnectHint(false);
      if (timerModeRef.current) {
        emitTimerVoice({ micStatus: 'hearing', liveTranscript: lastChunkRef.current, micHint: '' });
      } else {
        setListeningPhase('hearing');
      }
    };

    recognition.onresult = (event) => {
      if (sessionId !== sessionIdRef.current) return;
      hasUsedIOSMicOnceRef.current = true;
      if (slowHintTimerRef.current) {
        window.clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      if (silentBufferHintTimerRef.current) {
        window.clearTimeout(silentBufferHintTimerRef.current);
        silentBufferHintTimerRef.current = null;
      }
      setShowSlowStartHint(false);
      setShowReconnectHint(false);
      autoRestartCountRef.current = 0;

      const pieces = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = (event.results[i]?.[0]?.transcript || '').trim();
        if (piece) pieces.push(piece);
      }
      const fullText = pieces.join(' ').trim();
      if (!fullText) return;

      // iOS 경로: 자연스러운 onend 종료를 우선 기다리고, 지연 시 stop() -> abort() 순으로 확실히 해제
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
        }, 2400);
        return;
      }

      // 비-iOS 연속(continuous) 경로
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

      // 비동기 getUserMedia 직후 start()에서 제스처 만료로 service-not-allowed가 뜬 경우 다음 탭부터 동기 시작
      if (
        shouldPrimeIOS &&
        (errCode === 'not-allowed' || errCode === 'service-not-allowed') &&
        Date.now() - startedAtMs < 600
      ) {
        skipGumPrimeRef.current = true;
        forceReleaseAllRecognizers();
        submittedRef.current = true;
        if (timerModeRef.current) {
          timerModeRef.current = false;
          emitTimerVoice({
            micStatus: 'paused',
            liveTranscript: '',
            micHint: '마이크가 재정렬됐어요 · 한 번 더 누르면 바로 켜집니다',
          });
        } else {
          setLastErrorCode('');
          setListeningPhase('stalled');
        }
        return;
      }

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
              : '여기를 눌러 마이크를 다시 켜거나 아래 큰 정지 버튼을 눌러 주세요.',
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
        setListeningPhase('no-match');
        return;
      }

      if (errCode === 'aborted' || errCode === 'audio-capture') {
        setLastErrorCode(errCode);
        setListeningPhase('stalled');
        return;
      }

      setLastErrorCode(errCode);
      const msg =
        errCode === 'not-allowed' || errCode === 'service-not-allowed'
          ? isIOS
            ? '마이크 권한이 차단되어 있어요. Safari 주소창 왼쪽 아이콘 → 웹 사이트 설정 → 마이크 → "허용"으로 바꾸거나, 아래 키보드 마이크(🎙️)로 바로 말씀하세요.'
            : '마이크 권한이 차단되어 있어요. 브라우저 설정에서 마이크를 허용하거나 텍스트로 입력해 주세요.'
          : errCode === 'network'
          ? '네트워크 문제로 음성 인식이 끊겼어요. 다시 시도하거나 텍스트로 입력해 주세요.'
          : `음성 인식 중 문제가 생겼어요 (${errCode}). 다시 말하거나 텍스트로 입력해 주세요.`;
      setVoiceError(msg);
      setMode('text');
    };

    recognition.onend = () => {
      liveInstancesRef.current.delete(recognition);
      if (sessionId !== sessionIdRef.current) return;
      isRunningRef.current = false;
      clearTimers();

      if (isIOS) {
        hasUsedIOSMicOnceRef.current = true;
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
      if (shouldPrimeIOS) {
        skipGumPrimeRef.current = true;
      }
      forceReleaseAllRecognizers();
      if (forTimer) {
        timerModeRef.current = false;
        emitTimerVoice({
          micStatus: 'paused',
          liveTranscript: '',
          micHint: '여기를 눌러 마이크를 켜거나 아래 큰 종료 버튼을 사용하세요.',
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
      startRecognitionSession({ forTimer: true, isAutoRestart: false });
    },
    stopTimerMic() {
      stopCleanForTimer();
    },
    toggleTimerMic() {
      if (timerModeRef.current && isRunningRef.current) {
        // 이미 켜져 있는데 아직 인식된 글자가 없으면 오디오 세션을 깨워 즉시 재연결
        if (isIOS && !lastChunkRef.current.trim()) {
          startRecognitionSession({ forTimer: true, isAutoRestart: false, forcePrime: true });
        } else {
          stopCleanForTimer();
        }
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
      startRecognitionSession({ forTimer: false, isAutoRestart: false, forcePrime: true });
      return;
    }

    // iOS에서 글자가 하나도 안 뜨는 무음 버퍼 상태일 때 가운데 마이크 버튼을 누르면 즉시 오디오 재연결
    if (isIOS && !transcriptRef.current.trim()) {
      startRecognitionSession({ forTimer: false, isAutoRestart: false, forcePrime: true });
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
    setShowReconnectHint(false);
    forceReleaseAllRecognizers();
    setMode('idle');
  };

  const handleSwitchToTextInput = () => {
    sessionIdRef.current += 1;
    timerModeRef.current = false;
    submittedRef.current = true;
    transcriptRef.current = '';
    setTranscript('');
    setShowSlowStartHint(false);
    setShowReconnectHint(false);
    forceReleaseAllRecognizers();
    openTextModeWithFocus();
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    onSubmitTextRef.current(cleaned, 'text');
    setTextInput('');
    setVoiceError('');
    setMode('idle');
  };

  const isTimerLeft = activeTimer?.type === 'breast_left';
  const phaseLabel =
    listeningPhase === 'starting'
      ? '마이크 연결 중...'
      : listeningPhase === 'hearing'
      ? '음성 인식 중...'
      : listeningPhase === 'no-match'
      ? '음성이 잘 들리지 않았어요'
      : listeningPhase === 'stalled'
      ? '마이크 다시 준비됨'
      : '듣고 있어요 · 지금 말씀하세요';

  const isRetryNeeded = listeningPhase === 'no-match' || listeningPhase === 'stalled';
  const displayPhrases = activeTimer
    ? [...TIMER_SAMPLE_PHRASES, ...SAMPLE_PHRASES.filter((p) => !TIMER_SAMPLE_PHRASES.includes(p))]
    : SAMPLE_PHRASES;

  return (
    <>
      {/* Listening Overlay Sheet */}
      {mode === 'listening' && (
        <div className="fixed inset-0 z-50 bg-ink-900/35 backdrop-blur-[2px] flex items-end justify-center">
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
                  aria-label={isRetryNeeded ? '다시 말하기' : '말하기 완료 또는 재연결'}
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
                  ? `마이크를 재정렬했어요${lastErrorCode ? ` (${lastErrorCode})` : ''}. 아래 '다시 말하기'를 누르면 바로 인식됩니다.`
                  : listeningPhase === 'no-match'
                  ? '인식된 음성이 없어요. 버튼을 눌러 다시 말씀해 주세요.'
                  : activeTimer
                  ? '지금 말씀하세요! (예: "모유수유 끝났어")'
                  : '편하게 말씀해 주세요...'}
              </p>
              {showReconnectHint && !transcript ? (
                <p className="text-xs font-bold text-peach-600 dark:text-peach-300 mt-1.5">
                  말씀해도 글자가 안 뜨면 위 마이크 원을 한 번 눌러 신호를 재연결해 주세요
                </p>
              ) : (
                <p className="text-[11px] text-ink-400 dark:text-[#8E7F79] mt-1.5">
                  {activeTimer
                    ? '예: "모유수유 끝났어", "다 먹었어", "오른쪽으로 바꿔"'
                    : '예: "왼쪽 모유수유 시작해", "분유 120미리", "방금 응가했어"'}
                </p>
              )}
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
                  onClick={() =>
                    startRecognitionSession({ forTimer: false, isAutoRestart: false, forcePrime: true })
                  }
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
                onClick={handleSwitchToTextInput}
                className="flex-1 py-3 px-3 rounded-2xl bg-peach-50 dark:bg-[#352623] text-xs font-bold text-peach-600 dark:text-peach-300 leading-tight"
              >
                {isIOS || isRetryNeeded ? '키보드 마이크로 말하기 (권한 팝업 없음)' : '직접 입력하기'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Text Quick Input Sheet */}
      {mode === 'text' && (
        <div className="fixed inset-0 z-50 bg-ink-900/35 backdrop-blur-[2px] flex items-end justify-center">
          <div className="w-full max-w-md bg-white dark:bg-[#241F1D] rounded-t-[32px] px-5 pt-4 pb-8 shadow-2xl animate-sheet-up">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                한 줄 퀵 입력
              </span>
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
              <div className="mb-3 rounded-2xl bg-butter-50 dark:bg-[#332C1E] border border-butter-400/50 px-3.5 py-2.5 text-[11px] font-medium text-ink-600 dark:text-[#D9CCAD] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MicOff className="w-4 h-4 text-butter-600 shrink-0" />
                  <span className="leading-snug">{voiceError}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    startRecognitionSession({ forTimer: false, isAutoRestart: false, forcePrime: true })
                  }
                  className="shrink-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#2A2422] border border-butter-400/50 text-[11px] font-bold text-peach-600 dark:text-peach-300 active:scale-95 transition"
                >
                  다시 말하기
                </button>
              </div>
            )}

            {isIOS && (
              <p className="mb-2 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#1E2E3D] text-[11px] font-medium text-sky-700 dark:text-sky-300">
                아이폰 키보드 오른쪽 아래 🎙️ 마이크를 누르면 권한 팝업 없이 100% 음성 입력됩니다.
              </p>
            )}

            <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={activeTimer ? '예: 모유수유 끝났어 (키보드 마이크도 가능)' : '예: 왼쪽 모유 15분 먹었어'}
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
                눌러서 바로 테스트해보기
              </p>
              <div className="flex flex-wrap gap-1.5">
                {displayPhrases.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      onSubmitTextRef.current(phrase, 'text');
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
              onClick={openTextModeWithFocus}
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
