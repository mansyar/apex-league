import type { MatrixRun } from "./ranch"

export interface ActionOutcome {
  readonly clicked?: boolean
  readonly label?: string
  readonly index?: number
  readonly reason?: string
  readonly failed?: string | null
  readonly day?: number | null
  readonly advances?: number
  readonly assigned?: boolean
  readonly program?: string | null
  readonly cared?: number
  readonly played?: boolean
  readonly screen?: string | null
  readonly matches?: number
  readonly rows?: MatrixRun["rows"]
  readonly dismissed?: boolean
  readonly focusInsideBefore?: boolean
  readonly focusHidden?: boolean
  readonly focusOnBody?: boolean
  readonly survivorVisible?: boolean
  readonly survivorFocusable?: boolean
  readonly overflowOpen?: boolean
  readonly dockOpen?: boolean
  readonly focusLabel?: string
  readonly focused?: boolean
  readonly visible?: boolean
  readonly speedMissed?: boolean
  readonly x?: number
  readonly y?: number
}
