// Plain statements that carry an order in them: a new horse, a sold thing with its ad, a missing horse, a job done.
import { fold } from "../../../../../core/ai/guided/index.ts";
import { isQuestion, type QuestionWords } from "../../is-question.ts";
import { backsOut, bare, isAsking } from "./order.ts";
import { chatter, FELL_THROUGH } from "./statement.ts";

const TOLD = [
  // "We got a new one, bay gelding, barn name Dutch."
  /^(?:(?:we|i|just|so|finally) )*(?:got|bought|picked up|brought home) (?:us |me |ourselves |myself )?(?:a|another) new (?:one|horse|mare|gelding|stallion|filly|colt|stud)\b.*\b(?:named|called|name is|barn name|registered|goes by)\b/,
  // "The jackpot got pushed back a week": a plan that moved.
  /^(?!.*\b(?:pushed|moved) (?:me|him|her|us|over|away|off|into|around|through|past|in)\b).*\b(?:got|was|been|is) (?:moved|pushed|bumped|rescheduled)(?: (?:back|out|up))?(?: (?:to(?! (?:a|the|my|our|another) [a-z])|till|until|a|one|two)\b)/,
];
const DONE = /\b(?:done|finished|completed?|taken care of|[a-z]{3,}ed)\b/;
const NOT_DONE = /\b(?:not|never|no|half|partly|part|almost|nearly|supposed|un[a-z]+ed)\b|n't\b/;

export function announces(message: string, lists: QuestionWords): boolean {
  const said = bare(message);
  return TOLD.some((p) => p.test(said)) && !said.includes("?") && !isAsking(message) && !isQuestion(message, lists) && !backsOut(message) && !/\b(?:might|maybe|if|wish|want to|should)\b/.test(said);
}

/** Said plainly as finished. Which calendar item it is must still be proven by its words. */
export function toldDone(message: string, lists: QuestionWords): boolean {
  const said = fold(message);
  return DONE.test(said) && !NOT_DONE.test(said) && !said.includes("?") && !isAsking(message) && !isQuestion(message, lists) && !backsOut(message) && !chatter(said) && !FELL_THROUGH.test(said);
}
