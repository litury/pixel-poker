import { isOwner } from "@/server/src/auth/owner";

export async function getAsync(_req: Request) {
  const owner = isOwner(_req);
  return Response.json({
    review:owner && !!process.env.POKER_REVIEW_KEY,
  });
}
