import { addBookings, listBookings } from "@/backend/bookings";
import { answer, readBody, requireRight } from "@/backend/http";

// Query: movieId.
export const GET = (req: Request) =>
  answer(async () => {
    await requireRight("run", "money");
    return { bookings: await listBookings({ movieId: new URL(req.url).searchParams.get("movieId") || undefined }) };
  });

export const POST = (req: Request) =>
  answer(async () => {
    const by = await requireRight("run");
    return addBookings(await readBody(req), by);
  });
