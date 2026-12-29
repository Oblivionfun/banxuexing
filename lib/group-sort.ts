import { assignmentDay } from "@/lib/local-transcript";
import { cleanLine } from "@/lib/summary-parser";
import { addDays, daysBetween, isDateString, isoWeekday } from "@/lib/time";

export type GroupEntry = {
  kind: "assignment" | "plan" | "feedback" | "schedule" | "correction" | "other";
  subject: string;
  day: string;
  text: string;
  due: string;
};

const subjects = "语文|数学|英语|物理|化学|生物|历史|地理|政治|道德与法治|科学|信息技术";
const subjectHeader = new RegExp("^(" + subjects + ")\\s*[:：]\\s*(.*)$");
const dictationHeader = new RegExp("^(" + subjects + ")\\s*((?:今天|今日|明天|明日|后天)\\s*(?:听写|默写).*)$");
const subjectPrefix = new RegExp("^(" + subjects + ")");
const when = "(?:今日|今天|当天|各科|所有|全科|课后|本节课|周末|假期|家庭|布置)的?";
const homework = new RegExp(
  "^(?:" + when + ")?\\s*(?:(" + subjects + ")\\s*)?(?:" + when + ")?\\s*作业" +
  "(?:汇总|清单|布置|如下)?\\s*(?:[:：]|为|是|$)\\s*(.*)$",
);
const marker = /(?:[0-9０-９]{1,2}[、.．)）](?![0-9０-９])|[（(][0-9０-９]{1,2}[)）]|[①-⑳]|•)/;
const numbered = new RegExp("^" + marker.source + "\\s*");
const nextItem = new RegExp("(?<=[；;。\\s])(?=" + marker.source + "|(?:" + subjects + ")(?:" + when + ")?作业[:：])");
const correction = /(?:上(?:一)?条|刚才|作业|第\s*[\d一二三四五六七八九十]+\s*[题页项]).{0,30}(?:有误|错了|发错|改[为成到]|不用|不交|取消|更正|作废)|^(?:更正[：:]|纠正[：:]|取消作业|更正一下|作业更正)/;
const adjustment = /调课|停课|请假|补课|换课|改期|取消上课|课程安排|(?:课|时间).{0,8}(?:调整|取消|改[为到成]|推迟|延[后迟]|提前)|(?:改[到成为]|推迟到|提前到)\s*(?:明天|后天|周.|星期.|[早上中下晚午]*[\d一二三四五六七八九十]+[点时:：])/;
const feedback = /课[后程](?:反馈|总结|小结)|课堂(?:总结|反馈|表现|情况)|本节课(?:反馈|总结|内容)|(?:今天|今日|本节课|课上)(?:主要)?(?:讲了|学习了|学了|复习了|完成了)/;
const plan = /课前(?:反馈|计划|安排|准备|提醒|说明)|(?:下节课|本次|今天)(?:准备|计划|打算|预计|带)|预计掌握|时间安排/;
const privateInfo = /私聊|电话|微信|密码|账号|学号|身份证|住址|https?:|@|\d{7}|(?:\d[ -]?){10}/;

function onlySubject(text: string) {
  const names = new Set(text.match(new RegExp(subjects, "g")));
  return names.size === 1 ? [...names][0] : "";
}

function noteKind(text: string): GroupEntry["kind"] {
  if (privateInfo.test(text)) return "other";
  if (correction.test(text)) return "correction";
  if (adjustment.test(text)) return "schedule";
  if (feedback.test(text)) return "feedback";
  if (plan.test(text)) return "plan";
  return "other";
}

// 只取与收交、截止或听写任务直接关联的日期，页码、标题日期和相邻题目不参与。
const deadlineDate = /(?:(20\d{2})[年./-])?(\d{1,2})(?:月|[./-])(\d{1,2})[日号]?|今天|今日|明天|明日|后天|(?:下|本)?(?:周|星期)[一二三四五六日天]/g;

function deadline(text: string, day: string) {
  const dates = new Set<string>();
  text = text.replace(/\s*([年月日号])\s*/g, "$1");
  for (const match of text.matchAll(deadlineDate)) {
    const [label, year, month, date] = match;
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + label.length);
    if (/\d$/.test(before) || /^\d/.test(after)) continue;
    if (!/(?:截至|截止|收取时间|提交时间|上交时间)(?:日期|时间)?(?:到|为)?\s*[:：]?\s*$/.test(before) &&
      !/^\s*(?:早上|上午|中午|下午|晚上|早读)?(?:\d{1,2}(?:[点时]|[:：]\d\d))?前?\s*(?:收|上交|交|提交|截止|完成|听写|默写)/.test(after)) continue;
    if (month) {
      // 没有年份的 12-13、1.2 等可能是题号或页码。
      if (!year && !label.includes("月")) continue;
      const suffix = "-" + month.padStart(2, "0") + "-" + date.padStart(2, "0");
      let candidate = (year ?? day.slice(0, 4)) + suffix;
      if (!year && candidate < day) candidate = (Number(day.slice(0, 4)) + 1) + suffix;
      if (isDateString(candidate) && candidate >= day && (year || daysBetween(day, candidate) <= 183)) dates.add(candidate);
    } else if (/周|星期/.test(label)) {
      const weekday = "一二三四五六日".indexOf(label.slice(-1).replace("天", "日")) + 1;
      const offset = weekday - isoWeekday(day);
      if (offset >= 0 || !label.startsWith("本")) dates.add(addDays(day, offset + (offset < 0 || label.startsWith("下") ? 7 : 0)));
    } else {
      dates.add(addDays(day, label.startsWith("明") ? 1 : label === "后天" ? 2 : 0));
    }
  }
  return dates.size === 1 ? [...dates][0] : "";
}

// 明确标题之外还要有任务或教材线索，避免将紧随其后的闲聊、私信或个人信息当成公开作业。
const taskAction = /完成|阅读|朗读|通读|熟读|背诵|背熟|默写|听写|听读|抄|写|订正|更正|改错|整理|预习|复习|复盘|总结|打卡|翻译|记忆|做|画|绘制|计算|解答|分析|推导|证明|收集|准备|填|练|复述|剪贴/;
const material = /页|题|章|段|卷|单元|单词|课文|课本|教材|讲义|学案|作业本|作文|错题本|知识点|伴你学|《|[pPuU]\s*\d|[²³√×÷=]/;
const uncertain = /^(?:无|未|暂|待|不|没有|另行|见[图附]|收到|谢谢|辛苦)|[?？]|是否|怎么|什么|吗|没交|不留|不要|不做|不布置|不需要|不用|无需|已交|已提交|已完成|撤回|取消|作废/;

function isTask(text: string) {
  const content = text.replace(numbered, "");
  return (taskAction.test(content) || material.test(content)) && !uncertain.test(content) &&
    !privateInfo.test(content) && !/联系|家长|老师[:：]/.test(content) && noteKind(text) === "other";
}

/** 仅在同一条原文内分科、拆项。day 是来源消息的北京时间日期，标题里的作业日期优先。 */
export function sortGroupMessage(body: string, day: string): GroupEntry[] {
  const raw = body.trim().replace(/\r\n?/g, "\n");
  if (!raw || !isDateString(day)) return [];
  const lines = raw.split("\n").flatMap(line => line.split(nextItem)).map(line => line.trim()).filter(Boolean);
  const headerDay = assignmentDay(raw);
  if (headerDay) lines.shift();
  const taskDay = headerDay ?? day;
  const entries: GroupEntry[] = [];
  let active: string | null = headerDay ? "" : null;
  const notes: string[] = [];

  function flushNotes() {
    if (!notes.length) return;
    const text = notes.join("\n");
    entries.push({ kind: noteKind(text), subject: onlySubject(text), text, day, due: "" });
    notes.length = 0;
  }
  for (const line of lines) {
    const heading = cleanLine(line);
    const match = homework.exec(heading) ??
      (active !== null ? subjectHeader.exec(heading) ?? dictationHeader.exec(heading) : null);
    if (match) {
      active = match[1] || onlySubject(notes.join("\n"));
      flushNotes();
      if (!match[2]) continue;
    } else if (active !== null) {
      // 新科目开头但不是任务标题，不能沿用上一科，例如“英语昨天听写过了”。
      const prefix = subjectPrefix.exec(heading)?.[1];
      if (prefix && prefix !== active) active = null;
    }
    const text = match?.[2] ?? line;
    if (active !== null && isTask(text)) {
      entries.push({ kind: "assignment", subject: active, day: taskDay, text, due: deadline(text, taskDay) });
    } else {
      notes.push(line);
      active = null;
    }
  }
  flushNotes();
  return entries.length ? entries : [{ kind: "other", subject: onlySubject(raw), day, text: raw, due: "" }];
}
