/** An answer for a program, never kept by anything on the way. */
export const answerJson = (body: unknown, status = 200) => {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export const answerNothing = () => new Response(null, { status: 404 })
