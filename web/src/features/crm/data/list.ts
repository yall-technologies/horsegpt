import "server-only";
import { ask, askOne } from "@core/desk/call";
import type { Filters } from "../domain/filters";
import type { Person } from "../domain/person";

export type Board = { kept: number; due: number; new: number; talking: number; customer: number; past: number; tags: string[]; off: number };
export const board = (page: string) => askOne<Board>("crm_board", { p_page: page });

/** One screen of the list. total on each row is how many match in all. */
export const listScreen = (page: string, f: Filters, shown: number) =>
  ask<Person>("crm_list", { p_page: page, p_q: f.q || null, p_stage: f.stage, p_tag: f.tag, p_due: f.due, p_skip: (f.n - 1) * shown, p_limit: shown });
