import { BadRequestException } from "@nestjs/common";
import { SearchSynonymGroups } from "@shopbns/types";

export function normalizeSynonyms(groups: SearchSynonymGroups): SearchSynonymGroups {
  const normalized = groups.map((group) =>
    group.map((term) => term.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase()),
  );
  if (
    !SearchSynonymGroups.safeParse(normalized).success ||
    normalized.flat().some((term) => /[\u0000-\u001f\u007f]/.test(term))
  ) {
    throw new BadRequestException({
      code: "SEARCH_SYNONYMS_INVALID",
      message: "Use 2 to 12 terms per group, with 1 to 80 characters per term.",
    });
  }
  if (new Set(normalized.flat()).size !== normalized.flat().length) {
    throw new BadRequestException({
      code: "SEARCH_SYNONYMS_DUPLICATE_TERM",
      message: "Each term can appear only once across all synonym groups.",
    });
  }
  return normalized;
}

export function meiliSynonyms(groups: SearchSynonymGroups): Record<string, string[]> {
  return Object.fromEntries(
    groups.flatMap((group) =>
      group.map((term) => [term, group.filter((other) => other !== term)]),
    ),
  );
}
