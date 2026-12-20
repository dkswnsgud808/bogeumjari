import React, { useState } from 'react';
import { Milk, Smile, HeartHandshake, Minus, Plus } from 'lucide-react';
import { fromLocalDateTimeInput, toLocalDateTimeInput } from '../../utils/dateUtils.js';
import BreastTimerCard from './BreastTimerCard.jsx';
import TimelineList from './TimelineList.jsx';

const FORMULA_PRESETS = [60, 80, 100, 120, 140, 160, 180, 200];
const DURATION_PRESETS = [5, 10, 15, 20];
const POOP_CONDITIONS = ['보통', '황금변', '묽음', '단단함', '녹변'];
const POOP_AMOUNTS = [
  { value: '적음', label: '양 적음' },
  { value: '보통', label: '보통' },
  { value: '많음', label: '양 많음' },
];

export default function RecordTab({
  activeBabyId,
  activeTimer,
  feedings,
  diapers,
  onSaveTimer,
  onStartTimer = null,
  onExpandTimer = null,
  onCancelTimer = null,
  onFinishTimer = null,
  onAddFeeding,
  onAddDiaper,
  onEditFeeding,
  onDeleteFeeding,
  onEditDiaper,
  onDeleteDiaper,
}) {
  const [entryMode, setEntryMode] = useState('formula'); // 'breast' | 'formula' | 'diaper'

  // Breast manual state
  const [breastSide, setBreastSide] = useState('breast_left');
  const [breastDuration, setBreastDuration] = useState(15);
  const [breastTime, setBreastTime] = useState(() => toLocalDateTimeInput());
  const [breastMemo, setBreastMemo] = useState('');

  // Formula state
  const [formulaMl, setFormulaMl] = useState(120);
  const [formulaDuration, setFormulaDuration] = useState(10);
  const [formulaTime, setFormulaTime] = useState(() => toLocalDateTimeInput());
  const [formulaMemo, setFormulaMemo] = useState('');

  // Diaper state
  const [poopCondition, setPoopCondition] = useState('보통');
  const [poopAmount, setPoopAmount] = useState('보통');
  const [poopTime, setPoopTime] = useState(() => toLocalDateTimeInput());
  const [poopMemo, setPoopMemo] = useState('');

  const handleSaveBreast = (e) => {
    e.preventDefault();
    onAddFeeding({
      type: breastSide,
      durationMinutes: Math.max(1, Number(breastDuration) || 10),
      startedAt: fromLocalDateTimeInput(breastTime),
      memo: breastMemo,
      source: 'manual',
    });
    setBreastMemo('');
    setBreastTime(toLocalDateTimeInput());
  };

  const handleSaveFormula = (e) => {
    e.preventDefault();
    onAddFeeding({
      type: 'formula',
      amountMl: Math.max(10, Number(formulaMl) || 100),
      durationMinutes: Math.max(0, Number(formulaDuration) || 0),
      startedAt: fromLocalDateTimeInput(formulaTime),
      memo: formulaMemo,
      source: 'manual',
    });
    setFormulaMemo('');
    setFormulaTime(toLocalDateTimeInput());
  };

  const handleSaveDiaper = (e) => {
    e.preventDefault();
    onAddDiaper({
      type: 'poop',
      condition: poopCondition,
      amount: poopAmount,
      recordedAt: fromLocalDateTimeInput(poopTime),
      memo: poopMemo,
      source: 'manual',
    });
    setPoopMemo('');
    setPoopTime(toLocalDateTimeInput());
  };

  const handleQuickPoop = () => {
    onAddDiaper({
      type: 'poop',
      condition: poopCondition,
      amount: poopAmount,
      recordedAt: new Date().toISOString(),
      memo: poopMemo,
      source: 'manual',
    });
    setPoopMemo('');
    setPoopTime(toLocalDateTimeInput());
  };

  return (
    <div className="space-y-4">
      {/* Live Breastfeeding Timer */}
      <BreastTimerCard
        activeBabyId={activeBabyId}
        activeTimer={activeTimer}
        onSaveTimer={onSaveTimer}
        onStartTimer={onStartTimer}
        onExpandTimer={onExpandTimer}
        onCancelTimer={onCancelTimer}
        onFinishTimer={onFinishTimer}
        onCompleteTimer={onAddFeeding}
      />

      {/* Manual Entry Card */}
      <section className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E] space-y-4">
        {/* Segmented Control */}
        <div className="grid grid-cols-3 gap-1.5 bg-cream dark:bg-[#1C1817] p-1.5 rounded-2xl border border-peach-100/70 dark:border-[#3A312E]">
          {[
            { id: 'formula', label: '분유', icon: Milk },
            { id: 'breast', label: '모유 수동', icon: HeartHandshake },
            { id: 'diaper', label: '응가', icon: Smile },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = entryMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEntryMode(tab.id)}
                className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  active
                    ? 'bg-white dark:bg-[#2E2725] text-peach-600 dark:text-peach-300 shadow-sm'
                    : 'text-ink-400 dark:text-[#8E7F79] hover:text-ink-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Formula Form */}
        {entryMode === 'formula' && (
          <form onSubmit={handleSaveFormula} className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-ink-600 dark:text-[#C9BBB4]">분유량 (ml)</label>
                <span className="text-lg font-bold text-lavender-600 dark:text-lavender-400 tabular-nums">
                  {formulaMl}ml
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormulaMl((v) => Math.max(10, Number(v) - 10))}
                  className="w-11 h-11 rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] flex items-center justify-center text-ink-600 dark:text-[#D9CBC4] active:scale-95 transition"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min="10"
                  max="500"
                  value={formulaMl}
                  onChange={(e) => setFormulaMl(Number(e.target.value))}
                  className="flex-1 text-center rounded-2xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] py-2.5 text-base font-bold text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-lavender-400"
                />
                <button
                  type="button"
                  onClick={() => setFormulaMl((v) => Math.min(500, Number(v) + 10))}
                  className="w-11 h-11 rounded-2xl bg-cream dark:bg-[#1C1817] border border-peach-100 dark:border-[#3D3330] flex items-center justify-center text-ink-600 dark:text-[#D9CBC4] active:scale-95 transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {FORMULA_PRESETS.map((ml) => (
                  <button
                    key={ml}
                    type="button"
                    onClick={() => setFormulaMl(ml)}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                      formulaMl === ml
                        ? 'bg-lavender-50 dark:bg-[#2A243A] border-lavender-400 text-lavender-600 dark:text-lavender-400'
                        : 'bg-cream dark:bg-[#1C1817] border-peach-100/70 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                    }`}
                  >
                    {ml}ml
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                  소요 시간 (분)
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={formulaDuration}
                  onChange={(e) => setFormulaDuration(e.target.value)}
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-sm text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-lavender-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                  수유 시각
                </label>
                <input
                  type="datetime-local"
                  value={formulaTime}
                  onChange={(e) => setFormulaTime(e.target.value)}
                  className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-2.5 py-2 text-xs text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-lavender-400"
                />
              </div>
            </div>

            <input
              type="text"
              value={formulaMemo}
              onChange={(e) => setFormulaMemo(e.target.value)}
              placeholder="메모 (예: 트림 잘 함)"
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-lavender-400"
            />

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-lavender-400 hover:bg-lavender-600 text-white font-bold text-sm shadow-sm active:scale-[0.98] transition"
            >
              분유 기록 저장
            </button>
          </form>
        )}

        {/* Breast Manual Form */}
        {entryMode === 'breast' && (
          <form onSubmit={handleSaveBreast} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBreastSide('breast_left')}
                className={`py-2.5 rounded-2xl text-sm font-bold border transition ${
                  breastSide === 'breast_left'
                    ? 'bg-peach-50 dark:bg-[#362623] border-peach-400 text-peach-600 dark:text-peach-300'
                    : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                }`}
              >
                왼쪽 모유
              </button>
              <button
                type="button"
                onClick={() => setBreastSide('breast_right')}
                className={`py-2.5 rounded-2xl text-sm font-bold border transition ${
                  breastSide === 'breast_right'
                    ? 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-400 text-sky-600 dark:text-sky-300'
                    : 'bg-cream dark:bg-[#1C1817] border-peach-100 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                }`}
              >
                오른쪽 모유
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                수유 시간 (분)
              </label>
              <div className="grid grid-cols-4 gap-1.5 mb-2">
                {DURATION_PRESETS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setBreastDuration(min)}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      Number(breastDuration) === min
                        ? 'bg-peach-50 dark:bg-[#362623] border-peach-400 text-peach-600 dark:text-peach-300'
                        : 'bg-cream dark:bg-[#1C1817] border-peach-100/70 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                    }`}
                  >
                    {min}분
                  </button>
                ))}
              </div>
              <input
                type="number"
                min="1"
                max="120"
                value={breastDuration}
                onChange={(e) => setBreastDuration(e.target.value)}
                className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm font-bold text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-peach-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                수유 시작 시각
              </label>
              <input
                type="datetime-local"
                value={breastTime}
                onChange={(e) => setBreastTime(e.target.value)}
                className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-xs text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-peach-400"
              />
            </div>

            <input
              type="text"
              value={breastMemo}
              onChange={(e) => setBreastMemo(e.target.value)}
              placeholder="메모 (선택)"
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-peach-400"
            />

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-peach-500 hover:bg-peach-600 text-white font-bold text-sm shadow-sm active:scale-[0.98] transition"
            >
              모유 수유 기록 저장
            </button>
          </form>
        )}

        {/* Diaper Form */}
        {entryMode === 'diaper' && (
          <form onSubmit={handleSaveDiaper} className="space-y-3.5">
            <button
              type="button"
              onClick={handleQuickPoop}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-sage-400 to-sage-600 text-white font-bold text-sm shadow-md active:scale-[0.98] transition flex items-center justify-center gap-2"
            >
              <Smile className="w-5 h-5" />
              <span>방금 응가했어요 (즉시 기록)</span>
            </button>

            <div>
              <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                양 선택
              </label>
              <div className="grid grid-cols-3 gap-2">
                {POOP_AMOUNTS.map((opt) => {
                  const selected = poopAmount === opt.value;
                  const activeStyle =
                    opt.value === '많음'
                      ? 'bg-peach-50 dark:bg-[#382623] border-peach-400 text-peach-600 dark:text-peach-300'
                      : opt.value === '적음'
                      ? 'bg-sky-50 dark:bg-[#1E2E3D] border-sky-400 text-sky-600 dark:text-sky-300'
                      : 'bg-sage-50 dark:bg-[#1C2C25] border-sage-400 text-sage-600 dark:text-sage-400';
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPoopAmount(opt.value)}
                      className={`py-2 rounded-2xl text-xs font-bold border transition ${
                        selected
                          ? `${activeStyle} shadow-sm`
                          : 'bg-cream dark:bg-[#1C1817] border-peach-100/70 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1.5">
                상태 선택
              </label>
              <div className="flex flex-wrap gap-1.5">
                {POOP_CONDITIONS.map((cond) => (
                  <button
                    key={cond}
                    type="button"
                    onClick={() => setPoopCondition(cond)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      poopCondition === cond
                        ? 'bg-sage-50 dark:bg-[#1C2C25] border-sage-400 text-sage-600 dark:text-sage-400'
                        : 'bg-cream dark:bg-[#1C1817] border-peach-100/70 dark:border-[#3D3330] text-ink-600 dark:text-[#B5A59E]'
                    }`}
                  >
                    {cond}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ink-600 dark:text-[#C9BBB4] mb-1">
                시간 직접 지정
              </label>
              <input
                type="datetime-local"
                value={poopTime}
                onChange={(e) => setPoopTime(e.target.value)}
                className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-xs text-ink-900 dark:text-[#F5ECE7] focus:outline-none focus:ring-2 focus:ring-sage-400"
              />
            </div>

            <input
              type="text"
              value={poopMemo}
              onChange={(e) => setPoopMemo(e.target.value)}
              placeholder="상태 메모 (예: 옷에 살짝 묻음)"
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7] placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-sage-400"
            />

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-sage-50 dark:bg-[#1C2C25] border border-sage-400 text-sage-600 dark:text-sage-400 font-bold text-sm active:scale-[0.98] transition"
            >
              선택한 시간으로 응가 저장
            </button>
          </form>
        )}
      </section>

      {/* Unified Timeline */}
      <TimelineList
        feedings={feedings}
        diapers={diapers}
        onEditFeeding={onEditFeeding}
        onDeleteFeeding={onDeleteFeeding}
        onEditDiaper={onEditDiaper}
        onDeleteDiaper={onDeleteDiaper}
      />
    </div>
  );
}
