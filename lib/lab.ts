export function motion(v: number, a: number, t: number) {
  return { distance: v * t + a * t * t / 2, velocity: v + a * t };
}

export const equations = [[3, -6, 9], [2, -4, 10], [-2, 4, 10]] as const;
export function equation([a, b, c]: readonly number[]) {
  if (!a || ![a, b, c].every(Number.isFinite)) throw new Error("请输入有效的一次方程");
  const term = a === 1 ? "x" : a === -1 ? "−x" : a + "x";
  return {
    question: `${term} ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${c}`,
    operation: b ? `两边同时${b < 0 ? "加" : "减"} ${Math.abs(b)}` : "常数项已经为零",
    intermediate: `${term} = ${c - b}`, solution: (c - b) / a,
  };
}

export function labOptions(query: Record<string, string | string[] | undefined>) {
  function bounded(key: string, max: number, fallback: number, step = 1) {
    const text = query[key];
    const n = Number(text);
    return typeof text === "string" && text.trim() && n >= 0 && n <= max && n % step === 0 ? n : fallback;
  }
  return { physics: query.lab === "motion", v: bounded("v", 6, 2), a: bounded("a", 6, 3, 0.5),
    t: bounded("t", 8, 4), q: bounded("q", equations.length - 1, 0) };
}
