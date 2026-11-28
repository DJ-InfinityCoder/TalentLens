export const assessmentWeights = ["technical", "impact", "potential"] as const;
type Weight = typeof assessmentWeights[number];
export type WeightInputs = Record<Weight, string>;

export function balanceWeights(values: WeightInputs, edited: Weight, previous: Weight | null): WeightInputs {
  const others = assessmentWeights.filter((weight) => weight !== edited);
  const valid = (weight: Weight) => values[weight] !== "" &&
    Number.isInteger(Number(values[weight])) &&
    Number(values[weight]) >= 0 && Number(values[weight]) <= 100;
  if (!valid(edited)) return values;

  const available = 100 - Number(values[edited]);
  if (available === 0) {
    return { technical: "0", impact: "0", potential: "0", [edited]: "100" };
  }

  const fixed = previous && previous !== edited && valid(previous)
    ? previous
    : others.find(valid);
  const remaining = others.find((weight) => weight !== fixed);
  if (!fixed || !remaining) return values;
  const kept = Math.min(Number(values[fixed]), available);
  return { ...values, [fixed]: String(kept), [remaining]: String(available - kept) };
}
