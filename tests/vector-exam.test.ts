import { describe, expect, it } from "vitest";
import { vectorTopics, type ExamQuestion } from "@/lib/exam";
import { buildVectorExam } from "@/lib/exam-build";
import { formulaError } from "@/lib/exam-math";
import { vectorQuestions } from "@/lib/vector-exam";
import { coord, norm } from "@/lib/vector-math";

// 只读取实际发给读者的题干、选项和答案，独立回代，不使用命题时的中间变量。
type XY = [number, number];
const minus = ([x, y]: XY, [a, b]: XY): XY => [x - a, y - b];
const dist = ([x, y]: XY, [a, b]: XY = [0, 0]) => Math.hypot(x - a, y - b);
const cross = ([x, y]: XY, [a, b]: XY) => x * b - y * a;
function number(text: string): number {
  const scalar = text.replaceAll("$", "").trim();
  const fraction = scalar.match(/^(-?)\\frac\{(.+)\}\{(\d+)\}$/);
  if (fraction) return (fraction[1] ? -1 : 1) * number(fraction[2]) / +fraction[3];
  const radical = scalar.match(/^(\d*)\\sqrt\{(\d+)\}$/);
  if (radical) return Number(radical[1] || 1) * Math.sqrt(+radical[2]);
  if (!/^-?\d+$/.test(scalar)) throw new Error("意外的数值 " + text);
  return +scalar;
}

function pairs(text: string): XY[] {
  return Array.from(text.matchAll(/\(([^(),]+),([^(),]+)\)/g), ([, x, y]): XY => [number(x), number(y)]);
}

function expectChoice(q: ExamQuestion, valid: (s: string) => boolean) {
  const answers = q.options.flatMap((o, i) => valid(o) ? ["ABCD"[i]] : []);
  expect(answers, q.stem).toEqual([q.answer]);
}

function rootList(text: string) {
  const list = text.replaceAll("$", "").split("\\ \\text{或}\\ ");
  if (list[0].startsWith("\\pm ")) {
    const n = number(list[0].slice(4));
    return [-n, n];
  }
  return list.map(number);
}

const seeds = [0, 1, 2, 28, 86, 1228, 20261225, 20261228, 94131, 3000000000, -1];
const levels = ["基础", "提高"] as const;

describe("平面向量专项组卷", () => {
  it("严格匹配 60 分钟、100 分卷型，答案位置平衡，题面和解析均可排版", () => {
    for (const level of levels) for (const topic of vectorTopics) {
      const exam = buildVectorExam(1228, level, [topic]);
      expect(exam.minutes).toBe(60);
      expect(exam.questions.slice(0, 8).map(q => q.answer).sort().join("")).toBe("AABBCCDD");
      for (const i of [7, 10, 15]) expect(exam.questions[i].topic).toContain(topic);
      expect(JSON.stringify(exam.questions)).not.toMatch(/投影|夹角|数量积|NaN|undefined|Infinity/);
      expect(formulaError(exam)).toBeUndefined();
      for (const q of exam.questions.slice(12)) {
        expect(q.stem.match(/（\d 分）/g)).toEqual(["（3 分）", "（3 分）", "（4 分）"]);
        expect(q.solution.split("\n")).toHaveLength(3);
      }
    }
  });

  it("同参数可复现，换卷更换数值，模型选出的前三个重点按序强化", () => {
    const focus = ["模长", "共线", "中点与定比分点"];
    const q = vectorQuestions(1228, "提高", focus);
    expect(q).toEqual(vectorQuestions(1228, "提高", focus));
    expect(q.map(v => v.stem)).not.toEqual(vectorQuestions(1229, "提高", focus).map(v => v.stem));
    expect(q[7].topic).toBe("模长");
    expect(q[10].topic).toBe("共线");
    expect(q[15].topic).toContain("中点与定比分点");
    expect(vectorQuestions(1, "基础", ["未知词"])).toEqual(vectorQuestions(1, "基础"));
  });

  it("模长、分数与负号精确化简，不把平方根写成近似小数", () => {
    expect(norm([0, 0])).toBe("0");
    expect(norm([-6, 8], 4)).toBe("\\frac{5}{2}");
    expect(norm([6, 6], 4)).toBe("\\frac{3\\sqrt{2}}{2}");
    expect(norm([3, -3], 3)).toBe("\\sqrt{2}");
    expect(coord([-6, 0], 4)).toBe("(-\\frac{3}{2},0)");
  });
});

describe.each(levels)("%s版答案回代", level => {
  const hard = level === "提高";
  it("前七道单选题恰有一个满足题目条件的选项", () => {
    for (const seed of seeds) {
      const [linear, equal, section, dir, mod, diag, basis] = vectorQuestions(seed, level);
      const [a, b] = pairs(linear.stem);
      const k = Number(linear.stem.match(/求 \$(\d+)\\vec/)?.[1] ?? 1);
      expectChoice(linear, option => {
        const [x, y] = pairs(option)[0];
        return x + (hard ? 2 : 1) * b[0] === k * a[0] && y + (hard ? 2 : 1) * b[1] === k * a[1];
      });
      const [A, B, C] = pairs(equal.stem);
      expectChoice(equal, option => {
        const [D] = pairs(option);
        return dist(minus(B, A), hard ? minus(C, D) : minus(D, C)) === 0;
      });
      const [s, e] = pairs(section.stem);
      const ratio = Number(section.stem.match(/=(\d+)\\overrightarrow/)?.[1] ?? 1);
      expectChoice(section, option => {
        const [p] = pairs(option);
        return cross(minus(e, s), minus(p, s)) === 0 && dist(s, p) < dist(s, e)
          && Math.abs(dist(s, p) - ratio * dist(p, e)) < 1e-9;
      });
      expectChoice(dir, option => {
        const m = number(option);
        const [v, w] = pairs(dir.stem.replace(/m-(\d+)/g, (_, d) => String(m - d)).replace("m", String(m)));
        return cross(v, w) === 0 && (!hard || v[1] * w[1] > 0);
      });
      const multiplier = Number(mod.stem.match(/\|-(\d+)\\vec/)?.[1] ?? 1);
      expectChoice(mod, option => Math.abs(number(option) - multiplier * dist(pairs(mod.stem)[0])) < 1e-9);
      const [left, right] = pairs(diag.stem);
      expectChoice(diag, option => pairs(option)[0].every((z, j) => (hard ? 2 : 1) * z === left[j] + right[j]));
      const [abX, abY, bcX, bcY] = [...basis.stem.matchAll(/([+-]?\d*)\\vec [ab]/g)].slice(2, 6)
        .map(([, n]) => Number(n || 1));
      expectChoice(basis, option => {
        const [[x, y]] = pairs(option);
        return x === abX + bcX / (hard ? 2 : 1) && y === abY + bcY / (hard ? 2 : 1);
      });
    }
  });

  it("填空中的共线参数和模长方程穷尽两个分支", () => {
    for (const seed of seeds) {
      const q = vectorQuestions(seed, level);
      const [a, b] = pairs(q[8].stem);
      expect(number(q[8].answer)).toBeCloseTo(dist(hard ? [2 * a[0], 2 * a[1]] : a, b), 10);
      const possible = Array.from({ length: 65 }, (_, i) => i - 32);
      const parallel = possible.filter(m => {
        const [v, w] = pairs(q[9].stem.replace(/m\+(\d+)/g, (_, d) => String(m + Number(d))).replace("m", String(m)));
        return cross(v, w) === 0;
      });
      expect(rootList(q[9].answer)).toEqual(parallel);
      const length = number(q[11].stem.match(/\|=([^$]+)/)![1]);
      const roots = possible.filter(t => {
        const [p] = pairs(q[11].stem.replace("(t,", "(" + t + ","));
        return Math.abs(dist(p, hard ? [-t, -t] : [0, 0]) - length) < 1e-9;
      });
      expect(roots).toHaveLength(2);
      expect(rootList(q[11].answer)).toEqual(roots);
    }
  });

  it("六种重点均可切换成单选、填空和综合迁移，坐标和距离逐项核验", () => {
    for (const seed of seeds) for (const topic of vectorTopics) {
      const qs = vectorQuestions(seed, level, [topic]);
      const last = qs[15];
      const [A, B] = pairs(last.stem.split("\n")[0]);
      const [C, P] = pairs(last.answer);
      const final = last.answer.split("（3）")[1];
      const val = final.match(/\$([^$]+)\$/)![1];
      switch (topic) {
        case "线性运算": {
          const [[x, y]] = pairs(final);
          expect(x + y).toBeCloseTo(0);
          expect(dist(minus(P, A), [x * A[0] + y * B[0], x * A[1] + y * B[1]])).toBeCloseTo(0);
          break;
        }
        case "向量相等":
          expect(dist(minus(pairs(final)[0], P), minus(B, A))).toBeCloseTo(0);
          break;
        case "共线":
          expect(number(val.split("=")[1])).toBeCloseTo(-dist(A, P) / dist(B, P));
          break;
        case "模长":
          expect(number(val.split("=")[1])).toBeCloseTo(dist(P, A));
          break;
        case "平行四边形":
          expect(dist(pairs(final)[0], minus(P, A))).toBeCloseTo(0);
          break;
        case "中点与定比分点":
          expect(dist(pairs(final)[0], P)).toBeCloseTo(dist(C, P) / 2);
          break;
      }
      for (const i of [7, 10]) {
        const q = qs[i];
        const fill = i === 10;
        const valid = (option: string) => {
          switch (topic) {
            case "线性运算": {
              const [a, b] = pairs(q.stem);
              const k = Number(q.stem.match(/(\d+)\\vec b/)?.[1] ?? 1);
              return pairs(option)[0].every((v, j) => v === b[j] * k + (fill ? -1 : 1) * a[j]);
            }
            case "向量相等": {
              const [[x, y]] = pairs(option);
              const [dx, dy, u, v] = q.stem.match(/[+-]?\d+/g)!.map(Number);
              return x + dx === u && y + dy === v;
            }
            case "中点与定比分点": {
              const [a, b] = pairs(q.stem);
              return pairs(option)[0].every((v, j) => v + (fill ? b : a)[j] === 2 * (fill ? a : b)[j]);
            }
            case "共线": {
              const [a, b, c] = pairs(q.stem.replace("m", String(number(option))));
              return cross(minus(b, a), minus(c, a)) === 0;
            }
            case "平行四边形": {
              const [ab, ad] = pairs(q.stem);
              return fill ? Math.abs(number(option) - dist(ab, ad)) < 1e-9 : dist(pairs(option)[0], minus(ad, ab)) === 0;
            }
            case "模长": {
              const [a, b] = pairs(q.stem);
              return Math.abs(number(option) - dist(a, b) / (fill ? 2 : 1)) < 1e-9;
            }
          }
        };
        if (fill) expect(valid(q.answer)).toBe(true);
        else expectChoice(q, valid);
      }
    }
  });

  it("解答题的三问分别满足题设，几何构型非退化", () => {
    for (const seed of seeds) {
      const [params, quad, division, last] = vectorQuestions(seed, level).slice(12);
      const [a, b, c] = pairs(params.stem.replace(",m)", ",0)"));
      const [d] = pairs(params.answer);
      expect(d.every((v, j) => v === (hard ? 3 : 2) * a[j] - (hard ? 2 : 1) * b[j])).toBe(true);
      const m = number(params.answer.match(/m=(-?\d+)/)![1]);
      expect(hard ? cross([a[0] + c[0], a[1] + m], b) : cross([c[0], m], a)).toBe(0);
      const n = number(params.answer.match(/\\pm (\d+)/)![1]);
      expect(dist([c[0], n])).toBeCloseTo(number(params.stem.match(/\|=([^$]+)/)![1]));
      const [A, B, C] = pairs(quad.stem);
      const [ab, bc, D, delta] = pairs(quad.answer);
      expect(cross(ab, bc)).not.toBe(0);
      expect(ab).toEqual(minus(B, A));
      expect(bc).toEqual(minus(C, B));
      expect(minus(D, A)).toEqual(bc);
      expect(number(quad.answer.match(/AD=([^$]+)/)![1])).toBeCloseTo(dist(A, D));
      const center: XY = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
      expect(delta).toEqual(hard ? minus([D[0] + 2 * ab[0], D[1] + 2 * ab[1]], center) : minus(center, A));
      expect(number(quad.answer.split("$").at(-2)!)).toBeCloseTo(dist(delta));
      const [left, right, ref] = pairs(division.stem);
      const [mid, pt] = pairs(division.answer);
      const ratio = number(division.stem.match(/=(\d+)\\overrightarrow/)![1]);
      expect(minus(mid, left)).toEqual(minus(right, mid));
      expect(dist(pt, left) / dist(right, pt)).toBeCloseTo(ratio);
      expect(cross(minus(pt, left), minus(right, left))).toBeCloseTo(0);
      expect(number(division.answer.match(/PC=([^$]+)/)![1])).toBeCloseTo(dist(pt, ref));
      const [p, q] = pairs(last.stem);
      const [u, v] = [...last.stem.matchAll(/(\d*)\\overrightarrow\{O[AB]\}/g)].map(([, k]) => Number(k || 1));
      const [tip, hit] = pairs(last.answer);
      expect(cross(p, q)).not.toBe(0);
      expect(tip.every((x, i) => x === u * p[i] + v * q[i])).toBe(true);
      expect(number(last.answer.match(/OC=([^$]+)/)![1])).toBeCloseTo(dist(tip));
      expect(cross(minus(q, p), minus(hit, p))).toBeCloseTo(0);
      const t = number(last.answer.match(/t=([^$]+)/)![1]);
      expect(dist(hit, [tip[0] * t, tip[1] * t])).toBeCloseTo(0);
    }
  });
});
