import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

const submitSchema = z.object({
  name: z.string().trim().min(1).max(16),
  score: z.number().int().min(0).max(10_000_000),
  rounds: z.number().int().min(1).max(1000),
})

export async function GET() {
  try {
    const scores = await db.score.findMany({
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
      take: 10,
    })
    return NextResponse.json({ scores })
  } catch (err) {
    console.error('GET /api/scores failed', err)
    return NextResponse.json({ error: 'Failed to load scores' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const parsed = submitSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 })
    }
    const entry = await db.score.create({
      data: {
        name: parsed.data.name,
        score: parsed.data.score,
        rounds: parsed.data.rounds,
      },
    })
    const scores = await db.score.findMany({
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
      take: 10,
    })
    return NextResponse.json({ entry, scores })
  } catch (err) {
    console.error('POST /api/scores failed', err)
    return NextResponse.json({ error: 'Failed to save score' }, { status: 500 })
  }
}
