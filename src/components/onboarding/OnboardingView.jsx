import React, { useState, useRef } from 'react';
import { Home, Sparkles, Upload, Heart, Sun, Moon } from 'lucide-react';
import { toLocalDateString } from '../../utils/dateUtils.js';

export default function OnboardingView({ isDark, onToggleTheme, onComplete, onImportJson }) {
  const today = toLocalDateString();
  const [familyName, setFamilyName] = useState('');
  const [babyName, setBabyName] = useState('');
  const [birthDate, setBirthDate] = useState(today);
  const [gender, setGender] = useState('unknown');
  const [birthTime, setBirthTime] = useState('');
  const [birthWeightKg, setBirthWeightKg] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!babyName.trim()) {
      setError('아기 이름 또는 태명을 입력해 주세요.');
      return;
    }
    if (!birthDate) {
      setError('생년월일을 선택해 주세요.');
      return;
    }
    setError('');
    onComplete({
      familyName,
      babyInput: {
        name: babyName,
        birthDate,
        gender,
        birthTime,
        birthWeightKg,
      },
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportJson(String(reader.result || ''));
        setError('');
      } catch (err) {
        setError(err.message || '백업 파일을 불러오지 못했습니다.');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="min-h-[100dvh] bg-[#FAF3EC] dark:bg-[#141110] flex justify-center transition-colors">
      <div className="w-full max-w-md min-h-[100dvh] bg-cream dark:bg-[#1C1817] shadow-xl px-5 py-6 flex flex-col justify-between transition-colors">
        <div>
          {/* Top-right Theme Toggle */}
          <div className="flex justify-end mb-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#2A2422] border border-peach-100 dark:border-[#3D3330] text-xs font-bold text-ink-600 dark:text-[#E8DDD8] shadow-sm"
              aria-label="테마 전환"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-butter-400" /> : <Moon className="w-3.5 h-3.5 text-lavender-600" />}
              <span>{isDark ? '라이트' : '다크'}</span>
            </button>
          </div>

          {/* Welcome Header (vertically centered stack) */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-3xl bg-gradient-to-br from-peach-100 to-peach-400 shadow-md shadow-peach-100 dark:shadow-black/40 mb-3">
              <Home className="w-8 h-8 text-white" strokeWidth={2.2} />
            </div>
            <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-peach-50 dark:bg-[#2E2220] text-peach-600 dark:text-peach-300 text-xs font-semibold mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>보금자리 첫 시작</span>
            </div>
            <h1 className="text-2xl font-bold text-ink-900 dark:text-[#F5ECE7] tracking-tight">
              우리 가족 &amp; 아기 등록
            </h1>
            <p className="text-sm text-ink-600 dark:text-[#B5A59E] mt-1.5 leading-relaxed">
              등록한 정보는 언제든 설정에서 수정하거나<br />
              둘째·셋째 아기를 추가할 수 있어요.
            </p>
          </div>

          {/* Onboarding Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E] space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                  우리 가족 이름 <span className="font-normal text-ink-400 dark:text-[#8E7F79]">(선택)</span>
                </label>
                <input
                  type="text"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="예: 행복한 우리집"
                  className="w-full rounded-2xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-4 py-3 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-peach-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                  아기 이름 또는 태명 <span className="text-peach-600">*</span>
                </label>
                <input
                  type="text"
                  value={babyName}
                  onChange={(e) => {
                    setBabyName(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="예: 서준이, 하은이"
                  required
                  className="w-full rounded-2xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-4 py-3 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-peach-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                  생년월일 <span className="text-peach-600">*</span>
                </label>
                <input
                  type="date"
                  value={birthDate}
                  max={today}
                  onChange={(e) => setBirthDate(e.target.value)}
                  required
                  className="w-full rounded-2xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-4 py-3 text-sm text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-peach-400"
                />
              </div>
            </div>

            <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E] space-y-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-400 dark:text-[#9D8E87]">
                <Heart className="w-3.5 h-3.5 text-peach-400" />
                <span>선택 입력 정보</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-2">
                  성별
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'boy', label: '남아', active: 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-400 text-sky-600 dark:text-sky-300' },
                    { value: 'girl', label: '여아', active: 'bg-peach-50 dark:bg-[#3A2825] border-peach-400 text-peach-600 dark:text-peach-300' },
                    { value: 'unknown', label: '비공개', active: 'bg-lavender-50 dark:bg-[#2A243A] border-lavender-400 text-lavender-600 dark:text-lavender-400' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setGender(opt.value)}
                      className={`py-2.5 rounded-2xl border text-sm font-medium transition ${
                        gender === opt.value
                          ? `${opt.active} shadow-sm`
                          : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                    출생 시간
                  </label>
                  <input
                    type="time"
                    value={birthTime}
                    onChange={(e) => setBirthTime(e.target.value)}
                    className="w-full rounded-2xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-peach-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                    출생 몸무게 (kg)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.3"
                    max="10"
                    value={birthWeightKg}
                    onChange={(e) => setBirthWeightKg(e.target.value)}
                    placeholder="예: 3.25"
                    className="w-full rounded-2xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-peach-400"
                  />
                </div>
              </div>
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-800/60 rounded-2xl px-4 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-peach-400 to-peach-500 text-white font-bold text-base shadow-lg shadow-peach-100 dark:shadow-black/40 active:scale-[0.99] transition"
            >
              보금자리 육아 수첩 시작하기
            </button>
          </form>
        </div>

        <div className="pt-6 text-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-400 dark:text-[#9D8E87] hover:text-peach-600 transition py-2 px-3 rounded-xl"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>기존 JSON 백업 파일 불러오기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
