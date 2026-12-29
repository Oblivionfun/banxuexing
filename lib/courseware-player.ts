// 固定脚本由 OpenMAIC 打进离线文件。所有课程内容来自 JSON，只以纯文本展示。
export const playerScript = String.raw`
(() => {
  "use strict";
  const root = document.getElementById("openmaic-player");
  const {stage, scenes} = JSON.parse(document.getElementById("openmaic-classroom").textContent);
  const {strings} = JSON.parse(document.getElementById("openmaic-player-config").textContent);
  const answers = new Map();
  let index = 0;

  function add(parent, tag, text = "", className = "") {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  }

  const header = add(root, "header");
  add(header, "strong", "伴学星");
  const trail = add(header, "span");
  const count = add(header, "span", "", "count");
  const progress = add(root, "progress");
  progress.setAttribute("aria-label", "课堂进度");
  progress.max = scenes.length;
  const main = add(root, "main");
  const footer = add(root, "footer");
  const previous = add(footer, "button", strings.previous);
  const toc = add(footer, "button", "目录", "quiet");
  const next = add(footer, "button", "", "primary");

  function addQuiz(question) {
    const label = add(main, "label", "我的答案");
    label.htmlFor = "answer";
    const field = add(main, "textarea");
    field.id = label.htmlFor;
    field.rows = 3;
    field.autocomplete = "off";
    field.spellcheck = false;
    field.placeholder = strings.quizAnswerPlaceholder;
    const at = index;
    field.value = answers.get(at) || "";
    field.oninput = () => answers.set(at, field.value);
    const toggle = add(main, "button", "查看解析", "reveal");
    const explanation = add(main, "section", "", "explanation");
    explanation.id = "explanation";
    explanation.hidden = true;
    add(explanation, "h2", strings.quizReferenceAnswer);
    add(explanation, "p", question.answer.join("\n"));
    toggle.setAttribute("aria-controls", explanation.id);
    toggle.setAttribute("aria-expanded", "false");
    toggle.onclick = () => {
      explanation.hidden = !explanation.hidden;
      toggle.setAttribute("aria-expanded", String(!explanation.hidden));
      toggle.textContent = explanation.hidden ? "查看解析" : "收起解析";
      if (!explanation.hidden) explanation.scrollIntoView({block:"nearest"});
    };
  }

  function render(page, moveFocus = true) {
    if (page < 0 || page >= scenes.length) return;
    index = page;
    const {title, content} = scenes[index];
    const cover = index === 0;
    const quiz = content.type === "quiz";
    trail.textContent = cover ? "离线课堂" : stage.name;
    count.textContent = (page + 1) + " / " + scenes.length;
    progress.value = page + 1;
    main.replaceChildren();
    add(main, "div", cover ? "课堂目录" : (quiz ? "自测" : "讲解") + " · " + index, "eyebrow");
    const heading = add(main, "h1", title);
    heading.tabIndex = -1;
    if (cover) {
      const list = add(main, "ol");
      scenes.slice(1).forEach((scene, offset) => {
        const button = add(add(list, "li"), "button");
        add(button, "span", String(offset + 1).padStart(2, "0"), "number");
        add(button, "span", scene.title);
        add(button, "span", scene.type === "quiz" ? "自测" : "讲解", "tag");
        button.onclick = () => render(offset + 1);
      });
      add(main, "p", "可直接选页，或用方向键翻页。作答仅在本次打开时保留。", "note");
    } else if (quiz) {
      const question = content.questions[0];
      add(main, "p", question.question, "body");
      addQuiz(question);
    } else {
      add(main, "p", content.canvas.script, "body");
    }
    previous.hidden = cover;
    toc.hidden = cover || index === scenes.length - 1;
    next.textContent = cover ? strings.playbackStart : index === scenes.length - 1 ? "回到首页" : strings.next;
    if (moveFocus) {
      window.scrollTo(0, 0);
      heading.focus({preventScroll:true});
    }
  }

  previous.onclick = () => render(index - 1);
  next.onclick = () => render((index + 1) % scenes.length);
  toc.onclick = () => render(0);
  document.addEventListener("keydown", event => {
    if (event.isComposing || event.defaultPrevented || event.ctrlKey || event.altKey ||
        event.metaKey || event.shiftKey || event.target instanceof HTMLTextAreaElement) return;
    const forward = event.key === "ArrowRight" || event.key === "PageDown";
    if (!forward && event.key !== "ArrowLeft" && event.key !== "PageUp") return;
    event.preventDefault();
    render(index + (forward ? 1 : -1));
  });
  render(0, false);
  document.querySelector(".openmaic-fallback")?.remove();
})();
`;

export const playerStyle = `
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:1rem/1.65 "MiSans VF","PingFang SC","HarmonyOS Sans SC",system-ui,sans-serif;overflow-wrap:anywhere}
#openmaic-player{max-width:48rem;padding:1rem;margin:auto;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column}
header,footer{display:flex;align-items:center;gap:.75rem}
header strong,.number,.eyebrow{color:var(--brand);font-weight:600;flex:none}
header span:not(.count){overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
header span,.note,.tag,.eyebrow{font-size:.9375rem}
header span,.note,.tag{color:var(--ink-2)}
.count,.number{font-variant-numeric:tabular-nums}
.count{flex:none;margin-left:auto}
progress{display:block;width:100%;height:.375rem;accent-color:var(--brand);margin:1rem 0 1.5rem}
main{flex:1;background:var(--surface);border:1px solid var(--rule);border-radius:8px;padding:clamp(1rem,5vw,3rem)}
h1,h2,p{margin:0}
h1{margin:.75rem 0 1.5rem;font-weight:600;font-size:clamp(1.75rem,4vw,2.0625rem);line-height:1.25;outline:none}
h2{font-size:1rem;font-weight:600;color:var(--brand)}
p{white-space:pre-wrap}
.body{font-size:1.1875rem;line-height:1.75}
ol{margin:0 0 1.5rem;padding:0;list-style:none;border-top:1px solid var(--rule)}
li{border-bottom:1px solid var(--rule)}
button,textarea{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--rule-strong);border-radius:8px;min-height:44px}
button{cursor:pointer;font-weight:500;padding:.5rem 1rem}
li button{display:grid;width:100%;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:1rem;text-align:left;border:0;padding:.875rem 0;border-radius:0}
button:hover,.reveal,.explanation{background:var(--brand-tint)}
button:focus-visible,textarea:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
label{display:block;font-weight:500;margin:1.5rem 0 .5rem}
textarea{display:block;resize:vertical;width:100%;padding:.75rem}
.reveal{margin-top:.75rem;border-color:transparent;color:var(--brand)}
.explanation{padding:1rem;border-radius:8px;margin-top:.75rem;scroll-margin-bottom:6rem}
footer{position:sticky;bottom:0;padding:1rem 0 max(.5rem,env(safe-area-inset-bottom));background:var(--paper)}
.quiet{background:none;border-color:transparent;color:var(--ink-2)}
.primary{margin-left:auto;border-color:transparent;background:var(--brand);color:var(--surface)}
.primary:hover{background:var(--brand-hover)}
@media(max-width:24rem){button{padding:.5rem .75rem}footer{gap:.25rem}}
@media(prefers-reduced-motion:no-preference){button{transition:background-color .15s}main:not(:empty) h1{animation:appear .16s ease-out}}
@keyframes appear{from{opacity:.35}}
`;
