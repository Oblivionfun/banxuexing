import type { FileKind, MaterialCategory } from "@/lib/enums";
import { fileKindLabel, materialCategoryLabel } from "@/lib/labels";

type Material = {
  title: string;
  subjectId: number;
  category: MaterialCategory;
  files: { id: string; kind: FileKind; name: string }[];
};

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

export function filterMaterials<T extends Material>(
  items: T[], subjects: { id: number; name: string }[], query: string, subjectId: number, kind: string,
) {
  const text = normalize(query);
  const names = new Map(subjects.map(subject => [subject.id, subject.name]));
  return items.flatMap(item => {
    if (subjectId && subjectId !== item.subjectId) return [];
    const files = kind ? item.files.filter(file => file.kind === kind) : item.files;
    if (kind && !files.length) return [];
    const titleMatch = [item.title, names.get(item.subjectId) ?? "", materialCategoryLabel(item.category)]
      .some(field => normalize(field).includes(text));
    const matched = titleMatch ? undefined : files.find(file =>
      normalize(file.name).includes(text) || normalize(fileKindLabel(file.kind)).includes(text));
    if (!titleMatch && !matched) return [];
    return [{ item, matched, preview: matched ?? files.find(file => file.kind === "image") ?? files[0] }];
  });
}
