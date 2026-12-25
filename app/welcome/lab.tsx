"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { motion, equation, equations, type labOptions } from "@/lib/lab";

function MotionGraph({ v, a, t }: { v: number; a: number; t: number }) {
  const { velocity, distance } = motion(v, a, t);
  const end = 58 + t * 52;
  const y = (speed: number) => 242 - speed * 192 / Math.max(10, velocity);
  return <svg viewBox="0 0 540 292" role="img" aria-label="速度时间图，阴影面积表示位移" className="w-full text-brand">
    <path d={`M58 242 V${y(v)} H${end} V242Z`} fill="currentColor" opacity=".23"/>
    <path d={`M58 ${y(v)} H${end} V${y(velocity)}Z`} fill="currentColor" opacity=".1"/>
    <path d="M58 22V242H509" fill="none" stroke="var(--ink-2)" strokeWidth="2" />
    <path d={`M58 ${y(v)} H${end} V${y(velocity)} M${end} ${y(velocity)} V242`} fill="none" stroke="currentColor" strokeDasharray="5 5"/>
    <path d={`M58 ${y(v)} L${end} ${y(velocity)}`} stroke="currentColor" strokeWidth="4"/>
    <circle cx={end} cy={y(velocity)} r="6" fill="currentColor"/>
    <g fill="currentColor" className="text-lg">
      <text x="70" y="24">速度 (m/s)</text><text x="45" y={y(v) + 5} textAnchor="end">{v}</text>
      <text x={end} y={y(velocity) - 13} textAnchor="middle">{velocity}</text>
      <text x={end} y="269" textAnchor="middle">{t} s</text>
      <text x="30" y="269">0</text>
    </g>
    <desc>位移为 {distance} 米</desc>
  </svg>;
}

export function LearningLab({ initial }: { initial: ReturnType<typeof labOptions> }) {
  const [physics, switchMode] = useState(initial.physics);
  const [q, setQ] = useState(initial.q);
  const [v, setV] = useState(initial.v);
  const [a, setA] = useState(initial.a);
  const [t, setT] = useState(initial.t);
  const [share, setShare] = useState("");
  const [guess, setGuess] = useState("");
  const [checked, setChecked] = useState(false);
  const { question, operation, intermediate, solution } = equation(equations[q]);
  const url = physics ? `?lab=motion&v=${v}&a=${a}&t=${t}` : `?lab=math&q=${q}`;
  const distance = motion(v, a, t).distance;
  const sliders = [
    { name: "初速度", value: v, unit: "m/s", change: setV, max: 6, step: 1 },
    { name: "加速度", value: a, unit: "m/s²", change: setA, max: 6, step: 0.5 },
    { name: "时间", value: t, unit: "s", change: setT, max: 8, step: 1 },
  ];
  function resetQuestion() {
    setGuess("");
    setChecked(false);
    setShare("");
  }
  return <section id="tools" tabIndex={-1} aria-label="互动练习" className="border-b border-rule bg-paper py-10 lg:py-16">
    <div className="site-width">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold sm:text-3xl">换个条件，再试一次</h2>
          <p className="mt-2 text-ink-2">预设互动练习，按公式即时验算。试做记录只留在本页。</p>
        </div>
        <div role="group" aria-label="练习科目" className="grid w-full grid-cols-2 gap-2 sm:w-auto">
          {["数学 · 分步解题", "物理 · 运动实验"].map((name, i) => <Button key={name} className="px-2 sm:px-4"
            aria-pressed={physics === !!i} variant={physics === !!i ? "default" : "outline"}
            onClick={() => { if (physics !== !!i) { switchMode(!!i); resetQuestion(); } }}>{name}</Button>)}
        </div>
      </div>
      <div className="grid overflow-hidden rounded-lg border border-rule bg-surface lg:grid-cols-[7fr_5fr]">
        <div className="paper-grid flex min-w-0 flex-col justify-center border-b border-rule p-5 sm:p-9 lg:border-r lg:border-b-0">
          {physics ? <>
            <h3 className="text-xl font-semibold">加速度减半，位移也会减半吗？</h3>
            <MotionGraph v={v} a={a} t={t} />
            <div className="grid gap-1 sm:grid-cols-3 sm:gap-4">
              {sliders.map(({ name, value, max, unit, step, change }) => <label key={name} className="font-medium">
                {name} <span className="text-brand tabular-nums">{value} {unit}</span>
                <input className="block h-11 w-full accent-brand" type="range" aria-label={name} max={max} min="0"
                  step={step} value={value} aria-valuetext={value + " " + unit}
                  onChange={e => { change(+e.target.value); setChecked(false); setShare(""); }}/>
              </label>)}
            </div>
          </> : <>
            <p className="font-medium text-brand">一元一次方程 · 第 {q + 1} 题</p>
            <h3 className="my-8 text-center text-3xl font-semibold tabular-nums">{question}</h3>
            {q === 0 ? <p className="text-center">有人写成 3x = 9 − 6。这一步哪里出了错？</p>
              : <p className="text-center">先消去常数项，再看 x 的系数。</p>}
            <div className="mt-8 flex flex-wrap justify-center gap-2">
              {["原题", "换数字", "负系数"].map((name, i) => <Button key={name} variant={q === i ? "default" : "outline"}
                aria-pressed={q === i} onClick={() => { if (i !== q) { setQ(i); resetQuestion(); } }}>{name}</Button>)}
            </div>
          </>}
        </div>
        <div key={physics ? "motion" : q} className="demo-sheet min-w-0 space-y-4 p-5 sm:p-9">
          <form onSubmit={event => { event.preventDefault(); setChecked(true); }}>
            <label className="block font-medium" htmlFor="guess">{physics ? "先预测这段时间内的位移" : "算一算，x 等于多少？"}</label>
            <div className="mt-3 flex items-center gap-3">
              <input id="guess" type="number" step="any" required value={guess} className="field min-w-0"
                onChange={e => { setGuess(e.target.value); setChecked(false); }} />
              {physics && "m"}<Button>核对答案</Button>
            </div>
            <p role="status" className="mt-3 font-medium text-brand empty:mt-0">
              {checked && (Number(guess) === (physics ? distance : solution)
                ? "解答正确！换一个条件再试试。" : "再试一次，或展开下面的提示。")}
            </p>
          </form>
          <details className="border-t border-rule">
            <summary className="cursor-pointer py-3 font-medium text-brand">给我提示</summary>
            {physics ? "图线下方的面积就是位移。试着拆成矩形和三角形。" : operation + "，让等号两边保持相等。"}
          </details>
          <details className="border-t border-rule">
            <summary className="cursor-pointer py-3 font-medium text-brand">逐步解析</summary>
            {physics ? <div className="space-y-2">
              <p>初速度贡献 {v} × {t} = {v * t} m。</p>
              <p>加速部分贡献 ½ × {a} × {t}² = {a * t * t / 2} m。</p>
              <p className="font-semibold">总位移 {distance} m</p>
              <p>加速度减半后是 {motion(v, a / 2, t).distance} m。初速度贡献的位移不变。</p>
            </div> : <div className="space-y-2">
              <p>{operation}，得到 {intermediate}。</p>
              <p>两边同时除以 {equations[q][0]}，得到 x = {solution}。</p>
              <p>代回检验，{equations[q][0]} × ({solution}) + ({equations[q][1]}) = {equations[q][2]}。</p>
            </div>}
          </details>
          <Button variant="outline" onClick={() => setShare(location.origin + "/welcome" + url + "#tools")}>分享这道题</Button>
          {share && <label className="block text-sm text-ink-2">复制公开题目链接
            <input className="field mt-2" readOnly value={share} onFocus={e => e.target.select()}/></label>}
        </div>
      </div>
    </div>
  </section>;
}
