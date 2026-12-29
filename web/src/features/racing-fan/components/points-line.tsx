export type PointNumbers = Record<"race_points_win" | "race_points_place" | "race_points_show" | "race_points_exacta" | "race_points_longshot" | "race_longshot_share" | "race_longshot_least", number>;

/** How points are earned, from the numbers Admin set. */
export function PointsLine({ n }: { n: PointNumbers }) {
  return (
    <p className="text-[15px] text-muted num">
      Points: winner {n.race_points_win}, first or second {n.race_points_place}, top three {n.race_points_show}, first and second in order {n.race_points_exacta}.
      {n.race_points_longshot > 0 && ` A surprise winner adds ${n.race_points_longshot}: one that ${n.race_longshot_share}% of members or fewer picked, once ${n.race_longshot_least} have picked a winner.`}
    </p>
  );
}
