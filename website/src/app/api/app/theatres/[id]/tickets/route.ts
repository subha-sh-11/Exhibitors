import { phoneUser } from "@/backend/access/phone";
import { answer } from "@/backend/http";
import { phoneTickets } from "@/backend/shows/phone";

type Ctx = { params: Promise<{ id: string }> };

// The seat classes a new show of a movie starts with at this theatre, at the admin's prices.
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => phoneTickets(await phoneUser(req), (await params).id, new URL(req.url).searchParams.get("movieId") ?? ""));
