"use client";
import { useId, useState, useRef, type PointerEvent } from "react";
import { RotateCcw } from "lucide-react";
import type { Diagram } from "@/lib/exam";
import { MathText } from "./math";

type Point = Diagram["a"];
const modes = { length: "坐标与模长", division: "中点与分点", sum: "向量相加" };
const example: Diagram = { a: [-2, 1], b: [4, -3], mode: "length" };
const fmt = (v: number) => (v < 0 ? "(" + v + ")" : String(v));
const pair = ([x, y]: number[]) => "(" + x + ", " + y + ")";
function fraction(n: number, d: number) {
  if (n % d === 0) return String(n / d);
  for (let f = d; f > 1; f--) if (n % f === 0 && d % f === 0) return fraction(n / f, d / f);
  return (n < 0 ? "-" : "") + "\\frac{" + Math.abs(n) + "}{" + d + "}";
}
type Handle = "a" | "b";
function Graph({
  a,
  b,
  mode,
  step = 1,
  parts = 2,
  onMove,
}: Diagram & { onMove: (key: Handle, point: Point) => void }) {
  const id = useId().replaceAll(":", "");
  const drag = useRef<{ key: Handle; pointer: number; start: Point; anchor: Point; spacing: number } | null>(null);
  const sum = mode === "sum";
  const t = step / parts;
  const p: Point = sum ? [a[0] + b[0], a[1] + b[1]] : [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  const limit = Math.max(8, ...p.map(Math.abs));
  const unit = 126 / limit;
  const pos = ([x, y]: Point): Point => [199 + x * unit, 160 - y * unit];
  const origin: Point = [0, 0];
  function cursor(e: PointerEvent<SVGCircleElement>): Point | null {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return null;
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return [x, y];
  }
  function startDrag(e: PointerEvent<SVGCircleElement>) {
    if (!e.isPrimary || e.button !== 0 || drag.current) return;
    const at = cursor(e);
    if (!at) return;
    const distance = (v: Point) => Math.hypot(pos(v)[0] - at[0], pos(v)[1] - at[1]);
    const key = distance(a) <= distance(b) ? "a" : "b";
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { key, pointer: e.pointerId, start: at, anchor: key === "a" ? a : b, spacing: unit };
  }
  function moveDrag(e: PointerEvent<SVGCircleElement>) {
    const active = drag.current;
    if (!active || active.pointer !== e.pointerId) return;
    const at = cursor(e);
    if (!at) return;
    const { anchor, start, key, spacing } = active;
    const snap = (n: number) => Math.max(-8, Math.min(8, Math.round(n)));
    const point: Point = [
      snap(anchor[0] + (at[0] - start[0]) / spacing),
      snap(anchor[1] - (at[1] - start[1]) / spacing),
    ];
    const current = key === "a" ? a : b;
    if (point[0] !== current[0] || point[1] !== current[1]) onMove(key, point);
  }
  function mark(value: Point, label: string, color: string, offset: number) {
    const [x, y] = pos(value);
    return (
      <g fill={color}>
        <circle cx={x} cy={y} r="4.5" stroke="var(--surface)" strokeWidth="2" />
        <text
          x={x + 8}
          y={y + offset}
          className="text-sm font-semibold"
          stroke="var(--surface)"
          strokeWidth="3"
          paintOrder="stroke"
        >
          {label}
        </text>
      </g>
    );
  }
  function line(start: Point, end: Point, style: "main" | "help") {
    const [x1, y1] = pos(start),
      [x2, y2] = pos(end);
    return (
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={style === "help" ? "var(--ink-3)" : "var(--brand)"}
        strokeDasharray={style === "help" ? "5 4" : undefined}
        strokeWidth={style === "help" ? 1.5 : 2.5}
        markerEnd={style === "main" && Math.hypot(x1 - x2, y1 - y2) > 20 ? "url(#" + id + "-arrow)" : undefined}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 398 320"
      role="img"
      aria-label={modes[mode] + "，A" + pair(a) + "，B" + pair(b)}
      className="block w-full rounded-lg bg-surface"
    >
      <defs>
        <pattern id={id + "-grid"} x="199" y="160" width={unit} height={unit} patternUnits="userSpaceOnUse">
          <path d={"M " + unit + " 0 H 0 V " + unit} fill="none" stroke="var(--notebook-line)" strokeWidth="1.2" />
        </pattern>
        <marker id={id + "-arrow"} markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
          <path d="M0 0 L7 3 L0 6 L2 3Z" fill="var(--brand)" />
        </marker>
      </defs>
      <rect x="1" y="1" width="396" height="318" fill={"url(#" + id + "-grid)"} />
      <path
        d="M14 160 H384 l-6 -4 m6 4 l-6 4 M199 305 V12 l-4 6 m4 -6 l4 6"
        stroke="var(--ink-3)"
        strokeWidth="1.1"
        fill="none"
      />
      <g className="text-xs" fill="var(--ink-2)">
        <text x="376" y="151">
          x
        </text>
        <text x="207" y="17">
          y
        </text>
        <text x="185" y="176">
          O
        </text>
        <text x={199 + unit} textAnchor="middle" y="176">
          1
        </text>
      </g>
      {sum ? (
        <>
          {line(a, p, "help")}
          {line(b, p, "help")}
          {line(origin, a, "main")}
          {line(origin, b, "main")}
          {line(origin, p, "main")}
        </>
      ) : (
        <>
          {mode === "length" && (
            <>
              {line(a, [b[0], a[1]], "help")}
              {line([b[0], a[1]], b, "help")}
            </>
          )}
          {line(a, b, "main")}
        </>
      )}
      {mode === "division" &&
        Array.from({ length: parts - 1 }, (_, i) => {
          const ratio = (i + 1) / parts;
          const [cx, cy] = pos([a[0] + ratio * (b[0] - a[0]), a[1] + ratio * (b[1] - a[1])]);
          return <circle key={i} cx={cx} cy={cy} r="2.5" fill="var(--brand)" stroke="var(--surface)" />;
        })}
      {mark(a, "A", "var(--brand)", -9)}
      {mark(b, "B", "var(--brand)", 17)}
      {mode !== "length" && mark(p, sum ? "C" : "P", "var(--success)", -9)}
      {[a, b].map((value, i) => {
        const [cx, cy] = pos(value);
        return (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={31}
            fill="transparent"
            className="touch-none cursor-grab active:cursor-grabbing"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onLostPointerCapture={(e) => {
              if (drag.current?.pointer === e.pointerId) drag.current = null;
            }}
          />
        );
      })}
    </svg>
  );
}

export function VectorLab({ initial = example }: { initial?: Diagram }) {
  const [data, set] = useState(initial);
  const { a, b, mode, parts = 2, step = 1 } = data;
  const x = b[0] - a[0],
    y = b[1] - a[1];
  const square = x * x + y * y;
  const summary =
    mode === "sum"
      ? [
          "从原点分别指向 A、B，补出平行四边形。",
          "$\\overrightarrow{OC}=\\overrightarrow{OA}+\\overrightarrow{OB}=" +
            pair([a[0] + b[0], a[1] + b[1]]) +
            "$",
        ]
      : mode === "division"
        ? [
            "从 A 向 B 走全程的 " + step + "/" + parts + "。先算位移，再加回起点。",
            "$P=A+\\frac{" +
              step +
              "}{" +
              parts +
              "}\\overrightarrow{AB}=(" +
              fraction(a[0] * parts + step * x, parts) +
              "," +
              fraction(a[1] * parts + step * y, parts) +
              ")$",
          ]
        : [
            "用终点坐标减起点坐标，再用勾股定理求长度。",
            "$\\overrightarrow{AB}=(" +
              b[0] +
              "-" +
              fmt(a[0]) +
              "," +
              b[1] +
              "-" +
              fmt(a[1]) +
              ")=" +
              pair([x, y]) +
              "$",
            "$|\\overrightarrow{AB}|=\\sqrt{" +
              fmt(x) +
              "^2+" +
              fmt(y) +
              "^2}=\\sqrt{" +
              square +
              "}" +
              (Number.isInteger(Math.sqrt(square)) ? "=" : "\\approx ") +
              Number(Math.sqrt(square).toFixed(2)) +
              "$",
          ];
  return (
    <div className="overflow-hidden rounded-xl border border-rule bg-surface">
      <div className="flex flex-wrap items-center gap-x-4 border-b border-rule px-4 sm:px-6">
        {(["length", "division", "sum"] as const).map((m) => (
          <button
            key={m}
            aria-pressed={mode === m}
            onClick={() => set({ ...data, mode: m })}
            className="min-h-11 border-b-2 border-transparent text-sm font-medium text-ink-2 transition-colors aria-pressed:border-brand aria-pressed:text-brand"
          >
            {modes[m]}
          </button>
        ))}
        <button
          className="ml-auto inline-flex min-h-11 items-center gap-1 text-sm text-ink-2"
          onClick={() => set(initial)}
        >
          <RotateCcw className="size-4" />
          复位
        </button>
      </div>
      <div className="grid items-center gap-3 p-3 sm:gap-7 sm:p-6 lg:grid-cols-2">
        <div>
          <Graph {...data} onMove={(key, value) => set((previous) => ({ ...previous, [key]: value }))} />
          <p className="mt-2 text-center text-sm text-ink-2">
            {square === 0
              ? "A、B 重合。拖动重合点可移开 A，也可用滑杆分开两点。"
              : "拖动 A、B 两点或调节滑杆，每格为 1。"}
          </p>
        </div>
        <div className="min-w-0 space-y-4 px-1">
          <div className="grid grid-cols-2 gap-x-6">
            {(["a", "b"] as const).map((key) => (
              <div key={key}>
                <p className="tabular font-semibold text-brand">
                  {key.toUpperCase()} {pair(data[key])}
                </p>
                {([0, 1] as const).map((i) => (
                  <label key={i} className="flex min-h-11 items-center gap-2">
                    <span className="text-sm text-ink-2">{i ? "y" : "x"}</span>
                    <input
                      aria-label={key.toUpperCase() + (i ? " 纵坐标" : " 横坐标")}
                      className="h-11 w-full min-w-0 cursor-pointer accent-brand"
                      type="range"
                      min="-8"
                      max="8"
                      step="1"
                      value={data[key][i]}
                      onChange={(e) => {
                        const next: Point = [...data[key]];
                        next[i] = Number(e.target.value);
                        set({ ...data, [key]: next });
                      }}
                    />
                  </label>
                ))}
              </div>
            ))}
          </div>
          {mode === "division" && (
            <div className="grid grid-cols-2 gap-3">
              <label>
                分成
                <select
                  className="field mt-1"
                  aria-label="分成"
                  value={parts}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    set({ ...data, parts: n, step: Math.min(step, n - 1) });
                  }}
                >
                  {Array.from({ length: 9 }, (_, i) => (
                    <option key={i} value={i + 2}>
                      {i + 2} 等份
                    </option>
                  ))}
                </select>
              </label>
              <label>
                从 A 起
                <select
                  className="field mt-1"
                  aria-label="分点序号"
                  value={step}
                  onChange={(e) => set({ ...data, step: Number(e.target.value) })}
                >
                  {Array.from({ length: parts - 1 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      第 {i + 1} 个分点
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div aria-live="polite" className="space-y-2 rounded-lg bg-brand-tint p-4">
            {summary.map((s, i) => (
              <div key={i} className={i ? "overflow-x-auto text-brand" : "text-ink-2"}>
                <MathText text={s} />
              </div>
            ))}
            {mode === "sum" && a[0] * b[1] === a[1] * b[0] && (
              <p className="text-sm">两个向量共线，图形退化为线段或点。</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
