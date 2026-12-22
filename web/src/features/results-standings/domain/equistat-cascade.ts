import { countMoneyOnce, type MoneyRow } from "./money-once.ts";

export type CascadeInput = {
  horseUuid: string;
  showTitle: string;
  producerLabel: string;
  resultOn: string;
  place: number;
  moneyCents: number;
  roundLabel: string;
};

export type CascadeProof = {
  publicEvent: boolean;
  unclaimedProducer: boolean;
  matchCandidate: boolean;
  moneyOnce: boolean;
  verifyLayer: "member_upload";
};

export function equistatCascade(input: CascadeInput, prior: readonly MoneyRow[]): CascadeProof {
  const row: MoneyRow = {
    horseUuid: input.horseUuid,
    resultOn: input.resultOn,
    showLabel: input.showTitle,
    roundLabel: input.roundLabel,
    place: input.place,
    moneyCents: input.moneyCents,
  };
  const once = countMoneyOnce([...prior, row, row]);
  return {
    publicEvent: input.showTitle.length > 0,
    unclaimedProducer: input.producerLabel.length > 0,
    matchCandidate: true,
    moneyOnce: once.kept.length === prior.length + 1,
    verifyLayer: "member_upload",
  };
}
