"use client";

import { useState } from "react";

export type ManagedPageOption = {
  thingUuid: string;
  label: string;
  kind: "person" | "farm" | "business" | "club" | "horse";
};

export type TaggableEntityOption = {
  thingUuid: string;
  label: string;
  relation: string;
};

type PostAsSwitcherProps = {
  managedPages: readonly ManagedPageOption[];
  connectedEntities: readonly TaggableEntityOption[];
};

const EMPTY_VALUE = "";
const ZERO_COUNT = 0;

export function PostAsSwitcher({
  managedPages,
  connectedEntities,
}: PostAsSwitcherProps) {
  const [selectedUuid, setSelectedUuid] = useState<string>(EMPTY_VALUE);
  const [taggedUuids, setTaggedUuids] = useState<string[]>([]);

  const selectedPage = managedPages.find((p) => p.thingUuid === selectedUuid) ?? null;

  function toggleTag(entityUuid: string): void {
    setTaggedUuids((prev) =>
      prev.includes(entityUuid)
        ? prev.filter((id) => id !== entityUuid)
        : [...prev, entityUuid],
    );
  }

  return (
    <fieldset className="grid gap-3 rounded-[14px] border border-line bg-card p-3">
      <legend className="px-1 text-sm font-semibold text-ink">
        Post identity &amp; wall fan-out
      </legend>

      <div className="grid gap-1">
        <label htmlFor="posted_as_thing_uuid" className="text-sm font-medium text-ink">
          Post as
        </label>
        <select
          id="posted_as_thing_uuid"
          name="posted_as_thing_uuid"
          value={selectedUuid}
          onChange={(event) => setSelectedUuid(event.target.value)}
          className="input min-h-12"
        >
          <option value={EMPTY_VALUE}>My personal profile</option>
          {managedPages.map((page) => (
            <option key={page.thingUuid} value={page.thingUuid}>
              {page.label} ({page.kind})
            </option>
          ))}
        </select>
        <input
          type="hidden"
          name="posted_as_kind"
          value={selectedPage ? selectedPage.kind : EMPTY_VALUE}
        />
      </div>

      {connectedEntities.length > ZERO_COUNT ? (
        <div className="grid gap-2">
          <span className="text-sm font-medium text-ink">
            Tag connected horses, farms, or events (fans out to their walls)
          </span>
          <div className="flex flex-wrap gap-2">
            {connectedEntities.map((entity) => {
              const active = taggedUuids.includes(entity.thingUuid);
              return (
                <button
                  key={entity.thingUuid}
                  type="button"
                  onClick={() => toggleTag(entity.thingUuid)}
                  aria-pressed={active}
                  className={
                    active
                      ? "min-h-12 rounded-full border border-ink bg-ink px-3 py-2 text-sm font-semibold text-card"
                      : "min-h-12 rounded-full border border-line bg-soft px-3 py-2 text-sm font-medium text-ink"
                  }
                >
                  {entity.label} · {entity.relation}
                </button>
              );
            })}
          </div>
          <input
            type="hidden"
            name="tagged_entity_uuids"
            value={taggedUuids.join(",")}
          />
        </div>
      ) : null}
    </fieldset>
  );
}
