import { useMemo } from "react";
import { useSearchParams } from "react-router";

import { Divider } from "~/components/ui/Divider";
import { Heading, SubHeading } from "~/components/ui/Heading";
import { PageLayout } from "~/components/layout/PageLayout";
import type { SimpleSkillView } from "~/features/skills/api";
import { SkillItem } from "~/features/skills/SkillItem";
import { useSkillList, useSkillSearch } from "~/features/skills/useSkillList";
import { useVillages } from "~/features/villages/useVillages";
import { siteMeta } from "~/lib/meta";

import { SearchPanel, type SearchValue } from "./SearchPanel";
import type { Route } from "./+types/route";

export function meta(_: Route.MetaArgs) {
  return siteMeta("役職一覧");
}

type CampGroup = {
  campCode: string;
  campName: string;
  skills: SimpleSkillView[];
};

function groupByCamp(skills: SimpleSkillView[]): CampGroup[] {
  const map = new Map<string, CampGroup>();
  for (const skill of skills) {
    let group = map.get(skill.campCode);
    if (!group) {
      group = { campCode: skill.campCode, campName: skill.campName, skills: [] };
      map.set(skill.campCode, group);
    }
    group.skills.push(skill);
  }
  return Array.from(map.values());
}

function parseVillageId(value: string | null): number | null {
  if (value == null) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export default function SkillList() {
  const { data: skillData } = useSkillList();
  const { data: villageData } = useVillages({ random: false, order: "desc" });

  const [searchParams, setSearchParams] = useSearchParams();

  // 検索条件は URL の searchParams を正本にする (村情報などから村を指定して開けるように)。
  const searchValue: SearchValue = {
    tags: searchParams.getAll("tag"),
    name: searchParams.get("name") ?? "",
    villageId: parseVillageId(searchParams.get("village")),
  };
  const hasFilter =
    searchValue.tags.length > 0 || searchValue.name.length > 0 || searchValue.villageId !== null;

  const { data: searchResult } = useSkillSearch(
    {
      tags: searchValue.tags,
      name: searchValue.name || undefined,
      villageId: searchValue.villageId,
    },
    hasFilter,
  );

  const onSearch = (value: SearchValue) => {
    const params = new URLSearchParams();
    value.tags.forEach((t) => params.append("tag", t));
    if (value.name) params.set("name", value.name);
    if (value.villageId != null) params.set("village", String(value.villageId));
    setSearchParams(params);
  };

  const visibleCodes = useMemo<Set<string> | null>(() => {
    if (!hasFilter) return null;
    if (!searchResult) return null;
    return new Set(searchResult.skillCodes);
  }, [hasFilter, searchResult]);

  const allTags = skillData?.tags ?? [];
  const campGroups = useMemo(() => groupByCamp(skillData?.skills ?? []), [skillData]);
  const villages = villageData?.villages ?? [];

  return (
    <PageLayout>
      <div className="px-[15px]">
        <Heading>役職一覧</Heading>

        {/* URL が変わったら remount してパネルの入力値を URL に揃える。 */}
        <SearchPanel
          key={searchParams.toString()}
          allTags={allTags}
          villages={villages}
          initial={searchValue}
          onSearch={onSearch}
        />

        <CampMenu campGroups={campGroups} visibleCodes={visibleCodes} />

        <Divider />
        <SubHeading>役職詳細</SubHeading>

        <SkillDetailList campGroups={campGroups} visibleCodes={visibleCodes} />
      </div>
    </PageLayout>
  );
}

function CampMenu({
  campGroups,
  visibleCodes,
}: {
  campGroups: CampGroup[];
  visibleCodes: Set<string> | null;
}) {
  return (
    <div className="rounded bg-surface px-[5px] pt-[5px] pb-[15px]">
      {campGroups.map((camp) => {
        const visible = camp.skills.filter(
          (s) => visibleCodes === null || visibleCodes.has(s.code),
        );
        if (visible.length === 0) return null;
        return (
          <div key={camp.campCode}>
            <p className="mb-[5px]">{camp.campName}</p>
            <div className="mb-[10px]">
              {visible.map((skill, i) => (
                <span key={skill.code}>
                  <a
                    href={`#${skill.code.toLowerCase()}`}
                    className="text-wm-accent hover:underline"
                  >
                    {skill.name}
                  </a>
                  {i < visible.length - 1 && <span> / </span>}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SkillDetailList({
  campGroups,
  visibleCodes,
}: {
  campGroups: CampGroup[];
  visibleCodes: Set<string> | null;
}) {
  return (
    <ul className="mb-[10.5px] list-disc pl-[20px]">
      {campGroups.map((camp) => {
        const visible = camp.skills.filter(
          (s) => visibleCodes === null || visibleCodes.has(s.code),
        );
        if (visible.length === 0) return null;
        return (
          <li key={camp.campCode} className="mb-[10px]">
            <h5 className="my-[10.5px] text-[15px]">{camp.campName}</h5>
            <ul className="list-disc pl-[20px]">
              {visible.map((skill) => (
                <SkillItem key={skill.code} skill={skill} />
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
