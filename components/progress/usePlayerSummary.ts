import { useProgress } from "./useProgress";
import type { QuickProgress, Wallet } from "@/lib/room/progress";
type Summary = {
  rating: number;
  name: string | null;
  games: number;
  wallet?: Wallet;
  privateProfile?: boolean;
  premium?: boolean;
} & Partial<QuickProgress>;
export function usePlayerSummary() {
  return useProgress<Summary>(() => ({
    summaryOnly: false
  }));
}
