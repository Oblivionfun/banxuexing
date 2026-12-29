import type { ExamQuestion } from "@/lib/exam";
import {
  add, coord, emphasis, norm, normSteps, picker, scale, shuffled, square, sub,
  type Focus, type Pair, type Pick,
} from "./vector-math";
import { vectorProblems } from "./vector-problems";

const tex = String.raw;
const formula = (s: string) => "$" + s + "$";

type Item = { topic: string; stem: string; result: string; solution: string };
type Choice = Item & { distractors: string[] };

function choice({ topic, stem, result, distractors, solution }: Choice, index: number, r: Pick): ExamQuestion {
  const options = shuffled(distractors, r);
  options.splice(index, 0, result);
  if (options.length !== 4 || new Set(options).size !== 4) throw new Error("选项重复，请换一组参数");
  return { topic, stem, solution, options: options.map(formula), answer: "ABCD"[index], kind: "choice", points: 5 };
}

function blank({ topic, stem, result, solution }: Item): ExamQuestion {
  return { topic, stem, solution, options: [], answer: formula(result), kind: "blank", points: 5 };
}

function signs([x, y]: Pair) {
  return [coord([x, -y]), coord([-x, y]), coord([-x, -y])];
}

function linear(r: Pick, hard: boolean): Choice {
  const a: Pair = [r(1, 4), -r(1, 4)];
  const b: Pair = [-r(1, 4), r(1, 4)];
  const k = hard ? r(2, 4) : 1;
  const p = scale(a, k);
  const q = scale(b, hard ? 2 : 1);
  const c = sub(p, q);
  const expr = hard ? tex`${k}\vec a-2\vec b` : tex`\vec a-\vec b`;
  return {
    topic: "线性运算",
    stem: tex`已知 $\vec a=${coord(a)}$，$\vec b=${coord(b)}$，求 $${expr}$。`,
    result: coord(c), distractors: signs(c),
    solution: tex`先将各分量分别数乘，再按对应坐标相减。$${expr}=${coord(p)}-${coord(q)}=${coord(c)}$。`,
  };
}

function equal(r: Pick, hard: boolean): Choice {
  const a: Pair = [-r(1, 3), r(1, 3)];
  const b: Pair = [r(1, 4), -r(1, 4)];
  const c: Pair = [r(1, 4), r(1, 4)];
  const ab = sub(b, a);
  const delta = scale(ab, hard ? -1 : 1);
  const d = add(c, delta);
  const [x, y] = delta;
  return {
    topic: "向量相等",
    stem: tex`已知 $A${coord(a)}$，$B${coord(b)}$，$C${coord(c)}$。若 $\overrightarrow{AB}=\overrightarrow{${hard ? "DC" : "CD"}}$，求点 $D$ 的坐标。`,
    result: coord(d),
    distractors: [coord(sub(c, delta)), coord(add(c, [x, -y])), coord(add(c, [-x, y]))],
    solution: tex`由终点减起点得 $\overrightarrow{AB}=${coord(ab)}$，故 $\overrightarrow{CD}=${coord(delta)}$。从 $C$ 出发加上该位移，得 $D${coord(d)}$。`,
  };
}

function section(r: Pick, hard: boolean): Choice {
  const u = r(1, 4);
  const v = r(1, 4);
  const a: Pair = [-r(1, 4), -r(1, 4)];
  const k = hard ? r(2, 4) : 1;
  const b = add(a, scale([u, v], k + 1));
  const p = add(a, scale([u, v], k));
  const [x, y] = add(a, [u, v]);
  const condition = hard ? tex`点 $P$ 在线段 $AB$ 上，且 $\overrightarrow{AP}=${k}\overrightarrow{PB}$` : "点 $P$ 为线段 $AB$ 的中点";
  return {
    topic: "中点与定比分点",
    stem: tex`已知 $A${coord(a)}$，$B${coord(b)}$。${condition}，求点 $P$ 的坐标。`,
    result: coord(p),
    distractors: hard
      ? [coord([x, y]), coord([x, p[1]]), coord([p[0], y])]
      : [coord(sub(b, a)), coord([u, v]), coord(sub(a, [u, v]))],
    solution: tex`将 $AB$ 等分成 $${k + 1}$ 段，每段位移为 $${coord([u, v])}$。从 $A$ 沿 $AB$ 方向走 $${k}$ 段，得 $P${coord(p)}$。`,
  };
}

function direction(r: Pick, hard: boolean): Choice {
  const p = r(1, 4);
  const y = r(p + 1, p + 3);
  const q = 2 * y;
  const s = q - p;
  return {
    topic: "共线与方向",
    stem: hard
      ? tex`向量 $\vec a=(${2 * p},m)$ 与 $\vec b=(m-${s},${y})$ 方向相同，求 $m$。`
      : tex`向量 $\vec a=(${p},${y})$ 与 $\vec b=(${2 * p},m)$ 共线，求 $m$。`,
    result: String(q), distractors: [-p, p, -q].map(String),
    solution: hard
      ? tex`由共线条件得 $m(m-${s})=${p * q}$，即 $(m-${q})(m+${p})=0$。两向量同向，纵坐标必须同号，故仅 $m=${q}$ 满足。`
      : tex`横坐标之比为 $2$，所以 $\vec b=2\vec a$，纵坐标 $m=2\times ${y}=${q}$。`,
  };
}

function modulus(r: Pick, hard: boolean): Choice {
  const x = r(1, 4);
  const y = r(x + 1, x + 4);
  const k = hard ? r(2, 3) : 1;
  const a: Pair = [-x, y];
  const c = scale(a, -k);
  const expr = hard ? tex`|-${k}\vec a|` : tex`|\vec a|`;
  return {
    topic: "模长",
    stem: tex`已知 $\vec a=${coord(a)}$，求 $${expr}$。`,
    result: norm(c), distractors: [k * (x + y), k * (y - x), square(c)].map(String),
    solution: tex`按模长公式得 $|\vec a|=${normSteps(a)}$。${hard ? tex`数乘后模长变为原来的 $${k}$ 倍，故 $${expr}=${norm(c)}$。` : ""}`,
  };
}

function diagonal(r: Pick, hard: boolean): Choice {
  const a: Pair = [r(1, 4), r(1, 4)];
  const c: Pair = [-r(1, 4), r(1, 4)];
  const b = add(a, c);
  const d = hard ? 2 : 1;
  return {
    topic: "平行四边形",
    stem: tex`在平行四边形 $OABC$ 中，$O$ 为原点，$A${coord(a)}$，$C${coord(c)}$。${hard ? "两条对角线交于点 $P$，求 $P$ 的坐标。" : "求点 $B$ 的坐标。"}`,
    result: coord(b, d), distractors: [coord(sub(a, c), d), coord(sub(c, a), d), coord(b, hard ? 1 : 2)],
    solution: tex`按平行四边形法则，$\overrightarrow{OB}=\overrightarrow{OA}+\overrightarrow{OC}=${coord(b)}$。`
      + (hard ? tex`对角线互相平分，故 $P${coord(b, 2)}$。` : ""),
  };
}

function basis(r: Pick, hard: boolean): Choice {
  const u = r(2, 4);
  const v = r(2, 4);
  const w = r(1, 3);
  const s = v + r(1, 3);
  const k = hard ? 2 : 1;
  const target = hard ? "AM" : "AC";
  const coeff: Pair = [u + w, v - s];
  return {
    topic: "基底与线性运算",
    stem: tex`以 $\vec a,\vec b$ 为基底，已知 $\overrightarrow{AB}=${u}\vec a+${v}\vec b$，$\overrightarrow{BC}=${k * w === 1 ? "" : k * w}\vec a-${k * s}\vec b$。${hard ? "设 $M$ 为 $BC$ 的中点。" : ""}若 $\overrightarrow{${target}}=x\vec a+y\vec b$，求 $(x,y)$。`,
    result: coord(coeff), distractors: [coord([u - w, v + s]), coord([u + w, v + s]), coord([u - w, v - s])],
    solution: tex`按首尾相接法，$\overrightarrow{${target}}=\overrightarrow{AB}+${hard ? "\\frac{1}{2}" : ""}\overrightarrow{BC}$。分别合并同一基向量的系数，得 $(x,y)=${coord(coeff)}$。`,
  };
}

function combined(r: Pick, hard: boolean): Item {
  const a: Pair = [r(1, 4), -r(1, 3)];
  const b: Pair = [-r(1, 4), r(1, 3)];
  const expr = hard ? tex`2\vec a-\vec b` : tex`\vec a-\vec b`;
  const c = sub(scale(a, hard ? 2 : 1), b);
  return {
    topic: "线性运算与模长",
    stem: tex`已知 $\vec a=${coord(a)}$，$\vec b=${coord(b)}$。求 $|${expr}|$。`,
    result: norm(c),
    solution: tex`先求向量 $${expr}=${coord(c)}$，再求模得 $${normSteps(c)}$。`,
  };
}

function parallel(r: Pick, hard: boolean): Item {
  const p = r(2, 5);
  const s = r(1, 4);
  const q = p + s;
  if (!hard) return {
    topic: "共线",
    stem: tex`已知 $(m,${2 * p})$ 与 $(${q},${p})$ 共线，求 $m$。`,
    result: String(q * 2),
    solution: tex`比较纵坐标知前者是后者的 $2$ 倍，故 $m=${q * 2}$。`,
  };
  return {
    topic: "共线",
    stem: tex`已知 $\vec a=(m,${p})$，$\vec b=(${q},m+${s})$，且 $\vec a\parallel\vec b$，求 $m$ 的所有可能值。`,
    result: tex`${-q}\ \text{或}\ ${p}`,
    solution: tex`由 $m(m+${s})=${p * q}$ 得 $(m-${p})(m+${q})=0$。两个根都满足共线条件。`,
  };
}

function normEquation(r: Pick, hard: boolean): Item {
  const w = r(1, 3);
  const h = r(w + 1, w + 3);
  const k = r(2, 5);
  const a: Pair = [w + h, w - h];
  const sq = hard ? 2 * (h * h + k * k) : h * h + k * k;
  return {
    topic: "模长与参数",
    stem: hard
      ? tex`已知 $\vec a=${coord(a)}$，$\vec b=(1,1)$。若 $|\vec a+t\vec b|=${norm([k + h, k - h])}$，求实数 $t$ 的所有可能值。`
      : tex`已知 $\vec a=(t,${h})$，且 $|\vec a|=${norm([k, h])}$，求实数 $t$ 的所有可能值。`,
    result: hard ? tex`${-w - k}\ \text{或}\ ${-w + k}` : tex`\pm ${k}`,
    solution: hard
      ? tex`两边平方得 $(t+${a[0]})^2+(t${a[1]})^2=${sq}$，化简为 $(t+${w})^2=${k * k}$。开方须保留正负两支。`
      : tex`由模长公式得 $t^2+${h * h}=${sq}$，故 $t=\pm ${k}$。`,
  };
}

// 保留同一卷型。选中的考点用于第 8、11、16 题，以不同问法考查迁移。
function extra(topic: Focus, r: Pick, hard: boolean, fill: boolean): Choice {
  const x = r(1, 4);
  const y = r(1, 4);
  const u = x + r(1, 3);
  const v = y + r(1, 3);
  const k = hard ? r(2, 4) : 1;
  const factor = k === 1 ? "" : String(k);
  switch (topic) {
    case "线性运算": {
      const a: Pair = [x, -y];
      const b: Pair = [u, v];
      const c = add(scale(b, k), scale(a, fill ? -1 : 1));
      return {
        topic,
        stem: tex`已知 $\vec a=${coord(a)}$，$\vec b=${coord(b)}$。`
          + (fill ? tex`若 $\vec a+\vec c=${factor}\vec b$，求 $\vec c$。` : tex`求 $\vec a+${factor}\vec b$。`),
        result: coord(c), distractors: signs(c),
        solution: tex`先算 $${factor}\vec b=${coord(scale(b, k))}$，再${fill ? "减去" : "加上"} $\vec a$，得 $${coord(c)}$。`,
      };
    }
    case "向量相等": {
      const c: Pair = fill ? [u + x, v - y] : [u - x, v + y];
      const left = fill ? tex`(x-${x},y+${y})` : tex`(x+${x},y-${y})`;
      return {
        topic, stem: tex`若向量 $${left}$ 与 $${coord([u, v])}$ 相等，求 $(x,y)$。`,
        result: coord(c),
        distractors: [coord([u + x, v + y]), coord([u - x, v - y]), coord(fill ? [u - x, v + y] : [u + x, v - y])],
        solution: tex`令横、纵坐标分别相等，解得 $x=${c[0]}$，$y=${c[1]}$。`,
      };
    }
    case "中点与定比分点": {
      const a: Pair = [-x, u];
      const b: Pair = [v, -y];
      const c = fill ? sub(scale(a, 2), b) : sub(scale(b, 2), a);
      return {
        topic, stem: tex`已知 $A${coord(a)}$，$B${coord(b)}$，求点 $${fill ? "B" : "A"}$ 关于点 $${fill ? "A" : "B"}$ 的对称点坐标。`,
        result: coord(c), distractors: [coord(sub(b, a)), coord(sub(a, b)), coord(add(a, b), 2)],
        solution: tex`对称中心是两点连线的中点。将中心坐标乘 $2$ 再减去已知点的坐标，得 $${coord(c)}$。`,
      };
    }
    case "共线": {
      const h = hard ? r(3, 5) : 2;
      const a: Pair = [x, y];
      const b: Pair = [u, v];
      const d = scale(sub(b, a), fill ? -h : h);
      const m = fill ? x + d[0] : y + d[1];
      const c = fill ? tex`(m,${y + d[1]})` : tex`(${x + d[0]},m)`;
      return {
        topic, stem: tex`若 $A${coord(a)}$，$B${coord(b)}$，$C${c}$ 三点共线，求 $m$。`,
        result: String(m), distractors: [m - 1, m + 1, -m].map(String),
        solution: tex`由已知坐标确定倍数，$\overrightarrow{AC}=${fill ? -h : h}\overrightarrow{AB}=${coord(d)}$。还原点 $C$，得 $m=${m}$。`,
      };
    }
    case "平行四边形": {
      const ab: Pair = [x, v];
      const ad: Pair = [-u, y];
      const bd = sub(ad, ab);
      return {
        topic, stem: tex`平行四边形 $ABCD$ 中，$\overrightarrow{AB}=${coord(ab)}$，$\overrightarrow{AD}=${coord(ad)}$。`
          + (fill ? tex`求对角线 $BD$ 的长度。` : tex`求 $\overrightarrow{BD}$。`),
        result: fill ? norm(bd) : coord(bd),
        distractors: signs(bd),
        solution: tex`$\overrightarrow{BD}=\overrightarrow{AD}-\overrightarrow{AB}=${coord(bd)}$。`
          + (fill ? tex`故 $BD=${normSteps(bd)}$。` : ""),
      };
    }
    case "模长": {
      const a: Pair = [-x, y];
      const d: Pair = [u, u + v];
      const b = add(a, d);
      return {
        topic, stem: tex`已知 $A${coord(a)}$，$B${coord(b)}$。`
          + (fill ? "若 $M$ 为 $AB$ 中点，求线段 $AM$ 的长。" : "求线段 $AB$ 的长。"),
        result: norm(d, fill ? 2 : 1),
        distractors: [String(u), String(u + v), String(2 * u + v)],
        solution: tex`$\overrightarrow{AB}=${coord(d)}$，故 $AB=${normSteps(d)}$。`
          + (fill ? tex`由中点性质得 $AM=\frac{1}{2}AB=${norm(d, 2)}$。` : ""),
      };
    }
  }
}

export function vectorQuestions(seed: number, level: "基础" | "提高", focus: string[] = []): ExamQuestion[] {
  const r = picker(seed);
  const hard = level === "提高";
  const topics = emphasis(focus);
  const indexes = shuffled([0, 0, 1, 1, 2, 2, 3, 3], r);
  const choices = [linear, equal, section, direction, modulus, diagonal, basis].map(make => make(r, hard));
  choices.push(extra(topics[0], r, hard, false));
  return [
    ...choices.map((item, i) => choice(item, indexes[i], r)),
    ...[combined(r, hard), parallel(r, hard), extra(topics[1 % topics.length], r, hard, true), normEquation(r, hard)].map(blank),
    ...vectorProblems(r, hard, topics[2 % topics.length]),
  ];
}
