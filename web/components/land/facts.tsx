import { Fragment, type ReactNode } from "react";

/** The facts that are there, with a dot between. Each one is its own piece, so each can be read in Spanish. */
export const Facts = ({ parts }: { parts: (ReactNode | false | null | undefined)[] }) =>
  parts.filter(Boolean).map((p, i) => <Fragment key={i}>{i > 0 && " · "}<span>{p}</span></Fragment>);
