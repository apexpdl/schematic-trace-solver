import type { Point } from "@tscircuit/math-utils"
import type { SolvedTracePath } from "lib/solvers/SchematicTraceLinesSolver/SchematicTraceLinesSolver"
import { simplifyPath } from "./simplifyPath"

type Orientation = "horizontal" | "vertical"

interface SegmentRef {
  traceIndex: number
  segmentIndex: number
  orientation: Orientation
  coord: number
  rangeStart: number
  rangeEnd: number
}

const EPS = 1e-6
export const DEFAULT_MERGE_DISTANCE = 0.15

const isHorizontalSegment = (a: Point, b: Point) => Math.abs(a.y - b.y) < EPS
const isVerticalSegment = (a: Point, b: Point) => Math.abs(a.x - b.x) < EPS

const overlapLength1D = (
  a1: number,
  a2: number,
  b1: number,
  b2: number,
): number => {
  const lo = Math.max(Math.min(a1, a2), Math.min(b1, b2))
  const hi = Math.min(Math.max(a1, a2), Math.max(b1, b2))
  return hi - lo
}

/**
 * Collect refs for every internal (non-terminal) axis-aligned segment on a trace.
 * Terminal segments are pinned to chip pins and must not move, so they are skipped.
 */
const collectInternalSegments = (
  trace: SolvedTracePath,
  traceIndex: number,
): SegmentRef[] => {
  const refs: SegmentRef[] = []
  const pts = trace.tracePath
  for (let i = 1; i <= pts.length - 3; i++) {
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    if (isHorizontalSegment(p1, p2)) {
      if (Math.abs(p1.x - p2.x) < EPS) continue
      refs.push({
        traceIndex,
        segmentIndex: i,
        orientation: "horizontal",
        coord: p1.y,
        rangeStart: Math.min(p1.x, p2.x),
        rangeEnd: Math.max(p1.x, p2.x),
      })
    } else if (isVerticalSegment(p1, p2)) {
      if (Math.abs(p1.y - p2.y) < EPS) continue
      refs.push({
        traceIndex,
        segmentIndex: i,
        orientation: "vertical",
        coord: p1.x,
        rangeStart: Math.min(p1.y, p2.y),
        rangeEnd: Math.max(p1.y, p2.y),
      })
    }
  }
  return refs
}

const shiftSegmentCoord = (
  trace: SolvedTracePath,
  segmentIndex: number,
  orientation: Orientation,
  targetCoord: number,
): SolvedTracePath => {
  const nextPath = trace.tracePath.map((p) => ({ ...p }))
  const p1 = nextPath[segmentIndex]!
  const p2 = nextPath[segmentIndex + 1]!
  if (orientation === "horizontal") {
    p1.y = targetCoord
    p2.y = targetCoord
  } else {
    p1.x = targetCoord
    p2.x = targetCoord
  }
  return { ...trace, tracePath: simplifyPath(nextPath) }
}

/**
 * Snaps parallel internal trace segments that belong to the same net and
 * run within `mergeDistance` of each other onto a shared coordinate so the
 * schematic reads as a single line instead of two near-parallel ones.
 *
 * Rules enforced:
 *   - Only segments with the same `globalConnNetId` are considered.
 *   - Only internal segments are moved; first and last segments of a trace
 *     terminate on pins and must stay put.
 *   - Segments must share orientation and have overlapping 1D extents.
 *   - Exactly aligned segments (distance ≈ 0) are left alone.
 *   - The two segments snap to their midpoint coordinate.
 *
 * The pass rebuilds segment refs after each merge so changes from the
 * simplification step (collinear collapses) are observed on the next pair.
 */
export const mergeCloseSameNetSegments = (
  traces: SolvedTracePath[],
  opts?: {
    mergeDistance?: number
    minOverlap?: number
    maxPasses?: number
  },
): SolvedTracePath[] => {
  const mergeDistance = opts?.mergeDistance ?? DEFAULT_MERGE_DISTANCE
  const minOverlap = opts?.minOverlap ?? EPS
  const maxPasses = opts?.maxPasses ?? 50

  let current = traces.map((t) => ({
    ...t,
    tracePath: t.tracePath.map((p) => ({ ...p })),
  }))

  for (let pass = 0; pass < maxPasses; pass++) {
    const buckets = new Map<string, SegmentRef[]>()
    current.forEach((trace, idx) => {
      const segs = collectInternalSegments(trace, idx)
      for (const s of segs) {
        const key = `${trace.globalConnNetId}|${s.orientation}`
        const list = buckets.get(key)
        if (list) list.push(s)
        else buckets.set(key, [s])
      }
    })

    let mergedThisPass = false
    outer: for (const refs of buckets.values()) {
      for (let i = 0; i < refs.length; i++) {
        for (let j = i + 1; j < refs.length; j++) {
          const a = refs[i]!
          const b = refs[j]!
          if (
            a.traceIndex === b.traceIndex &&
            a.segmentIndex === b.segmentIndex
          ) {
            continue
          }
          const distance = Math.abs(a.coord - b.coord)
          if (distance < EPS) continue
          if (distance > mergeDistance) continue
          const overlap = overlapLength1D(
            a.rangeStart,
            a.rangeEnd,
            b.rangeStart,
            b.rangeEnd,
          )
          if (overlap <= minOverlap) continue
          const target = (a.coord + b.coord) / 2
          current[a.traceIndex] = shiftSegmentCoord(
            current[a.traceIndex]!,
            a.segmentIndex,
            a.orientation,
            target,
          )
          current[b.traceIndex] = shiftSegmentCoord(
            current[b.traceIndex]!,
            b.segmentIndex,
            b.orientation,
            target,
          )
          mergedThisPass = true
          break outer
        }
      }
    }

    if (!mergedThisPass) break
  }

  return current
}
