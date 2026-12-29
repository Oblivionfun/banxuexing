import { vectorFocus } from "@/lib/exam";

export type Pair = readonly [number, number];
export type Pick = (min: number, max: number) => number;

export const add = ([x, y]: Pair, [a, b]: Pair): Pair => [x + a, y + b];
export const scale = ([x, y]: Pair, k: number): Pair => [x * k, y * k];
export const sub = (a: Pair, b: Pair) => add(a, scale(b, -1));
export const square = ([x, y]: Pair) => x * x + y * y;

// 分点坐标与距离保留整数分子和正分母，避免浮点舍入改变答案。
export function fraction(n: number, d: number, suffix = "") {
  if (!n) return "0";
  let a = Math.abs(n);
  let b = d;
  while (b) [a, b] = [b, a % b];
  const top = Math.abs(n) / a;
  const bottom = d / a;
  const numerator = (top === 1 && suffix ? "" : String(top)) + suffix;
  return (n < 0 ? "-" : "") + (bottom === 1 ? numerator : "\\frac{" + numerator + "}{" + bottom + "}");
}

export function coord([x, y]: Pair, d = 1) {
  return "(" + fraction(x, d) + "," + fraction(y, d) + ")";
}

export function norm(v: Pair, d = 1) {
  let n = square(v);
  let outside = 1;
  for (let k = 2; k * k <= n; k++) {
    while (n % (k * k) === 0) {
      n /= k * k;
      outside *= k;
    }
  }
  return n === 0 ? "0" : fraction(outside, d, n === 1 ? "" : "\\sqrt{" + n + "}");
}

export function normSteps([x, y]: Pair) {
  const wrap = (value: number) => value < 0 ? "(" + value + ")" : String(value);
  return "\\sqrt{" + wrap(x) + "^2+" + wrap(y) + "^2}=" + norm([x, y]);
}

// 同一份卷子从种子重现。参数只用于教学题目。
export function picker(seed: number): Pick {
  let state = seed >>> 0;
  return (min, max) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return min + Math.floor((state / 4294967296) * (max - min + 1));
  };
}

export function shuffled<T>(list: T[], pick: Pick) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = pick(0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export type Focus = ReturnType<typeof vectorFocus>[number];

// 保留老师或模型给出的重点顺序，同一类只计算一次。
export function emphasis(focus: string[]): Focus[] {
  const items = new Set(focus.flatMap(vectorFocus));
  return items.size ? [...items] : ["模长", "中点与定比分点", "共线"];
}
