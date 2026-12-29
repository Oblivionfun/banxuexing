"use client";
import { useState } from "react";
import { ArrowDown, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PaperReader } from "@/components/exams/paper";
import { VectorLab } from "@/components/exams/vector-lab";
import { buildVectorExam } from "@/lib/exam-build";

export function VectorDemo() {
  const [level, select] = useState<"基础" | "提高">("提高");
  const [seed, shuffle] = useState(1228);
  const [focus, setFocus] = useState(["模长", "共线", "中点与定比分点"]);
  const paper = buildVectorExam(seed, level, focus);
  return (
    <>
      <VectorLab />
      <section className="my-8 grid gap-5 border-y border-rule-strong py-6 sm:grid-cols-2">
        <div>
          <p className="text-sm font-medium text-brand">学习依据　/　示例</p>
          <h2 className="my-2 text-xl font-semibold">从笔记到一张卷子</h2>
          <p className="mt-3">第 1 课　用基底表示向量，掌握线性运算。</p>
          <p className="mt-2">第 2 课　练习坐标、模长、分点与平行四边形。</p>
          <p className="mt-3 text-sm text-ink-2">示例仅用本站题型组合，不读取学生档案，不调用外部模型。</p>
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="font-medium" htmlFor="demo-level">
              训练难度
            </label>
            <select
              className="field flex-1"
              id="demo-level"
              value={level}
              onChange={(e) => select(e.target.value === "基础" ? "基础" : "提高")}
            >
              <option>基础</option>
              <option>提高</option>
            </select>
          </div>
          <div className="my-2 flex flex-wrap items-center gap-x-4">
            <span className="text-sm text-ink-2">加练</span>
            {["模长", "共线", "中点与定比分点"].map((f) => (
              <label key={f} className="flex min-h-11 items-center gap-2">
                <input
                  className="size-4 accent-brand"
                  type="checkbox"
                  checked={focus.includes(f)}
                  onChange={() => setFocus(focus.includes(f) ? focus.filter((k) => k !== f) : [...focus, f])}
                />
                {f}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild>
              <a href="#test">
                查看专项卷
                <ArrowDown />
              </a>
            </Button>
            <Button variant="outline" onClick={() => shuffle(seed + 1)}>
              <RefreshCw />
              换一套题
            </Button>
            <span role="status" className="text-sm text-ink-2">
              第 {seed - 1227} 套
            </span>
          </div>
        </div>
      </section>
      <div id="test" className="scroll-mt-6">
        <PaperReader key={seed + level + focus.join()} paper={paper} />
      </div>
    </>
  );
}
