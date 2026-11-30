export type SwarmPhase =
  | "idle"
  | "deciding"
  | "dispatched"
  | "working"
  | "checkpoint"
  | "summarizing"
  | "done";

export const swarmRoles = [
  { name: "Executive", alias: "You", owns: "Set the goal and accept the outcome." },
  { name: "Director", alias: "House", owns: "Scope the cleanup and review the room reports." },
  { name: "Dispatcher", alias: "Room manager", owns: "Assign room tasks and verify the workers’ results." },
  { name: "Implementor", alias: "Worker", owns: "Do the task, check it, and report back." },
] as const;

export function swarmHandoff(
  phase: SwarmPhase,
  { reported, cleared, blocked, accepted }: {
    reported: number;
    cleared: number;
    blocked: boolean;
    accepted: boolean;
  },
): [string, string, string, string] {
  if (phase === "idle") return [
    "Set the goal", "Awaiting the goal", "Awaiting the plan", "Awaiting assignments",
  ];
  if (phase === "deciding") return [
    "Goal authorized", "Scoping the objective", "Awaiting the plan", "Awaiting assignments",
  ];
  if (phase === "dispatched") return [
    "Goal authorized", "Plans assigned to rooms", "Assigning room tasks", "Starting the queues",
  ];

  const roomReports = `${reported} of 3 room reports submitted`;
  const completed = `${cleared} item${cleared === 1 ? "" : "s"} completed`;
  if (blocked) return [
    "Decision needed from you", "Escalated to the Executive", "Escalated a blocked room", completed,
  ];
  if (phase === "done") return [
    accepted ? "Result accepted by you" : "Review the result", "Presented the house report", roomReports, completed,
  ];
  if (phase === "summarizing") return [
    "Awaiting the result", "Reviewing room reports", roomReports, completed,
  ];
  if (phase === "checkpoint") return [
    "Add work or finish rehearsal", "Room reports ready for review", roomReports, completed,
  ];
  return ["Goal authorized", "Following room progress", roomReports, completed];
}
