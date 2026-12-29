import { isDateString, isTimeString } from "@/lib/time";

type Message = { body: string; sentAt: number };
type RecordHeader = { sender: string; sentAt: number | null; lines: number };

// 示例老师 2026年12月27日 18:30:01，也可在昵称后换行。只接收明确的北京时间。
const dateTime = /^(20\d{2})(?:年(\d{1,2})月(\d{1,2})日|([-./])(\d{1,2})\4(\d{1,2}))\s+(?:(上午|下午)\s*)?(\d{1,2})[:：](\d{2})(?:[:：](\d{2}))?[:：]?$/;

function timestamp(value: string): number | null {
  const match = dateTime.exec(value);
  if (!match) return null;
  const [, year, monthCn, dayCn, , month, day, half, hour, minute, second = "00"] = match;
  const date = [year, (monthCn ?? month).padStart(2, "0"), (dayCn ?? day).padStart(2, "0")].join("-");
  if (half && (+hour < 1 || +hour > 12)) return null;
  const h = half ? +hour % 12 + (half === "下午" ? 12 : 0) : +hour;
  const time = String(h).padStart(2, "0") + ":" + minute;
  if (!isDateString(date) || !isTimeString(time) || +second > 59) return null;
  return Date.parse(date + "T" + time + ":" + second + "+08:00");
}

// 相对时间、缺少年份和格式不正确的时间仍是分隔符，避免把下一人发言拼进老师正文。
const calendar = /(?:^|\s)((?:\d{2,4}[-./年])?\d{1,2}[-./月]\d{1,2}日?(?:\s.*)?)$/;
const relative = /(?:^|\s)((?:昨天|今天|前天|刚刚|(?:周|星期)[一二三四五六日天])(?=\s*(?:上午|下午|\d|$)).*)$/;
const clock = /(?:^|\s)((?:(?:上午|下午)\s*)?\d{1,2}[:：]\d{1,2}(?:[:：]\d{1,2})?)$/;
const timeHint = (line: string) => calendar.exec(line) ?? relative.exec(line) ?? clock.exec(line);

const nonText = /(?:\[(?:图片|文件|语音|视频|表情|动画表情|链接|小程序|聊天记录|位置|名片|红包)[^\]]*\]|撤回了一条消息|加入了群聊|退出了群聊|<msg\b|<xml\b|\uFFFC|\uFFFD)/;
const lessonField = /^(?:\d+[.、．)）]\s*)?(?:.{0,12}(?:作业|总结|反馈|计划|准备|安排|时间|表现|内容|情况|建议|提醒|资料|要点|练习|复习)|学科|科目|日期|主题|重点|难点|备注|要求)\s*[:：]/;
const possibleSpeaker = /^(?:[^:：]{1,80}[:：]|.{0,30}(?:家长|爸爸|妈妈|老师|同学|助教)$)/;

// 时间在前时要求同一行给出昵称，避免把无主的时间分隔行当成署名。
function dateFirst(line: string): RecordHeader | null {
  const parts = /^(20\d{2}[-./年].{1,32}?\d[:：]\d{2})\s+([^:：]{1,80}?)[:：]?$/.exec(line);
  if (!parts) return null;
  return { sender: parts[2].trim(), sentAt: timestamp(parts[1]), lines: 1 };
}

function readHeader(line: string, next: string): RecordHeader | null {
  const sameLine = timeHint(line);
  if (sameLine) {
    if (sameLine.index === 0) return dateFirst(line) ?? { sender: "", sentAt: null, lines: 1 };
    const sender = line.slice(0, sameLine.index).trim();
    const sentAt = timestamp(sameLine[1]);
    if (sentAt === null && lessonField.test(sender)) return null;
    return { sender: sender.replace(/[:：]$/, "").trim(), sentAt, lines: 1 };
  }
  if (timeHint(next)?.index === 0 && !dateFirst(next)) {
    return { sender: line.replace(/[:：]$/, "").trim(), sentAt: timestamp(next), lines: 2 };
  }
  return null;
}

/** 对单个已选群的纯文本做分段。skipped 统计未采用的记录或无法归属的非空片段。 */
export function parseLocalTranscript(text: string, teacher: string): { messages: Message[]; skipped: number } {
  const messages: Message[] = [];
  let skipped = 0;
  const target = teacher.trim();
  const lines = text.split(/\r\n?|\n/);
  let header: RecordHeader | null = null;
  let body: string[] = [];
  function finish() {
    const content = body.join("\n").trim();
    if (target && header?.sender === target && header.sentAt !== null &&
      content.length && content.length <= 8000 && !nonText.test(content) && !content.includes("\0")) {
      messages.push({ sentAt: header.sentAt, body: content });
    } else if (header || content) {
      skipped++;
    }
    header = null;
    body = [];
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      finish();
      continue;
    }
    const record = readHeader(line, lines[i + 1]?.trim() ?? "");
    if (record) {
      finish();
      header = record;
      i += record.lines - 1;
      continue;
    }
    // 不完整的“昵称：发言”不能当成上一条的续行。
    if (possibleSpeaker.test(line) && !lessonField.test(line)) finish();
    body.push(lines[i]);
  }
  finish();
  return { messages, skipped };
}

/** 浏览器预览和本机入箱使用同一套过滤规则，服务端仍需重新检查输入和条数上限。 */
export function filterTranscript(text: string, teacher: string, scope: "teaching" | "sender") {
  const parsed = parseLocalTranscript(text, teacher);
  const now = Date.now();
  const messages = parsed.messages.filter(({ body, sentAt }) =>
    sentAt <= now && (scope === "sender" || /课前|课后|课堂|作业|本节课|下节课|今天讲|今天学|调课|请假|停课|补课|改期|换课|改[为成到]|更正|推迟|提前|取消|延后|上[一]?条|第.{1,6}[题页项].{0,6}(?:不[交用]|作废|交|收)/.test(body)));
  return { messages, skipped: parsed.skipped + parsed.messages.length - messages.length };
}

/** 作业汇总标题上的日期独立于发送和接收时间，也不能被正文的截止日替换。 */
export function assignmentDay(body: string) {
  const match = /^\s*(20\d{2})[年./-](\d{1,2})[月./-](\d{1,2})[日号.、\s-]*(?:所有|今日|当天|各科|全科)?作业(?:汇总|清单)?[：:]?\s*(?:\n|$)/.exec(body);
  if (!match) return;
  const date = [match[1], match[2].padStart(2,"0"), match[3].padStart(2,"0")].join("-");
  if (isDateString(date)) return date;
}
