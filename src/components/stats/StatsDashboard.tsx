import React, { useMemo } from 'react';
import type { Chapter, DailyStat, Work } from '../../types/models';
import { getTodayKey } from '../../db/database';

interface Props {
  works: Work[];
  allChapters: Chapter[];
  currentWorkChapters: Chapter[];
  dailyStats: DailyStat[];
  dailyGoal: number;
}

export const StatsDashboard: React.FC<Props> = ({
  works,
  allChapters,
  currentWorkChapters,
  dailyStats,
  dailyGoal,
}) => {
  const todayKey = getTodayKey();

  const totalChars = useMemo(
    () => allChapters.reduce((sum, c) => sum + c.charCountWithSpace, 0),
    [allChapters]
  );

  const todayChars = useMemo(
    () => dailyStats.find((d) => d.date === todayKey)?.charsWritten ?? 0,
    [dailyStats, todayKey]
  );

  // Calculate consecutive writing streak
  const streak = useMemo(() => {
    const map = new Map(dailyStats.map((d) => [d.date, d.charsWritten]));
    let count = 0;
    const now = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(now.getTime() - i * 86400000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      if ((map.get(key) ?? 0) > 0) {
        count++;
      } else if (i === 0) {
        // Today might not have writing yet; check yesterday
        continue;
      } else {
        break;
      }
    }
    return count;
  }, [dailyStats]);

  // Last 30 days series
  const last30Days = useMemo(() => {
    const map = new Map(dailyStats.map((d) => [d.date, d.charsWritten]));
    const now = new Date();
    const arr: { date: string; label: string; chars: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      arr.push({
        date: key,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        chars: map.get(key) ?? 0,
      });
    }
    return arr;
  }, [dailyStats]);

  const maxDaily = Math.max(dailyGoal, ...last30Days.map((d) => d.chars), 1000);
  const sortedWorkChaps = useMemo(
    () => [...currentWorkChapters].sort((a, b) => a.order - b.order),
    [currentWorkChapters]
  );
  const maxChapChars = Math.max(...sortedWorkChaps.map((c) => c.charCountWithSpace), 1000);

  return (
    <div className="flex-1 overflow-y-auto p-6" style={{ backgroundColor: 'var(--bg-paper)' }}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="pb-3 border-b" style={{ borderColor: 'var(--border-line)' }}>
          <h1 className="text-base font-semibold">집필 통계 대시보드</h1>
        </div>

        {/* Summary metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <MetricBox label="총 작품 수" value={`${works.length}편`} />
          <MetricBox label="총 회차 수" value={`${allChapters.length}화`} />
          <MetricBox label="총 글자수" value={`${totalChars.toLocaleString()}자`} />
          <MetricBox
            label="오늘 쓴 글자수"
            value={`${todayChars.toLocaleString()}자`}
            sub={`목표 ${dailyGoal.toLocaleString()}자 (${Math.min(100, Math.round((todayChars / Math.max(1, dailyGoal)) * 100))}%)`}
          />
          <MetricBox label="연속 집필" value={`${streak}일`} accent />
        </div>

        {/* Last 30 days bar chart */}
        <div className="p-4 border rounded-[2px]" style={{ borderColor: 'var(--border-line)' }}>
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold">최근 30일 일별 집필량</span>
            <span style={{ color: 'var(--text-muted)' }}>
              점선: 일일 목표 ({dailyGoal.toLocaleString()}자)
            </span>
          </div>
          <svg viewBox="0 0 600 170" className="w-full h-44">
            {/* Goal reference line */}
            {dailyGoal > 0 && (
              <line
                x1={0}
                x2={600}
                y1={145 - (dailyGoal / maxDaily) * 130}
                y2={145 - (dailyGoal / maxDaily) * 130}
                stroke="var(--accent)"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
            )}
            {last30Days.map((d, idx) => {
              const h = (d.chars / maxDaily) * 130;
              const x = idx * 20 + 3;
              const y = 145 - h;
              const reached = d.chars >= dailyGoal && dailyGoal > 0;
              return (
                <g key={d.date}>
                  <rect
                    x={x}
                    y={y}
                    width={13}
                    height={Math.max(1, h)}
                    fill={reached ? 'var(--accent)' : 'var(--text-muted)'}
                    opacity={d.chars > 0 ? 0.85 : 0.18}
                  >
                    <title>{`${d.date}: ${d.chars.toLocaleString()}자`}</title>
                  </rect>
                  {idx % 5 === 0 && (
                    <text x={x + 6} y={162} textAnchor="middle" fontSize="9" fill="var(--text-subtle)">
                      {d.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Chapter word count bar chart */}
        <div className="p-4 border rounded-[2px]" style={{ borderColor: 'var(--border-line)' }}>
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold">현재 작품 회차별 글자수 ({sortedWorkChaps.length}화)</span>
            <span style={{ color: 'var(--text-muted)' }}>공백 포함 기준</span>
          </div>
          {sortedWorkChaps.length === 0 ? (
            <div className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              회차가 없습니다.
            </div>
          ) : (
            <div className="space-y-1.5 text-xs">
              {sortedWorkChaps.map((ch) => {
                const pct = Math.max(2, Math.round((ch.charCountWithSpace / maxChapChars) * 100));
                return (
                  <div key={ch.id} className="flex items-center gap-3">
                    <span className="w-36 truncate" style={{ color: 'var(--text-main)' }}>
                      {ch.title}
                    </span>
                    <div className="flex-1 h-3 rounded-[1px]" style={{ backgroundColor: 'var(--bg-sidebar)' }}>
                      <div
                        className="h-full rounded-[1px]"
                        style={{ width: `${pct}%`, backgroundColor: 'var(--text-main)' }}
                      />
                    </div>
                    <span className="w-16 text-right text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {ch.charCountWithSpace.toLocaleString()}자
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const MetricBox: React.FC<{ label: string; value: string; sub?: string; accent?: boolean }> = ({
  label,
  value,
  sub,
  accent,
}) => (
  <div
    className="p-3 border rounded-[2px]"
    style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
  >
    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
      {label}
    </div>
    <div
      className="text-lg font-bold mt-1"
      style={{ color: accent ? 'var(--accent)' : 'var(--text-main)' }}
    >
      {value}
    </div>
    {sub && (
      <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-subtle)' }}>
        {sub}
      </div>
    )}
  </div>
);
