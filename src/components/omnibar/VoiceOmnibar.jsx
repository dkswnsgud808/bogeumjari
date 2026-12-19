import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Keyboard, Send, X } from 'lucide-react';

const SAMPLE_PHRASES = [
  '왼쪽 모유수유 시작해',
  '모유수유 끝났어',
  '왼쪽 모유 15분 먹었어',
  '분유 120미리 10분 동안 먹임',
  '방금 응가 많이 했어',
  '12월 21일부터 23일까지 아빠 스키캠프',
  '오늘 첫 뒤집기 성공',
];

function getSpeechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function VoiceOmnibar({ onSubmitText }) {
  const [mode, setMode] = useState('idle'); // 'idle' | 'listening' | 'text'
  const [transcript, setTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);
  const transcriptRef = useRef('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (mode === 'text') {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [mode]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const stopRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const handleStartVoice = () => {
    const SpeechRecognition = getSpeechRecognitionConstructor();
    setVoiceError('');
    setTranscript('');
    transcriptRef.current = '';

    if (!SpeechRecognition) {
      setVoiceError('이 브라우저는 음성 인식을 지원하지 않아 텍스트 입력으로 열었어요.');
      setMode('text');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'ko-KR';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setMode('listening');
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += piece;
          } else {
            interim += piece;
          }
        }
        const combined = (finalText || interim).trim();
        transcriptRef.current = combined;
        setTranscript(combined);
      };

      recognition.onerror = (event) => {
        const msg =
          event.error === 'not-allowed' || event.error === 'service-not-allowed'
            ? '마이크 권한이 차단되어 있어요. 텍스트 입력을 이용해 주세요.'
            : event.error === 'no-speech'
            ? '음성이 들리지 않았어요. 다시 말씀하거나 입력해 주세요.'
            : '음성 인식 중 문제가 생겼어요. 텍스트 입력으로 열었어요.';
        setVoiceError(msg);
        recognitionRef.current = null;
        setMode('text');
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        const captured = transcriptRef.current.trim();
        if (captured) {
          onSubmitText(captured, 'voice');
          setTranscript('');
          transcriptRef.current = '';
          setMode('idle');
        } else {
          setMode((prev) => (prev === 'listening' ? 'idle' : prev));
        }
      };

      recognitionRef.current = recognition;
      setMode('listening');
      recognition.start();
    } catch {
      setVoiceError('음성 인식을 시작하지 못했어요. 텍스트 입력으로 이용해 주세요.');
      setMode('text');
    }
  };

  const handleStopAndSubmitVoice = () => {
    stopRecognition();
  };

  const handleCancelListening = () => {
    transcriptRef.current = '';
    setTranscript('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setMode('idle');
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    onSubmitText(cleaned, 'text');
    setTextInput('');
    setVoiceError('');
    setMode('idle');
  };

  return (
    <>
      {/* Listening Overlay Sheet */}
      {mode === 'listening' && (
        <div className="fixed inset-0 z-40 bg-ink-900/35 backdrop-blur-[2px] flex items-end justify-center">
          <div className="w-full max-w-md bg-white dark:bg-[#241F1D] rounded-t-[32px] px-5 pt-5 pb-10 shadow-2xl animate-sheet-up">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-peach-600 dark:text-peach-300 bg-peach-50 dark:bg-[#352623] px-3 py-1 rounded-full">
                듣고 있어요 (ko-KR)
              </span>
              <button
                type="button"
                onClick={handleCancelListening}
                className="p-2 rounded-full text-ink-400 hover:bg-cream dark:hover:bg-[#322A27]"
                aria-label="음성 입력 취소"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center py-4">
              <div className="relative inline-flex items-center justify-center mb-5">
                <span className="absolute w-20 h-20 rounded-full bg-peach-400/40 animate-mic-ripple" />
                <span className="absolute w-20 h-20 rounded-full bg-peach-400/30 animate-mic-ripple-delayed" />
                <button
                  type="button"
                  onClick={handleStopAndSubmitVoice}
                  className="relative w-20 h-20 rounded-full bg-gradient-to-br from-peach-400 to-peach-600 text-white flex items-center justify-center shadow-lg active:scale-95 transition"
                  aria-label="말하기 완료"
                >
                  <Mic className="w-8 h-8" />
                </button>
              </div>
              <p className="text-base font-bold text-ink-900 dark:text-[#F5ECE7] min-h-[28px]">
                {transcript || '편하게 말씀해 주세요...'}
              </p>
              <p className="text-[11px] text-ink-400 dark:text-[#8E7F79] mt-1.5">
                예: &ldquo;왼쪽 모유 15분 먹었어&rdquo;, &ldquo;방금 응가했어&rdquo;
              </p>
            </div>

            <div className="flex gap-2 mt-2">
              <button
                type="button"
                onClick={handleCancelListening}
                className="flex-1 py-3 rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] text-sm font-bold text-ink-600 dark:text-[#C9BBB4]"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  handleCancelListening();
                  setMode('text');
                }}
                className="flex-1 py-3 rounded-2xl bg-peach-50 dark:bg-[#352623] text-sm font-bold text-peach-600 dark:text-peach-300"
              >
                직접 입력하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Text Quick Input Sheet */}
      {mode === 'text' && (
        <div className="fixed inset-0 z-40 bg-ink-900/35 backdrop-blur-[2px] flex items-end justify-center">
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
              <div className="mb-3 rounded-2xl bg-butter-50 dark:bg-[#332C1E] border border-butter-400/50 px-3.5 py-2 text-[11px] font-medium text-ink-600 dark:text-[#D9CCAD] flex items-center gap-2">
                <MicOff className="w-4 h-4 text-butter-600 shrink-0" />
                <span>{voiceError}</span>
              </div>
            )}

            <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="예: 왼쪽 모유 15분 먹었어"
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
                {SAMPLE_PHRASES.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      onSubmitText(phrase, 'text');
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

      {/* Persistent Floating Center Mic Button + Compact Text Pill */}
      <div className="fixed bottom-[78px] left-1/2 -translate-x-1/2 z-30 w-full max-w-md pointer-events-none px-4">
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
            onClick={() => {
              setVoiceError('');
              setMode('text');
            }}
            className="pointer-events-auto absolute right-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/95 dark:bg-[#2A2422]/95 border border-peach-100 dark:border-[#3D3330] shadow-md text-xs font-bold text-ink-600 dark:text-[#E8DDD8] hover:text-peach-600 active:scale-95 transition"
            aria-label="텍스트로 입력하기"
          >
            <Keyboard className="w-4 h-4" />
            <span>입력</span>
          </button>
        </div>
      </div>
    </>
  );
}
