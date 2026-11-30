import React, { useState } from 'react';
import { ShieldCheck, Eye, EyeOff, RotateCcw } from 'lucide-react';

interface PatternLockProps {
  value?: number[];
  onChange?: (pattern: number[]) => void;
  readOnly?: boolean;
  canView?: boolean;
}

export const PatternLock: React.FC<PatternLockProps> = ({
  value = [],
  onChange,
  readOnly = false,
  canView = true,
}) => {
  const [selectedDots, setSelectedDots] = useState<number[]>(value);
  const [showPattern, setShowPattern] = useState<boolean>(!readOnly);

  const handleDotClick = (index: number) => {
    if (readOnly || !onChange) return;
    if (selectedDots.includes(index)) return;

    const newDots = [...selectedDots, index];
    setSelectedDots(newDots);
    onChange(newDots);
  };

  const handleReset = () => {
    if (readOnly || !onChange) return;
    setSelectedDots([]);
    onChange([]);
  };

  // Convert dot index (0-8) to (x, y) coordinates for SVG lines
  const getCoordinates = (index: number) => {
    const row = Math.floor(index / 3);
    const col = index % 3;
    // 3x3 in a 240x240 box: center points at 40, 120, 200
    return {
      x: 40 + col * 80,
      y: 40 + row * 80,
    };
  };

  const dots = Array.from({ length: 9 }, (_, i) => i);
  const currentPattern = readOnly ? value : selectedDots;

  return (
    <div className="flex flex-col items-center bg-slate-950/80 p-4 rounded-2xl border border-slate-800 select-none">
      <div className="flex items-center justify-between w-full max-w-[240px] mb-2 px-1">
        <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          نمط القفل (3×3)
        </span>
        <div className="flex items-center gap-2">
          {readOnly && canView && (
            <button
              type="button"
              onClick={() => setShowPattern(!showPattern)}
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 py-0.5 px-1.5 rounded hover:bg-slate-800 transition"
              title={showPattern ? 'إخفاء النمط' : 'إظهار النمط'}
            >
              {showPattern ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-amber-400" />}
              <span>{showPattern ? 'إخفاء' : 'كشف'}</span>
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 py-0.5 px-1.5 rounded hover:bg-slate-800 transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>مسح</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative w-[240px] h-[240px] bg-slate-900 rounded-xl border border-slate-800/80 flex items-center justify-center overflow-hidden shadow-inner">
        {/* Draw lines between points */}
        {showPattern && currentPattern.length > 1 && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
            {currentPattern.slice(1).map((dot, idx) => {
              const start = getCoordinates(currentPattern[idx]);
              const end = getCoordinates(dot);
              return (
                <line
                  key={`line-${idx}`}
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="#10b981"
                  strokeWidth="4"
                  strokeLinecap="round"
                  className="opacity-80"
                />
              );
            })}
          </svg>
        )}

        {/* 3x3 Grid Dots */}
        <div className="grid grid-cols-3 gap-10 z-20">
          {dots.map((dotIndex) => {
            const isSelected = currentPattern.includes(dotIndex);
            const orderIndex = currentPattern.indexOf(dotIndex) + 1;

            return (
              <button
                key={dotIndex}
                type="button"
                disabled={readOnly}
                onClick={() => handleDotClick(dotIndex)}
                className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                  readOnly ? 'cursor-default' : 'cursor-pointer hover:scale-110 active:scale-95'
                } ${
                  isSelected && showPattern
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-lg shadow-emerald-500/40 ring-4 ring-emerald-500/20'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-400 ring-1 ring-slate-700/60'
                }`}
              >
                {isSelected && showPattern ? (
                  <span className="text-xs font-black">{orderIndex}</span>
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                )}
              </button>
            );
          })}
        </div>

        {/* Obscured overlay if hidden */}
        {readOnly && !showPattern && (
          <div className="absolute inset-0 bg-slate-900/90 backdrop-blur-xs flex flex-col items-center justify-center z-30 p-4 text-center">
            <ShieldCheck className="w-8 h-8 text-slate-500 mb-1" />
            <span className="text-xs text-slate-400 font-medium">النمط محمي ومشفر للأمان</span>
            {canView ? (
              <button
                type="button"
                onClick={() => setShowPattern(true)}
                className="mt-2 text-xs bg-slate-800 hover:bg-slate-700 text-emerald-400 font-semibold px-3 py-1 rounded-lg border border-slate-700 transition"
              >
                اضغط للاطلاع (مصرح لك)
              </button>
            ) : (
              <span className="text-[11px] text-slate-500 mt-1">غير مصرح بعرض رمز فتح الجهاز للموظف</span>
            )}
          </div>
        )}
      </div>

      <div className="mt-2 text-center">
        {currentPattern.length > 0 ? (
          <span className="text-[11px] text-slate-400">
            تم تسجيل {currentPattern.length} نقاط في النمط
          </span>
        ) : (
          <span className="text-[11px] text-slate-500">
            {!readOnly ? 'اضغط على النقاط بالتتابع لرسم النمط' : 'لا يوجد نمط مسجل'}
          </span>
        )}
      </div>
    </div>
  );
};
