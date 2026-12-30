// What the flow of a design consists of.

export interface FlowState {
  name: string;
  /** Frames showing this state, in document order. */
  frameIds: string[];
}

export interface FlowEdge {
  /** Screen ids: where the link is and where it goes. */
  from: string;
  to: string;
  /** State of the source frame the link lives on. */
  fromState: string;
  /** Requested state of the target, when the link names one. */
  toState?: string;
  /** Condition under which it goes there. */
  when?: string;
  /** The layer carrying the link. */
  nodeId: string;
  nodeName: string;
  /** Screen / ... / layer names. */
  path: string[];
  /** Whether the layer is in the menu of a server-driven module. */
  isMenu?: boolean;
}

export interface FlowScreen {
  id: string;
  /** Root frames of this screen, in document order. */
  frames: string[];
  states: FlowState[];
  start: boolean;
  outgoing: FlowEdge[];
  incoming: FlowEdge[];
}

export interface FlowIssue {
  severity: "error" | "warning";
  message: string;
  nodeId?: string;
  screen?: string;
}

export interface FlowReport {
  screens: FlowScreen[];
  edges: FlowEdge[];
  issues: FlowIssue[];
  /** The entry screen id, when exactly one is marked (or the first one). */
  start: string | null;
}
