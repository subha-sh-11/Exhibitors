import { addBookings, listBookings } from "@/backend/bookings";
import { answer, readBody, requireAdmin } from "@/backend/http";

// Query: movieId.
export const GET = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { bookings: await listBookings({ movieId: new URL(req.url).searchParams.get("movieId") || undefined }) };
  });

export const POST = (req: Request) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return addBookings(await readBody(req), by);
  });
