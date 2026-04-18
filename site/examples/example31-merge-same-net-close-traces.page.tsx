import type { InputProblem } from "lib/types/InputProblem"
import { PipelineDebugger } from "site/components/PipelineDebugger"

/**
 * Two pin pairs on the same net (GND) are routed with near-parallel internal
 * segments that end up a fraction of a unit apart after the line solver runs.
 * After cleanup, `mergeCloseSameNetSegments` snaps those internal segments to
 * a shared coordinate so the schematic reads as a single GND bar.
 */
export const inputProblem: InputProblem = {
  chips: [
    {
      chipId: "U1",
      center: { x: 0, y: 0 },
      width: 1,
      height: 1.6,
      pins: [
        { pinId: "U1.1", x: -0.5, y: 0.55 },
        { pinId: "U1.2", x: -0.5, y: 0.45 },
      ],
    },
    {
      chipId: "U2",
      center: { x: 4, y: 0 },
      width: 1,
      height: 1.6,
      pins: [
        { pinId: "U2.1", x: 4.5, y: 0.55 },
        { pinId: "U2.2", x: 4.5, y: 0.45 },
      ],
    },
    {
      chipId: "C1",
      center: { x: 2, y: -2 },
      width: 0.5,
      height: 1,
      pins: [
        { pinId: "C1.1", x: 1.8, y: -1.5 },
        { pinId: "C1.2", x: 2.2, y: -1.5 },
      ],
    },
  ],
  directConnections: [],
  netConnections: [
    {
      pinIds: ["U1.1", "U2.1", "C1.1"],
      netId: "GND",
    },
    {
      pinIds: ["U1.2", "U2.2", "C1.2"],
      netId: "GND2",
    },
  ],
  availableNetLabelOrientations: {},
  maxMspPairDistance: 10,
}

export default () => <PipelineDebugger inputProblem={inputProblem} />
