import * as z from "zod";

export const CreateOrder = z.object({
  customerId: z.uuid(),
  items: z.array(z.object({ sku: z.string().regex(/\S/), qty: z.int().positive() })).min(1),
  coupon: z.string().optional(),
});
export type CreateOrder = z.infer<typeof CreateOrder>;

type SaveOrder = (order: CreateOrder) => Promise<{ id: string }>;

export async function handleOrder(req: Request, saveOrder: SaveOrder): Promise<Response> {
  // A failed body read is a transport error, even if the stream throws SyntaxError.
  const text = await req.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const parsed = CreateOrder.safeParse(body);
  if (!parsed.success) {
    return Response.json({ errors: z.flattenError(parsed.error) }, { status: 400 });
  }

  const { id } = await saveOrder(parsed.data);
  return Response.json({ id }, { status: 201 });
}
