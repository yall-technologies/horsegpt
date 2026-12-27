import type { Metadata } from "next";
import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { dayTitle } from "@/lib/care-dates";
import { getLang } from "@core/i18n/server";
import { MoreBox } from "@core/ui/more-box";
import { saveMeal } from "../actions/save-meal";
import { shopForMeal } from "../actions/shop-for-meal";
import { FIELD, keysOf, MEAL, WEEK, wordOf } from "../config/limits";
import { weekFrom } from "../domain/home-days";
import type { House } from "../services/load-house";
import { loadLists } from "../services/load-lists";
import { loadMeals } from "../services/load-meals";
import type { HomeList, Meal } from "../services/rows";
import { CARD, NotLoaded, Remove } from "./bits";
import { HouseShell, type HomeProps } from "./house-shell";

export const mealsMetadata: Metadata = { title: "Meals" };
const ORDER: string[] = keysOf(MEAL);

const MealForm = ({ h }: { h: House }) => (
  <ActionForm action={saveMeal} submit="Add the meal" hidden={{ place_id: h.here.id }} className="gap-4">
    <Box label="What you're having" htmlFor="meal-dish"><TextInput id="meal-dish" name="dish" required maxLength={FIELD.body} /></Box>
    <div className="grid gap-4 sm:grid-cols-2">
      <Box label="Day" htmlFor="meal-on"><TextInput id="meal-on" type="date" name="on_date" required defaultValue={h.today} /></Box>
      <Box label="Which meal" htmlFor="meal-kind"><Select id="meal-kind" name="meal" defaultValue="dinner">{Object.entries(MEAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="Who's cooking" htmlFor="meal-cook"><TextInput id="meal-cook" name="cook" maxLength={FIELD.name} /></Box>
    </div>
    <Box label="What it needs" htmlFor="meal-needs" hint="One on each line. You can send them to a shopping list."><TextArea id="meal-needs" name="needs" maxLength={FIELD.needs} /></Box>
  </ActionForm>
);
function OneMeal({ m, h, lists }: { m: Meal; h: House; lists: HomeList[] }) {
  return (
    <li className={CARD}>
      <p><span className="text-muted">{wordOf(MEAL, m.meal)}</span> <span className="font-semibold long-text">{m.dish}</span></p>
      {m.cook && <p className="text-[15px]"><span className="text-muted">Cooking:</span> <span>{m.cook}</span></p>}
      {m.needs && <p className="whitespace-pre-line text-[15px] long-text">{m.needs}</p>}
      {m.needs && lists.length > 0 && <MoreBox title="Put what it needs on a list"><ActionForm action={shopForMeal} submit="Put it on" hidden={{ place_id: h.here.id, id: m.id }}>
        <Box label="Which list" htmlFor={`to-${m.id}`}><Select id={`to-${m.id}`} name="list_id">{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Box></ActionForm></MoreBox>}
      {h.adult && <Remove id={m.id} what="meal" />}
    </li>
  );
}
async function Meals({ h }: { h: House }) {
  const [d, l, lang] = await Promise.all([loadMeals(h), loadLists(h), getLang()]);
  const lists = l.lists.filter((x) => x.kind === "grocery");
  return (
    <>
      {(d.failed || l.failed) && <NotLoaded />}
      {h.adult && <MoreBox title="Add a meal"><MealForm h={h} /></MoreBox>}
      {weekFrom(h.today, WEEK).map((day) => {
        const here = d.meals.filter((m) => m.on_date === day).sort((a, b) => ORDER.indexOf(a.meal) - ORDER.indexOf(b.meal));
        return <section key={day} className="grid gap-2" aria-labelledby={`day-${day}`}><h2 id={`day-${day}`} className="text-[17px]">{dayTitle(day, lang)}</h2>
          {here.length === 0 ? <p className="text-muted">Nothing planned.</p> : <ul className="grid gap-3">{here.map((m) => <OneMeal key={m.id} m={m} h={h} lists={lists} />)}</ul>}</section>;
      })}
    </>
  );
}
export const MealsPage = ({ searchParams }: HomeProps) => <HouseShell searchParams={searchParams} tab="meals">{async (h) => <Meals h={h} />}</HouseShell>;
